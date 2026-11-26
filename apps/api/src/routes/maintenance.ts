import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';

export const maintenanceRouter = Router();

maintenanceRouter.get('/equipment', async (_request, response) => {
  try {
    response.json({ equipment: await db.any('SELECT * FROM equipment ORDER BY equipment_tag') });
  } catch (error) {
    console.error('Unable to load equipment:', error);
    response.status(503).json({ error: 'Unable to load the equipment register.' });
  }
});

maintenanceRouter.get('/tasks', async (_request, response) => {
  try {
    const tasks = await db.any(
      `SELECT t.*, e.equipment_tag, e.name AS equipment_name, e.location,
              u.name AS performed_by,
              CASE WHEN t.status IN ('scheduled','in_progress') AND t.due_date < CURRENT_DATE THEN true ELSE false END AS is_overdue
       FROM maintenance_tasks t JOIN equipment e ON e.id = t.equipment_id
       LEFT JOIN users u ON u.id = t.performed_by_user_id
       WHERE t.status != 'cancelled' ORDER BY t.due_date ASC, t.id`
    );
    response.json({ tasks });
  } catch (error) {
    console.error('Unable to load maintenance schedule:', error);
    response.status(503).json({ error: 'Unable to load the maintenance schedule.' });
  }
});

const equipmentSchema = z.object({ equipment_tag: z.string().trim().min(2).max(80), name: z.string().trim().min(2).max(180), location: z.string().trim().max(180).nullable().optional() });

maintenanceRouter.post('/equipment', async (request, response) => {
  const parsed = equipmentSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: parsed.error.flatten() });
  try {
    const equipment = await db.one(
      'INSERT INTO equipment(equipment_tag, name, location) VALUES($1,$2,$3) RETURNING *',
      [parsed.data.equipment_tag, parsed.data.name, parsed.data.location ?? null]
    );
    response.status(201).json({ equipment });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') return response.status(409).json({ error: 'That equipment tag already exists.' });
    console.error('Unable to create equipment:', error);
    response.status(503).json({ error: 'Unable to register equipment.' });
  }
});

const taskSchema = z.object({
  equipment_id: z.number().int().positive(),
  activity: z.string().trim().min(5).max(1000),
  task_type: z.enum(['preventive', 'calibration', 'qualification', 'repair']),
  due_date: z.string().date()
});

maintenanceRouter.post('/tasks', async (request, response) => {
  const parsed = taskSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: parsed.error.flatten() });
  try {
    const task = await db.one(
      `INSERT INTO maintenance_tasks(equipment_id, activity, task_type, due_date)
       VALUES($1,$2,$3,$4) RETURNING *`,
      [parsed.data.equipment_id, parsed.data.activity, parsed.data.task_type, parsed.data.due_date]
    );
    response.status(201).json({ task });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23503') return response.status(400).json({ error: 'Select an equipment record that exists.' });
    console.error('Unable to schedule maintenance:', error);
    response.status(503).json({ error: 'Unable to schedule maintenance.' });
  }
});

maintenanceRouter.patch('/tasks/:id', async (request, response) => {
  const id = Number(request.params.id);
  const { status, completion_note } = request.body as { status?: unknown; completion_note?: unknown };
  if (!Number.isInteger(id) || id <= 0) return response.status(400).json({ error: 'Invalid maintenance task ID.' });
  if (status !== 'in_progress' && status !== 'completed') return response.status(400).json({ error: 'Choose in_progress or completed.' });
  if (completion_note !== undefined && (typeof completion_note !== 'string' || completion_note.trim().length < 5 || completion_note.length > 3000)) return response.status(400).json({ error: 'Enter a completion note of 5 to 3000 characters.' });
  const actor = response.locals.accessUser as { id: number };
  try {
    const task = await db.tx(async (transaction) => {
      const current = await transaction.oneOrNone<{ status: string }>('SELECT status FROM maintenance_tasks WHERE id = $1 FOR UPDATE', id);
      if (!current) return { error: 'Maintenance task not found.', code: 404 as const };
      if (!['scheduled', 'in_progress'].includes(current.status)) return { error: 'This maintenance task is already closed.', code: 409 as const };
      if (status === 'completed' && !String(completion_note ?? '').trim()) return { error: 'Record completion details before closing the task.', code: 400 as const };
      const updated = await transaction.one(
        `UPDATE maintenance_tasks SET status = $2,
           completed_at = CASE WHEN $2 = 'completed' THEN now() ELSE NULL END,
           performed_by_user_id = CASE WHEN $2 = 'completed' THEN $3 ELSE performed_by_user_id END,
           completion_note = CASE WHEN $2 = 'completed' THEN $4 ELSE completion_note END,
           updated_at = now() WHERE id = $1 RETURNING *`,
        [id, status, actor.id, typeof completion_note === 'string' ? completion_note.trim() : null]
      );
      return { task: updated };
    });
    if ('error' in task) return response.status(task.code ?? 500).json({ error: task.error });
    response.json({ task: task.task });
  } catch (error) {
    console.error('Unable to update maintenance task:', error);
    response.status(503).json({ error: 'Unable to update maintenance task.' });
  }
});
