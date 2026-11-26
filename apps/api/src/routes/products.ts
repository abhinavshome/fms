import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';

export const productsRouter = Router();

// GET /api/products — list all products with product types
productsRouter.get('/', async (_req, res) => {
  try {
    const rows = await db.any(`
      SELECT p.*, pt.name as product_type_name
      FROM products p
      LEFT JOIN product_types pt ON pt.id = p.product_type_id
      ORDER BY p.name
    `);
    res.json({ products: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

// POST /api/products — create new product
const createProductSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(1),
  product_type_id: z.number().int().optional(),
  strength: z.string().optional(),
  dosage_form: z.string().optional()
});

productsRouter.post('/', async (req, res) => {
  const parsed = createProductSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  try {
    const row = await db.one(
      `INSERT INTO products (name, code, product_type_id, strength, dosage_form)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [d.name, d.code, d.product_type_id ?? null, d.strength ?? null, d.dosage_form ?? null]
    );
    res.status(201).json({ product: row });
  } catch (e: any) {
    if (e.code === '23505') return res.status(409).json({ error: 'Product code already exists' });
    console.error(e);
    res.status(500).json({ error: 'Failed to create product' });
  }
});

// GET /api/products/types — list product types (Tablet, Capsule, Syrup, etc.)
productsRouter.get('/types', async (_req, res) => {
  try {
    const rows = await db.any('SELECT * FROM product_types ORDER BY name');
    res.json({ product_types: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch product types' });
  }
});

// POST /api/products/types — create product type
productsRouter.post('/types', async (req, res) => {
  const { name, description } = req.body as { name?: string; description?: string };
  if (!name) return res.status(400).json({ error: 'Name is required' });
  try {
    const row = await db.one(
      'INSERT INTO product_types (name, description) VALUES ($1,$2) RETURNING *',
      [name, description ?? null]
    );
    res.status(201).json({ product_type: row });
  } catch (e: any) {
    if (e.code === '23505') return res.status(409).json({ error: 'Product type already exists' });
    console.error(e);
    res.status(500).json({ error: 'Failed to create product type' });
  }
});

