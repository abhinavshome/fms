import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';

export const formulationsRouter = Router();

formulationsRouter.get('/catalog', async (_request, response) => {
  try {
    const [products, materials] = await Promise.all([
      db.any('SELECT id, name, code FROM products ORDER BY name'),
      db.any('SELECT id, name, code, display_unit FROM materials ORDER BY name')
    ]);
    response.json({ products, materials });
  } catch (error) {
    console.error('Unable to load formulation catalog:', error);
    response.status(503).json({ error: 'Unable to load product and material options.' });
  }
});

// GET /api/formulations — list all formulations with creator name and product name
formulationsRouter.get('/', async (_req, res) => {
  try {
    const rows = await db.any(`
      SELECT f.id, f.name, f.version, f.created_at,
             u.name as created_by_name,
             p.name as product_name
      FROM formulations f
      LEFT JOIN users u ON u.id = f.created_by_user_id
      LEFT JOIN products p ON p.id = f.product_id
      ORDER BY f.created_at DESC
    `);
    res.json({ formulations: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch formulations' });
  }
});

// GET /api/formulations/:id — get one formulation with all structured items
formulationsRouter.get('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid ID' });
  try {
    const formulation = await db.oneOrNone(
      `SELECT f.*, u.name as created_by_name, p.name as product_name
       FROM formulations f
       LEFT JOIN users u ON u.id = f.created_by_user_id
       LEFT JOIN products p ON p.id = f.product_id
       WHERE f.id = $1`,
      [id]
    );
    if (!formulation) return res.status(404).json({ error: 'Formulation not found' });
    const items = await db.any(
      `SELECT fi.*, m.name as material_name, m.display_unit, m.specification
       FROM formulation_items fi
       JOIN materials m ON m.id = fi.material_id
       WHERE fi.formulation_id = $1
       ORDER BY fi.process_stage, fi.serial_num`,
      [id]
    );
    res.json({ formulation: { ...formulation, items } });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch formulation' });
  }
});

// POST /api/formulations — create formulation with items in stages
const itemSchema = z.object({
  material_id: z.number().int().positive(),
  process_stage: z.string().min(1),
  quantity: z.number().positive(),
  overage_percent: z.number().min(0).default(0),
  unit: z.string().min(1),
  serial_num: z.number().int().positive()
});

const createFormulationSchema = z.object({
  name: z.string().min(1),
  product_id: z.number().int().positive().optional(),
  version: z.string().default('1.0'),
  created_by_user_id: z.number().int().positive().optional(),
  items: z.array(itemSchema).min(1)
});

formulationsRouter.post('/', async (req, res) => {
  const parsed = createFormulationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const actor = res.locals.accessUser as { id: number };
  try {
    const result = await db.tx(async t => {
      const formulation = await t.one(
        `INSERT INTO formulations (name, product_id, version, created_by_user_id)
         VALUES ($1,$2,$3,$4) RETURNING *`,
        [d.name, d.product_id ?? null, d.version, actor.id]
      );
      for (const item of d.items) {
        await t.none(
          `INSERT INTO formulation_items (formulation_id, material_id, process_stage, quantity, overage_percent, unit, serial_num)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [formulation.id, item.material_id, item.process_stage, item.quantity, item.overage_percent, item.unit, item.serial_num]
        );
      }
      return formulation;
    });
    res.status(201).json({ formulation: result });
  } catch (e: any) {
    if (e.code === '23505') {
      return res.status(409).json({ error: 'Formulation with this name and version already exists' });
    }
    console.error(e);
    res.status(500).json({ error: 'Failed to create formulation' });
  }
});

