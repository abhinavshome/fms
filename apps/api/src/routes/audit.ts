import { Router } from 'express';
import { db } from '../db.js';

export const auditRouter = Router();

auditRouter.get('/', async (request, response) => {
  const query = typeof request.query.q === 'string' ? request.query.q.trim().slice(0, 120) : '';
  const requestedLimit = Number(request.query.limit ?? 100);
  const limit = Number.isInteger(requestedLimit) ? Math.max(1, Math.min(requestedLimit, 250)) : 100;
  try {
    const entries = await db.any(
      `SELECT a.id, a.entity, a.entity_id, a.action, a.reason, a.old_value, a.new_value,
              a.created_at, u.name AS performed_by, u.email AS performed_by_email
       FROM audit_log a LEFT JOIN users u ON u.id = a.performed_by_user_id
       WHERE $1 = '' OR a.entity ILIKE '%' || $1 || '%' OR a.action ILIKE '%' || $1 || '%'
          OR COALESCE(u.name, '') ILIKE '%' || $1 || '%' OR COALESCE(u.email, '') ILIKE '%' || $1 || '%'
       ORDER BY a.created_at DESC, a.id DESC LIMIT $2`, [query, limit]
    );
    response.json({ entries, limit });
  } catch (error) {
    console.error('Unable to load audit records:', error);
    response.status(503).json({ error: 'Unable to load the audit trail.' });
  }
});
