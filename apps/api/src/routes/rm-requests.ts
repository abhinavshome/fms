import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';

export const rmRequestsRouter = Router();

rmRequestsRouter.get('/catalog', async (_request, response) => {
  try {
    const [batches, materials] = await Promise.all([
      db.any(`SELECT b.id, b.batch_number, p.name AS product_name FROM batches b JOIN products p ON p.id = b.product_id WHERE b.status != 'cancelled' ORDER BY b.created_at DESC`),
      db.any('SELECT id, name, code, display_unit FROM materials ORDER BY name')
    ]);
    response.json({ batches, materials });
  } catch (error) {
    console.error('Unable to load material request catalog:', error);
    response.status(503).json({ error: 'Unable to load batch and material options.' });
  }
});

// GET /api/rm-requests — list all RM requests
rmRequestsRouter.get('/', async (_req, res) => {
  try {
    const rows = await db.any(`
      SELECT r.*, b.batch_number,
             u1.name as requested_by_name,
             u2.name as processed_by_name
      FROM rm_requests r
      JOIN batches b ON b.id = r.batch_id
      LEFT JOIN users u1 ON u1.id = r.requested_by_user_id
      LEFT JOIN users u2 ON u2.id = r.processed_by_user_id
      ORDER BY r.created_at DESC
    `);
    res.json({ rm_requests: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch RM requests' });
  }
});

// GET /api/rm-requests/:id — get one with items and available stock per item
rmRequestsRouter.get('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid ID' });
  try {
    const request = await db.oneOrNone(
      `SELECT r.*, b.batch_number, u1.name as requested_by_name, u2.name as processed_by_name
       FROM rm_requests r
       JOIN batches b ON b.id = r.batch_id
       LEFT JOIN users u1 ON u1.id = r.requested_by_user_id
       LEFT JOIN users u2 ON u2.id = r.processed_by_user_id
       WHERE r.id = $1`,
      [id]
    );
    if (!request) return res.status(404).json({ error: 'RM request not found' });
    const items = await db.any(
      `SELECT ri.*, m.name as material_name, m.display_unit,
              COALESCE((SELECT SUM(ii.quantity) FROM inventory_items ii WHERE ii.material_id = m.id AND ii.status = 'approved'), 0) AS available_quantity
       FROM rm_request_items ri
       JOIN materials m ON m.id = ri.material_id
       WHERE ri.rm_request_id = $1`,
      [id]
    );
    res.json({ rm_request: { ...request, items } });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch RM request' });
  }
});

// POST /api/rm-requests — create RM request from a batch
const requestItemSchema = z.object({
  material_id: z.number().int().positive(),
  requested_quantity: z.number().positive(),
  unit: z.string().min(1)
});

const createRmRequestSchema = z.object({
  batch_id: z.number().int().positive(),
  requested_by_user_id: z.number().int().positive(),
  items: z.array(requestItemSchema).min(1)
});

rmRequestsRouter.post('/', async (req, res) => {
  const parsed = createRmRequestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const actor = res.locals.accessUser as { id: number };
  try {
    const result = await db.tx(async t => {
      const count = await t.one('SELECT COUNT(*)+1 as n FROM rm_requests', [], (r: any) => parseInt(r.n, 10));
      const reqNumber = `RMR-${String(count).padStart(4, '0')}`;
      const request = await t.one(
        `INSERT INTO rm_requests (request_number, batch_id, requested_by_user_id, status)
         VALUES ($1,$2,$3,'pending') RETURNING *`,
        [reqNumber, d.batch_id, actor.id]
      );
      for (const item of d.items) {
        await t.none(
          `INSERT INTO rm_request_items (rm_request_id, material_id, requested_quantity, unit)
           VALUES ($1,$2,$3,$4)`,
          [request.id, item.material_id, item.requested_quantity, item.unit]
        );
      }
      return request;
    });
    res.status(201).json({ rm_request: result });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create RM request' });
  }
});

// POST /api/rm-requests/:id/complete — store keeper fulfills (issues inventory with FEFO)
rmRequestsRouter.post('/:id/complete', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const actor = res.locals.accessUser as { id: number };
  try {
    const result = await db.tx(async t => {
      const request = await t.oneOrNone(
        `SELECT * FROM rm_requests WHERE id = $1 AND status = 'pending'`,
        [id]
      );
      if (!request) throw new Error('Request not found or not in pending status');

      const items = await t.any('SELECT * FROM rm_request_items WHERE rm_request_id = $1', [id]);
      for (const item of items) {
        const lots = await t.any(
          `SELECT id, quantity FROM inventory_items
           WHERE material_id = $1 AND status = 'approved' AND quantity > 0
           ORDER BY expiry_date ASC NULLS LAST, created_at ASC`,
          [item.material_id]
        );
        const totalAvail = lots.reduce((s: number, l: any) => s + parseFloat(l.quantity), 0);
        const reqQty = parseFloat(item.requested_quantity);
        if (totalAvail < reqQty) {
          throw new Error(`Insufficient stock for material ID ${item.material_id}. Need ${reqQty}, have ${totalAvail}`);
        }

        let rem = reqQty;
        let fulfilled = 0;
        for (const lot of lots) {
          if (rem <= 0) break;
          const currentLotQty = parseFloat(lot.quantity);
          const deduct = Math.min(rem, currentLotQty);
          const newQty = currentLotQty - deduct;
          await t.none('UPDATE inventory_items SET quantity = $1, updated_at = now() WHERE id = $2', [newQty, lot.id]);
          await t.none(
            `INSERT INTO inventory_movements (inventory_item_id, movement_type, quantity_change, balance_after, performed_by_user_id, reason)
             VALUES ($1,'item_out',$2,$3,$4,$5)`,
            [lot.id, -deduct, newQty, actor.id, `RM Request ${request.request_number}`]
          );
          rem -= deduct;
          fulfilled += deduct;
        }
        await t.none('UPDATE rm_request_items SET fulfilled_quantity = $1 WHERE id = $2', [fulfilled, item.id]);
      }

      return t.one(
        `UPDATE rm_requests SET status = 'fulfilled', processed_by_user_id = $1, updated_at = now() WHERE id = $2 RETURNING *`,
        [actor.id, id]
      );
    });
    res.json({ rm_request: result });
  } catch (e: any) {
    if (e.message?.startsWith('Insufficient') || e.message?.startsWith('Request not')) {
      return res.status(409).json({ error: e.message });
    }
    console.error(e);
    res.status(500).json({ error: 'Failed to complete RM request' });
  }
});

// POST /api/rm-requests/:id/reject — store keeper rejects with reason
rmRequestsRouter.post('/:id/reject', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { reason } = req.body as { reason?: string };
  const actor = res.locals.accessUser as { id: number };
  try {
    const row = await db.oneOrNone(
      `UPDATE rm_requests SET status = 'rejected', rejection_reason = $1, processed_by_user_id = $2, updated_at = now()
       WHERE id = $3 AND status = 'pending' RETURNING *`,
      [reason ?? null, actor.id, id]
    );
    if (!row) return res.status(404).json({ error: 'Request not found or not in pending status' });
    res.json({ rm_request: row });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to reject RM request' });
  }
});

