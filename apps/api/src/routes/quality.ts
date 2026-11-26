import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';

export const qualityRouter = Router();

function isQualityReviewer(user: { isAdmin?: boolean; roleName?: string | null }) {
  return Boolean(user.isAdmin || /(quality|\bqa\b|\bqc\b)/i.test(user.roleName ?? ''));
}

qualityRouter.get('/catalog', async (_request, response) => {
  try {
    response.json({ batches: await db.any("SELECT id, batch_number FROM batches WHERE status != 'cancelled' ORDER BY created_at DESC") });
  } catch (error) {
    console.error('Unable to load quality record catalog:', error);
    response.status(503).json({ error: 'Unable to load batch options.' });
  }
});

qualityRouter.get('/deviations', async (_request, response) => {
  try {
    const deviations = await db.any(
      `SELECT d.*, b.batch_number, reporter.name AS reported_by, owner.name AS owner_name,
              COALESCE(json_agg(json_build_object(
                'id', c.id, 'description', c.description, 'status', c.status,
                'owner_user_id', c.owner_user_id, 'owner_name', capa_owner.name,
                'due_date', c.due_date, 'created_at', c.created_at
              )) FILTER (WHERE c.id IS NOT NULL), '[]') AS capa_actions
       FROM deviations d LEFT JOIN batches b ON b.id = d.batch_id
       LEFT JOIN users reporter ON reporter.id = d.reported_by_user_id
       LEFT JOIN users owner ON owner.id = d.owner_user_id
       LEFT JOIN capa_actions c ON c.deviation_id = d.id
       LEFT JOIN users capa_owner ON capa_owner.id = c.owner_user_id
       GROUP BY d.id, b.batch_number, reporter.name, owner.name
       ORDER BY CASE d.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, d.created_at DESC`
    );
    response.json({ deviations });
  } catch (error) {
    console.error('Unable to list deviations:', error);
    response.status(503).json({ error: 'Unable to load quality records.' });
  }
});

const createDeviationSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(10).max(5000),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  batch_id: z.number().int().positive().nullable().optional(),
  due_date: z.string().date().nullable().optional()
});

qualityRouter.post('/deviations', async (request, response) => {
  const parsed = createDeviationSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: parsed.error.flatten() });
  const actor = response.locals.accessUser as { id: number };
  try {
    const deviation = await db.tx(async (transaction) => {
      const inserted = await transaction.one(
        `INSERT INTO deviations(title, description, severity, batch_id, due_date, reported_by_user_id, owner_user_id)
         VALUES($1,$2,$3,$4,$5,$6,$6) RETURNING *`,
        [parsed.data.title, parsed.data.description, parsed.data.severity, parsed.data.batch_id ?? null, parsed.data.due_date ?? null, actor.id]
      );
      return transaction.one(
        `UPDATE deviations SET deviation_number = $2 WHERE id = $1 RETURNING *`,
        [inserted.id, `DEV-${new Date().getFullYear()}-${String(inserted.id).padStart(5, '0')}`]
      );
    });
    response.status(201).json({ deviation });
  } catch (error) {
    console.error('Unable to create deviation:', error);
    response.status(503).json({ error: 'Unable to create quality record.' });
  }
});

const updateDeviationSchema = z.object({
  status: z.enum(['open', 'investigating', 'capa_open', 'closed']).optional(),
  investigation: z.string().trim().max(10000).nullable().optional(),
  root_cause: z.string().trim().max(5000).nullable().optional(),
  resolution: z.string().trim().max(5000).nullable().optional(),
  owner_user_id: z.number().int().positive().nullable().optional()
});

qualityRouter.patch('/deviations/:id', async (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || id <= 0) return response.status(400).json({ error: 'Invalid deviation ID.' });
  const parsed = updateDeviationSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: parsed.error.flatten() });
  const actor = response.locals.accessUser as { id: number; isAdmin: boolean; roleName: string | null };
  if (parsed.data.status === 'closed' && !isQualityReviewer(actor)) return response.status(403).json({ error: 'Only a Quality role or System Administrator can close a deviation.' });
  try {
    const deviation = await db.tx(async (transaction) => {
      const current = await transaction.oneOrNone<{ status: string }>('SELECT status FROM deviations WHERE id = $1 FOR UPDATE', id);
      if (!current) return null;
      if (current.status === 'closed') return { conflict: 'Closed deviations cannot be edited.' };
      const { status, investigation, root_cause, resolution, owner_user_id } = parsed.data;
      if (status === 'closed') {
        if (!(root_cause?.trim()) || !(resolution?.trim())) return { conflict: 'Document the root cause and resolution before closing.' };
        const openActions = await transaction.one<{ count: number }>("SELECT count(*)::int AS count FROM capa_actions WHERE deviation_id = $1 AND status != 'verified'", id);
        if (openActions.count) return { conflict: 'Verify or remove all corrective actions before closing this deviation.' };
      }
      const updated = await transaction.oneOrNone(
        `UPDATE deviations SET
           status = COALESCE($2, status),
           investigation = COALESCE($3, investigation),
           root_cause = COALESCE($4, root_cause),
           resolution = COALESCE($5, resolution),
           owner_user_id = COALESCE($6, owner_user_id), updated_at = now()
         WHERE id = $1 RETURNING *`,
        [id, status ?? null, investigation ?? null, root_cause ?? null, resolution ?? null, owner_user_id ?? null]
      );
      return updated;
    });
    if (!deviation) return response.status(404).json({ error: 'Deviation not found.' });
    if ('conflict' in deviation) return response.status(409).json({ error: deviation.conflict });
    response.json({ deviation });
  } catch (error) {
    console.error('Unable to update deviation:', error);
    response.status(503).json({ error: 'Unable to update deviation.' });
  }
});

const createCapaSchema = z.object({ description: z.string().trim().min(5).max(3000), owner_user_id: z.number().int().positive().nullable().optional(), due_date: z.string().date().nullable().optional() });

qualityRouter.post('/deviations/:id/capa', async (request, response) => {
  const deviationId = Number(request.params.id);
  if (!Number.isInteger(deviationId) || deviationId <= 0) return response.status(400).json({ error: 'Invalid deviation ID.' });
  const parsed = createCapaSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: parsed.error.flatten() });
  try {
    const action = await db.tx(async (transaction) => {
      const deviation = await transaction.oneOrNone<{ id: number; status: string }>('SELECT id, status FROM deviations WHERE id = $1 FOR UPDATE', deviationId);
      if (!deviation) return null;
      if (deviation.status === 'closed') return { conflict: 'Corrective actions cannot be added to a closed deviation.' };
      const created = await transaction.one(
        `INSERT INTO capa_actions(deviation_id, description, owner_user_id, due_date)
         VALUES($1,$2,$3,$4) RETURNING *`, [deviationId, parsed.data.description, parsed.data.owner_user_id ?? null, parsed.data.due_date ?? null]
      );
      await transaction.none("UPDATE deviations SET status = 'capa_open', updated_at = now() WHERE id = $1", deviationId);
      return created;
    });
    if (!action) return response.status(404).json({ error: 'Deviation not found.' });
    if ('conflict' in action) return response.status(409).json({ error: action.conflict });
    response.status(201).json({ action });
  } catch (error) {
    console.error('Unable to create corrective action:', error);
    response.status(503).json({ error: 'Unable to create corrective action.' });
  }
});

qualityRouter.patch('/deviations/:id/capa/:actionId', async (request, response) => {
  const deviationId = Number(request.params.id);
  const actionId = Number(request.params.actionId);
  const { status } = request.body as { status?: unknown };
  if (!Number.isInteger(deviationId) || deviationId <= 0 || !Number.isInteger(actionId) || actionId <= 0) return response.status(400).json({ error: 'Invalid deviation or action ID.' });
  if (status !== 'in_progress' && status !== 'completed' && status !== 'verified') return response.status(400).json({ error: 'Choose in_progress, completed or verified.' });
  const actor = response.locals.accessUser as { id: number; isAdmin: boolean; roleName: string | null };
  if (status === 'verified' && !isQualityReviewer(actor)) return response.status(403).json({ error: 'Only a Quality role or System Administrator can verify a corrective action.' });
  try {
    const action = await db.tx(async (transaction) => {
      const current = await transaction.oneOrNone<{ status: string }>('SELECT status FROM capa_actions WHERE id = $1 AND deviation_id = $2 FOR UPDATE', [actionId, deviationId]);
      if (!current) return null;
      if (current.status === 'verified') return { conflict: 'Verified corrective actions cannot be changed.' };
      if (status === 'completed' && current.status !== 'in_progress') return { conflict: 'Start the corrective action before completing it.' };
      if (status === 'verified' && current.status !== 'completed') return { conflict: 'Complete the corrective action before Quality verification.' };
      return transaction.one(
        `UPDATE capa_actions SET status = $3,
           completed_at = CASE WHEN $3 = 'completed' THEN now() ELSE completed_at END,
           verified_by_user_id = CASE WHEN $3 = 'verified' THEN $4 ELSE verified_by_user_id END,
           updated_at = now() WHERE id = $1 AND deviation_id = $2 RETURNING *`,
        [actionId, deviationId, status, actor.id]
      );
    });
    if (!action) return response.status(404).json({ error: 'Corrective action not found.' });
    if ('conflict' in action) return response.status(409).json({ error: action.conflict });
    response.json({ action });
  } catch (error) {
    console.error('Unable to update corrective action:', error);
    response.status(503).json({ error: 'Unable to update corrective action.' });
  }
});
