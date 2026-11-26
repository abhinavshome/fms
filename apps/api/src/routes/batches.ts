import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';

export const batchesRouter = Router();

function isQualityReviewer(user: { isAdmin?: boolean; roleName?: string | null }) {
  return Boolean(user.isAdmin || /(quality|\bqa\b|\bqc\b)/i.test(user.roleName ?? ''));
}

batchesRouter.get('/catalog/products', async (_request, response) => {
  try {
    const products = await db.any('SELECT id, name, code FROM products ORDER BY name');
    response.json({ products });
  } catch (error) {
    console.error('Unable to load batch product catalog:', error);
    response.status(503).json({ error: 'Unable to load products for batch planning.' });
  }
});

// GET /api/batches — list all batches
batchesRouter.get('/', async (_req, res) => {
  try {
    const rows = await db.any(`
      SELECT b.*, p.name as product_name, f.name as formulation_name,
             u.name as created_by_name
      FROM batches b
      LEFT JOIN products p ON p.id = b.product_id
      LEFT JOIN formulations f ON f.id = b.formulation_id
      LEFT JOIN users u ON u.id = b.created_by_user_id
      WHERE b.status != 'cancelled'
      ORDER BY b.created_at DESC
    `);
    res.json({ batches: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch batches' });
  }
});

// GET /api/batches/:id — get one batch with steps, assignments, SOPs & formulation items check
batchesRouter.get('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid ID' });
  try {
    const batch = await db.oneOrNone(
      `SELECT b.*, p.name as product_name, f.name as formulation_name, u.name as created_by_name
       FROM batches b
       LEFT JOIN products p ON p.id = b.product_id
       LEFT JOIN formulations f ON f.id = b.formulation_id
       LEFT JOIN users u ON u.id = b.created_by_user_id
       WHERE b.id = $1`,
      [id]
    );
    if (!batch) return res.status(404).json({ error: 'Batch not found' });

    const steps = await db.any(
      `SELECT bs.*, array_agg(json_build_object('user_id', bsa.user_id, 'role', bsa.role, 'name', u.name)) FILTER (WHERE bsa.id IS NOT NULL) as assignments
       FROM batch_steps bs
       LEFT JOIN batch_step_assignments bsa ON bsa.batch_step_id = bs.id
       LEFT JOIN users u ON u.id = bsa.user_id
       WHERE bs.batch_id = $1
       GROUP BY bs.id
       ORDER BY bs.serial_num`,
      [id]
    );

    const sops = await db.any(
      `SELECT s.id, s.name FROM batch_sops bs JOIN sops s ON s.id = bs.sop_id WHERE bs.batch_id = $1`,
      [id]
    );

    let formulationItems: any[] = [];
    if (batch.formulation_id) {
      formulationItems = await db.any(
        `SELECT fi.*, m.name as material_name, m.display_unit,
                (fi.quantity * (1 + fi.overage_percent / 100) * $2 / 100000) AS required_qty,
                COALESCE((SELECT SUM(ii.quantity) FROM inventory_items ii WHERE ii.material_id = m.id AND ii.status = 'approved'), 0) AS available_stock
         FROM formulation_items fi
         JOIN materials m ON m.id = fi.material_id
         WHERE fi.formulation_id = $1
         ORDER BY fi.process_stage, fi.serial_num`,
        [batch.formulation_id, batch.batch_size]
      );
    }
    res.json({ batch: { ...batch, steps, sops, formulation_items: formulationItems } });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch batch' });
  }
});

// POST /api/batches — create new batch with steps and linked SOPs
const stepAssignmentSchema = z.object({
  user_id: z.number().int().positive(),
  role: z.string().default('operator')
});

const batchStepSchema = z.object({
  name: z.string().min(1),
  serial_num: z.number().int().positive(),
  assignments: z.array(stepAssignmentSchema).default([])
});

const createBatchSchema = z.object({
  batch_number: z.string().min(1),
  product_id: z.number().int().positive(),
  formulation_id: z.number().int().positive().optional(),
  batch_size: z.number().positive(),
  unit: z.string().default('units'),
  manufacture_date: z.string().optional(),
  expiry_date: z.string().optional(),
  sop_ids: z.array(z.number().int().positive()).default([]),
  steps: z.array(batchStepSchema).default([]),
  created_by_user_id: z.number().int().positive().optional()
});

batchesRouter.post('/', async (req, res) => {
  const parsed = createBatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const actor = res.locals.accessUser as { id: number };
  const plannedSteps = d.steps.length ? d.steps : [
    'Line clearance', 'Material dispensing', 'Manufacturing / processing',
    'In-process controls', 'Packaging and reconciliation'
  ].map((name, index) => ({ name, serial_num: index + 1, assignments: [] as { user_id: number; role: string }[] }));
  try {
    const result = await db.tx(async t => {
      const batch = await t.one(
        `INSERT INTO batches (batch_number, product_id, formulation_id, batch_size, unit, status, manufacture_date, expiry_date, created_by_user_id)
         VALUES ($1,$2,$3,$4,$5,'planned',$6,$7,$8) RETURNING *`,
        [
          d.batch_number,
          d.product_id,
          d.formulation_id ?? null,
          d.batch_size,
          d.unit,
          d.manufacture_date ? new Date(d.manufacture_date) : null,
          d.expiry_date ? new Date(d.expiry_date) : null,
          actor.id
        ]
      );

      for (const sopId of d.sop_ids) {
        await t.none(
          'INSERT INTO batch_sops (batch_id, sop_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',
          [batch.id, sopId]
        );
      }

      for (const step of plannedSteps) {
        const batchStep = await t.one(
          `INSERT INTO batch_steps (batch_id, serial_num, name, status) VALUES ($1,$2,$3,'pending') RETURNING *`,
          [batch.id, step.serial_num, step.name]
        );
        for (const assignment of step.assignments) {
          await t.none(
            'INSERT INTO batch_step_assignments (batch_step_id, user_id, role) VALUES ($1,$2,$3)',
            [batchStep.id, assignment.user_id, assignment.role]
          );
        }
      }
      return batch;
    });
    res.status(201).json({ batch: result });
  } catch (e: any) {
    if (e.code === '23505') return res.status(409).json({ error: 'Batch number already exists' });
    console.error(e);
    res.status(500).json({ error: 'Failed to create batch' });
  }
});

// PATCH /api/batches/:id/status — update status (planned, in_progress, qc_hold, qa_review, released, cancelled)
batchesRouter.patch('/:id/status', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { status } = req.body as { status?: string };
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
  const allowed = ['planned', 'in_progress', 'qc_hold', 'qa_review', 'released', 'rejected', 'cancelled'];
  if (!status || !allowed.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const actor = res.locals.accessUser as { id: number; isAdmin: boolean; roleName: string | null };
  try {
    const row = await db.tx(async (transaction) => {
      const current = await transaction.oneOrNone<{ status: string }>('SELECT status FROM batches WHERE id = $1 FOR UPDATE', id);
      if (!current) return { error: 'Batch not found.', statusCode: 404 as const };
      const transitions: Record<string, string[]> = {
        planned: ['in_progress', 'cancelled'],
        in_progress: ['qc_hold', 'qa_review'],
        qc_hold: ['in_progress'],
        qa_review: ['released', 'rejected']
      };
      if (!transitions[current.status]?.includes(status)) return { error: `Cannot move a ${current.status.replace('_', ' ')} batch to ${status.replace('_', ' ')}.`, statusCode: 409 as const };
      if (['qc_hold', 'rejected'].includes(status) && !reason) return { error: 'Enter a reason for the hold or rejection.', statusCode: 400 as const };
      const requiresQualityReview = ['released', 'rejected', 'qc_hold'].includes(status) || (current.status === 'qc_hold' && status === 'in_progress');
      if (requiresQualityReview && !isQualityReviewer(actor)) return { error: 'A QA/QC/Quality role or System Administrator is required for this disposition.', statusCode: 403 as const };
      if (status === 'qa_review') {
        const steps = await transaction.one<{ total: number; completed: number }>(
          `SELECT count(*)::int AS total, count(*) FILTER (WHERE status = 'completed')::int AS completed FROM batch_steps WHERE batch_id = $1`, id
        );
        if (!steps.total || steps.total !== steps.completed) return { error: 'Complete all batch steps before sending the batch to QA review.', statusCode: 409 as const };
      }
      const updated = await transaction.one(
        'UPDATE batches SET status=$1, updated_at=now() WHERE id=$2 RETURNING *', [status, id]
      );
      await transaction.none(
        `INSERT INTO audit_log(entity, entity_id, action, reason, performed_by_user_id, old_value, new_value)
         VALUES('batches', $1, 'STATUS_CHANGE', $2, $3, jsonb_build_object('status', $4), jsonb_build_object('status', $5))`,
        [id, reason || null, actor.id, current.status, status]
      );
      return { batch: updated };
    });
    if ('error' in row) return res.status(row.statusCode ?? 500).json({ error: row.error });
    if (!('batch' in row)) return res.status(404).json({ error: 'Batch not found.' });
    res.json({ batch: row.batch });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update status' });
  }
});

batchesRouter.patch('/:id/steps/:stepId', async (req, res) => {
  const batchId = Number(req.params.id);
  const stepId = Number(req.params.stepId);
  const { status } = req.body as { status?: unknown };
  if (!Number.isInteger(batchId) || batchId <= 0 || !Number.isInteger(stepId) || stepId <= 0) return res.status(400).json({ error: 'Invalid batch or step ID.' });
  if (status !== 'in_progress' && status !== 'completed' && status !== 'hold') return res.status(400).json({ error: 'Step status must be in_progress, completed or hold.' });
  const actor = res.locals.accessUser as { id: number; isAdmin: boolean; roleName: string | null };
  try {
    const result = await db.tx(async (transaction) => {
      const batch = await transaction.oneOrNone<{ status: string }>('SELECT status FROM batches WHERE id = $1 FOR UPDATE', batchId);
      if (!batch) return { error: 'Batch not found.', statusCode: 404 as const };
      if (batch.status !== 'in_progress') return { error: 'Start the batch before recording step activity.', statusCode: 409 as const };
      const step = await transaction.oneOrNone<{ id: number; serial_num: number; status: string }>(
        'SELECT id, serial_num, status FROM batch_steps WHERE id = $1 AND batch_id = $2 FOR UPDATE', [stepId, batchId]
      );
      if (!step) return { error: 'Batch step not found.', statusCode: 404 as const };
      if (status === 'hold' && !isQualityReviewer(actor)) return { error: 'A QA/QC/Quality role or System Administrator is required to place a step on hold.', statusCode: 403 as const };
      if (status === 'in_progress') {
        const previous = await transaction.one<{ incomplete: number }>(
          `SELECT count(*)::int AS incomplete FROM batch_steps WHERE batch_id = $1 AND serial_num < (SELECT serial_num FROM batch_steps WHERE id = $2) AND status != 'completed'`, [batchId, stepId]
        );
        if (previous.incomplete > 0 || !['pending', 'hold'].includes(step.status)) return { error: 'Complete earlier steps first. Only pending or held steps can start.', statusCode: 409 as const };
      }
      if (status === 'completed' && step.status !== 'in_progress') return { error: 'Start this step before completing it.', statusCode: 409 as const };
      const updated = await transaction.one(
        `UPDATE batch_steps SET status = $3,
           started_at = CASE WHEN $3 = 'in_progress' THEN COALESCE(started_at, now()) ELSE started_at END,
           completed_at = CASE WHEN $3 = 'completed' THEN now() ELSE NULL END
         WHERE id = $1 AND batch_id = $2 RETURNING *`, [stepId, batchId, status]
      );
      await transaction.none(
        `INSERT INTO audit_log(entity, entity_id, action, performed_by_user_id, old_value, new_value)
         VALUES('batch_steps', $1, 'STEP_STATUS_CHANGE', $2, jsonb_build_object('status', $3), jsonb_build_object('status', $4))`,
        [stepId, actor.id, step.status, status]
      );
      return { step: updated };
    });
    if ('error' in result) return res.status(result.statusCode ?? 500).json({ error: result.error });
    res.json({ step: result.step });
  } catch (error) {
    console.error('Unable to update batch step:', error);
    res.status(503).json({ error: 'Unable to update batch step.' });
  }
});

// GET /api/batches/:id/inventory-check — check if needed formulation items are in stock
batchesRouter.get('/:id/inventory-check', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid ID' });
  try {
    const batch = await db.oneOrNone('SELECT * FROM batches WHERE id=$1', [id]);
    if (!batch || !batch.formulation_id) return res.json({ shortages: [], all_available: true });
    const items = await db.any(
      `SELECT fi.material_id, m.name as material_name, fi.unit,
              (fi.quantity * (1 + fi.overage_percent / 100) * $2 / 100000) AS required_qty,
              COALESCE((SELECT SUM(ii.quantity) FROM inventory_items ii WHERE ii.material_id = m.id AND ii.status='approved'), 0) AS available_qty
       FROM formulation_items fi
       JOIN materials m ON m.id = fi.material_id
       WHERE fi.formulation_id = $1`,
      [batch.formulation_id, batch.batch_size]
    );
    const shortages = items.filter((i: any) => parseFloat(i.available_qty) < parseFloat(i.required_qty));
    res.json({ shortages, all_available: shortages.length === 0 });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to check inventory' });
  }
});

