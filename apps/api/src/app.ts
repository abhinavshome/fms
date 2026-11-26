import cors from 'cors';
import express from 'express';
import { db } from './db.js';
import { createSopsRouter, sopsRouter, type SopDatabase } from './routes/sops.js';
import { usersRouter } from './routes/users.js';
import { materialsRouter } from './routes/materials.js';
import { formulationsRouter } from './routes/formulations.js';
import { batchesRouter } from './routes/batches.js';
import { rmRequestsRouter } from './routes/rm-requests.js';
import { productsRouter } from './routes/products.js';
import { dashboardRouter } from './routes/dashboard.js';
import { qualityRouter } from './routes/quality.js';
import { maintenanceRouter } from './routes/maintenance.js';
import { auditRouter } from './routes/audit.js';
import { authenticate, requireModule } from './middleware/access.js';

const allowedOrigins = new Set([
  process.env.UI_ORIGIN ?? 'http://localhost:5173',
  'http://localhost:5173',
  'http://127.0.0.1:5173'
]);

function isAllowedOrigin(origin: string) {
  if (allowedOrigins.has(origin)) return true;

  try {
    const { hostname, protocol } = new URL(origin);
    return protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

export function createApp(database: SopDatabase = db) {
  const app = express();
  app.use(cors({
    origin(origin, callback) {
      if (!origin || isAllowedOrigin(origin)) return callback(null, true);
      callback(new Error(`Origin ${origin} is not allowed by CORS.`));
    },
    credentials: true
  }));
  app.use(express.json());

  // Record successful authenticated API mutations without storing request bodies,
  // which may contain passwords or other sensitive fields.
  app.use((request, response, next) => {
    const method = request.method.toUpperCase();
    const path = request.path;
    const hasDetailedAuditRecord = /^\/api\/batches\/\d+\/(?:status|steps\/\d+)$/.test(path);
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) ||
        ['/api/users/login', '/api/users/signup', '/api/users/logout', '/api/users/me'].includes(path) || hasDetailedAuditRecord) {
      next();
      return;
    }
    authenticate(request, response, (error?: unknown) => {
      if (error) return next(error);
      if (response.headersSent) return;
      const actor = response.locals.accessUser as { id: number } | undefined;
      if (!actor) return;
      response.once('finish', () => {
        if (response.statusCode < 200 || response.statusCode >= 300) return;
        const entityId = Number(path.split('/').filter(Boolean).at(-1));
        void db.none(
          `INSERT INTO audit_log(entity, entity_id, action, performed_by_user_id)
           VALUES($1, $2, $3, $4)`,
          [path, Number.isInteger(entityId) && entityId > 0 ? entityId : null, method, actor.id]
        ).catch((auditError) => console.error('Unable to record API activity:', auditError));
      });
      next();
    });
  });

  // Mount API routes
  app.use('/api/users', usersRouter);
  app.use('/api/sops', requireModule('sops'), database === db ? sopsRouter : createSopsRouter(database));
  app.use('/api/materials', requireModule('inventory'), materialsRouter);
  app.use('/api/formulations', requireModule('formulations'), formulationsRouter);
  app.use('/api/batches', requireModule('batches'), batchesRouter);
  app.use('/api/rm-requests', requireModule('rm-requests'), rmRequestsRouter);
  app.use('/api/products', requireModule('formulations'), productsRouter);
  app.use('/api/dashboard', requireModule('dashboard'), dashboardRouter);
  app.use('/api/quality', requireModule('quality'), qualityRouter);
  app.use('/api/maintenance', requireModule('maintenance'), maintenanceRouter);
  app.use('/api/audit', requireModule('audit'), auditRouter);

  app.get('/api/health', async (_request, response) => {
    try {
      await database.one('SELECT 1 AS ok');
      response.json({ status: 'ok', database: 'connected' });
    } catch {
      response.status(503).json({ status: 'degraded', database: 'unavailable' });
    }
  });

  return app;
}
