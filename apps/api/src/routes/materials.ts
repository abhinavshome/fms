import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';

export const materialsRouter = Router();

// GET /api/materials — list all materials with current stock (aggregate from inventory_items)
materialsRouter.get('/', async (_req, res) => {
  try {
    const rows = await db.any(`
      SELECT
        m.id, m.name, m.code, m.category, m.display_unit, m.specification, m.reorder_level, m.created_at,
        COALESCE(SUM(ii.quantity) FILTER (WHERE ii.status = 'approved'), 0) AS current_stock,
        COALESCE(SUM(ii.quantity) FILTER (WHERE ii.status = 'quarantined'), 0) AS quarantined_stock
      FROM materials m
      LEFT JOIN inventory_items ii ON ii.material_id = m.id AND ii.status = 'approved'
      GROUP BY m.id
      ORDER BY m.name
    `);
    res.json({ materials: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch materials' });
  }
});

materialsRouter.get('/lots', async (_request, response) => {
  try {
    const lots = await db.any(
      `SELECT ii.id, ii.material_id, m.name AS material_name, m.code AS material_code,
              ii.lot_number, ii.quantity, ii.unit, ii.location, ii.expiry_date, ii.status,
              ii.created_at, ii.updated_at
       FROM inventory_items ii JOIN materials m ON m.id = ii.material_id
       ORDER BY CASE ii.status WHEN 'quarantined' THEN 0 ELSE 1 END, ii.created_at DESC`
    );
    response.json({ lots });
  } catch (error) {
    console.error('Unable to load inventory lots:', error);
    response.status(503).json({ error: 'Unable to load inventory lots.' });
  }
});

materialsRouter.patch('/lots/:id/status', async (request, response) => {
  const id = Number(request.params.id);
  const { status } = request.body as { status?: unknown };
  if (!Number.isInteger(id) || id <= 0) return response.status(400).json({ error: 'Invalid lot ID.' });
  if (status !== 'approved' && status !== 'rejected') return response.status(400).json({ error: 'Choose approved or rejected.' });
  const actor = response.locals.accessUser as { id: number; isAdmin: boolean; roleName: string | null };
  if (!actor.isAdmin && !/(quality|\bqa\b|\bqc\b)/i.test(actor.roleName ?? '')) {
    return response.status(403).json({ error: 'Only Quality roles or a System Administrator can review quarantined lots.' });
  }
  try {
    const lot = await db.tx(async (transaction) => {
      const current = await transaction.oneOrNone<{ id: number; material_id: number; quantity: number; unit: string }>(
        `SELECT id, material_id, quantity, unit FROM inventory_items WHERE id = $1 AND status = 'quarantined' FOR UPDATE`, id
      );
      if (!current) return null;
      const updated = await transaction.one(
        `UPDATE inventory_items SET status = $2, updated_at = now() WHERE id = $1 RETURNING id, material_id, lot_number, quantity, unit, status, updated_at`,
        [id, status]
      );
      await transaction.none(
        `INSERT INTO inventory_movements(inventory_item_id, movement_type, quantity_change, balance_after, performed_by_user_id, reason)
         VALUES($1, $2, 0, $3, $4, $5)`,
        [id, status === 'approved' ? 'released' : 'rejected', current.quantity, actor.id, `Quality review: ${status}`]
      );
      return updated;
    });
    if (!lot) return response.status(409).json({ error: 'This lot is no longer in quarantine or does not exist.' });
    response.json({ lot });
  } catch (error) {
    console.error('Unable to review inventory lot:', error);
    response.status(503).json({ error: 'Unable to update lot status.' });
  }
});

// POST /api/materials — create new material master
const createMaterialSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(1),
  category: z.enum(['api', 'excipient', 'packing', 'other']).default('excipient'),
  display_unit: z.string().min(1),
  specification: z.string().optional(),
  reorder_level: z.number().min(0).default(0)
});

materialsRouter.post('/', async (req, res) => {
  const parsed = createMaterialSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  try {
    const row = await db.one(
      `INSERT INTO materials (name, code, category, display_unit, specification, reorder_level)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [d.name, d.code, d.category, d.display_unit, d.specification ?? null, d.reorder_level]
    );
    res.status(201).json({ material: row });
  } catch (e: any) {
    if (e.code === '23505') return res.status(409).json({ error: 'Material code already exists' });
    console.error(e);
    res.status(500).json({ error: 'Failed to create material' });
  }
});

// POST /api/materials/item-in — record stock receipt
const itemInSchema = z.object({
  material_id: z.number().int().positive(),
  lot_number: z.string().min(1),
  quantity: z.number().positive(),
  unit: z.string().min(1),
  supplier: z.string().optional(),
  invoice_ref: z.string().optional(),
  expiry_date: z.string().optional(),
  location: z.string().optional(),
  performed_by_user_id: z.number().int().positive().optional()
});

materialsRouter.post('/item-in', async (req, res) => {
  const parsed = itemInSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const actor = res.locals.accessUser as { id: number };
  try {
    const result = await db.tx(async t => {
      // Received lots remain quarantined until a quality role reviews them.
      const item = await t.one(
        `INSERT INTO inventory_items (material_id, lot_number, quantity, unit, location, expiry_date, status)
         VALUES ($1,$2,$3,$4,$5,$6,'quarantined') RETURNING *`,
        [d.material_id, d.lot_number, d.quantity, d.unit, d.location ?? null, d.expiry_date ?? null]
      );
      // Record immutable movement ledger entry
      await t.none(
        `INSERT INTO inventory_movements (inventory_item_id, movement_type, quantity_change, balance_after, performed_by_user_id, reason)
         VALUES ($1,'item_in',$2,$3,$4,$5)`,
        [item.id, d.quantity, d.quantity, actor.id, `Item In: ${d.supplier ?? 'Direct Receipt'} Ref: ${d.invoice_ref ?? 'N/A'}`]
      );
      return item;
    });
    res.status(201).json({ inventory_item: result });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to record item in' });
  }
});

// POST /api/materials/item-out — record stock issue (FEFO order, prevents negative stock)
const itemOutSchema = z.object({
  material_id: z.number().int().positive(),
  quantity: z.number().positive(),
  reason: z.string().min(1),
  reference: z.string().optional(),
  performed_by_user_id: z.number().int().positive().optional()
});

materialsRouter.post('/item-out', async (req, res) => {
  const parsed = itemOutSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const actor = res.locals.accessUser as { id: number };
  try {
    const result = await db.tx(async t => {
      // Get approved lots ordered by expiry date (FEFO)
      const lots = await t.any(
        `SELECT id, quantity FROM inventory_items
         WHERE material_id = $1 AND status = 'approved' AND quantity > 0
         ORDER BY expiry_date ASC NULLS LAST, created_at ASC`,
        [d.material_id]
      );
      const totalAvailable = lots.reduce((sum: number, l: any) => sum + parseFloat(l.quantity), 0);
      if (totalAvailable < d.quantity) {
        throw new Error(`Insufficient stock. Available: ${totalAvailable}, Requested: ${d.quantity}`);
      }

      let remaining = d.quantity;
      const movements = [];
      for (const lot of lots) {
        if (remaining <= 0) break;
        const currentQty = parseFloat(lot.quantity);
        const deduct = Math.min(remaining, currentQty);
        const newQty = currentQty - deduct;
        await t.none('UPDATE inventory_items SET quantity = $1, updated_at = now() WHERE id = $2', [newQty, lot.id]);
        const m = await t.one(
          `INSERT INTO inventory_movements (inventory_item_id, movement_type, quantity_change, balance_after, performed_by_user_id, reason)
           VALUES ($1,'item_out',$2,$3,$4,$5) RETURNING id`,
          [lot.id, -deduct, newQty, actor.id, d.reason]
        );
        movements.push(m);
        remaining -= deduct;
      }
      return movements;
    });
    res.json({ movements: result });
  } catch (e: any) {
    if (e.message?.startsWith('Insufficient stock')) {
      return res.status(409).json({ error: e.message });
    }
    console.error(e);
    res.status(500).json({ error: 'Failed to record item out' });
  }
});

// GET /api/materials/:id/history — transaction history for one material
materialsRouter.get('/:id/history', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid ID' });
  try {
    const rows = await db.any(
      `SELECT im.*, ii.lot_number, ii.unit, u.name as performed_by
       FROM inventory_movements im
       JOIN inventory_items ii ON ii.id = im.inventory_item_id
       LEFT JOIN users u ON u.id = im.performed_by_user_id
       WHERE ii.material_id = $1
       ORDER BY im.created_at DESC
       LIMIT 100`,
      [id]
    );
    res.json({ history: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

