import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';

export const adminRouter = Router();
const allowedPermissions = new Set(['dashboard', 'batches', 'rm-requests', 'formulations', 'sops', 'inventory', 'quality', 'maintenance', 'audit', 'settings', 'users']);

function validPermissions(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((permission) => typeof permission === 'string' && allowedPermissions.has(permission));
}

function validId(value: string) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

adminRouter.get('/users', async (_request, response) => {
  try {
    const users = await db.manyOrNone(
      `SELECT u.id, u.name, u.email, u.created_at, u.role_id,
              r.name AS role_name, r.is_admin
       FROM users u LEFT JOIN roles r ON r.id = u.role_id
       ORDER BY u.created_at DESC, u.id DESC`
    );
    response.json({ users });
  } catch (error) {
    console.error('Unable to list users:', error);
    response.status(503).json({ error: 'Unable to load users.' });
  }
});

adminRouter.post('/users', async (request, response) => {
  const { name, email, password, roleId } = request.body as { name?: unknown; email?: unknown; password?: unknown; roleId?: unknown };
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) return response.status(400).json({ error: 'Enter a name up to 120 characters.' });
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return response.status(400).json({ error: 'Enter a valid email.' });
  if (typeof password !== 'string' || password.length < 8) return response.status(400).json({ error: 'Password must be at least 8 characters.' });
  if (roleId !== undefined && roleId !== null && (!Number.isInteger(roleId) || Number(roleId) < 1)) return response.status(400).json({ error: 'Select a valid role or leave the user unassigned.' });

  try {
    if (roleId !== undefined && roleId !== null) {
      const roleExists = await db.oneOrNone('SELECT id FROM roles WHERE id = $1', roleId);
      if (!roleExists) return response.status(400).json({ error: 'Selected role does not exist.' });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await db.one(
      `INSERT INTO users(name, email, password_hash, role_id)
       VALUES($1, lower($2), $3, $4)
       RETURNING id, name, email, created_at, role_id`,
      [name.trim(), email.trim(), passwordHash, roleId ?? null]
    );
    response.status(201).json({ user });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') return response.status(409).json({ error: 'Another user already has this email.' });
    console.error('Unable to create user:', error);
    response.status(503).json({ error: 'Unable to create user.' });
  }
});

adminRouter.patch('/users/:id', async (request, response) => {
  const id = validId(request.params.id);
  const { name, email, roleId } = request.body as { name?: unknown; email?: unknown; roleId?: unknown };
  if (!id) return response.status(400).json({ error: 'Invalid user ID.' });
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) return response.status(400).json({ error: 'Enter a name up to 120 characters.' });
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return response.status(400).json({ error: 'Enter a valid email.' });
  if (roleId !== null && (!Number.isInteger(roleId) || Number(roleId) < 1)) return response.status(400).json({ error: 'Select a valid role or leave the user unassigned.' });

  try {
    if (roleId !== null) {
      const roleExists = await db.oneOrNone('SELECT id FROM roles WHERE id = $1', roleId);
      if (!roleExists) return response.status(400).json({ error: 'Selected role does not exist.' });
    }
    const previous = await db.oneOrNone<{ role_id: number | null; is_admin: boolean | null }>(
      'SELECT u.role_id, r.is_admin FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE u.id = $1', id
    );
    if (!previous) return response.status(404).json({ error: 'User not found.' });
    if (previous.is_admin && roleId !== previous.role_id) {
      const admins = await db.one<{ count: number }>('SELECT count(*)::int AS count FROM users u JOIN roles r ON r.id = u.role_id WHERE r.is_admin = true');
      if (admins.count <= 1) return response.status(409).json({ error: 'Assign another administrator before changing this user’s role.' });
    }
    const user = await db.oneOrNone(
      `UPDATE users SET name = $2, email = lower($3), role_id = $4
       WHERE id = $1 RETURNING id, name, email, created_at, role_id`,
      [id, name.trim(), email.trim(), roleId]
    );
    response.json({ user });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') return response.status(409).json({ error: 'Another user already has this email.' });
    console.error('Unable to update user:', error);
    response.status(503).json({ error: 'Unable to update user.' });
  }
});

adminRouter.delete('/users/:id', async (request, response) => {
  const id = validId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Invalid user ID.' });
  const actor = response.locals.accessUser as { id: number };
  if (actor.id === id) return response.status(409).json({ error: 'You cannot delete your own administrator account.' });
  try {
    const target = await db.oneOrNone<{ is_admin: boolean | null }>(
      'SELECT r.is_admin FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE u.id = $1', id
    );
    if (!target) return response.status(404).json({ error: 'User not found.' });
    if (target.is_admin) {
      const admins = await db.one<{ count: number }>('SELECT count(*)::int AS count FROM users u JOIN roles r ON r.id = u.role_id WHERE r.is_admin = true');
      if (admins.count <= 1) return response.status(409).json({ error: 'You cannot delete the last administrator.' });
    }
    await db.none('DELETE FROM users WHERE id = $1', id);
    response.status(204).send();
  } catch (error) {
    console.error('Unable to delete user:', error);
    response.status(503).json({ error: 'Unable to delete user.' });
  }
});

adminRouter.get('/roles', async (_request, response) => {
  try {
    const roles = await db.manyOrNone(
      `SELECT r.id, r.name, r.description, r.permissions, r.is_admin,
              count(u.id)::int AS assigned_users
       FROM roles r LEFT JOIN users u ON u.role_id = r.id
       GROUP BY r.id ORDER BY r.is_admin DESC, r.name`
    );
    response.json({ roles });
  } catch (error) {
    console.error('Unable to list roles:', error);
    response.status(503).json({ error: 'Unable to load roles.' });
  }
});

adminRouter.post('/roles', async (request, response) => {
  const { name, description, permissions } = request.body as { name?: unknown; description?: unknown; permissions?: unknown };
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) return response.status(400).json({ error: 'Enter a role name up to 80 characters.' });
  if (typeof description !== 'string' || description.length > 500) return response.status(400).json({ error: 'Enter a description up to 500 characters.' });
  if (!validPermissions(permissions)) return response.status(400).json({ error: 'Role permissions contain an unknown module.' });
  try {
    const role = await db.one(
      'INSERT INTO roles(name, description, permissions) VALUES($1, $2, $3) RETURNING id, name, description, permissions, is_admin',
      [name.trim(), description.trim(), [...new Set(permissions)]]
    );
    response.status(201).json({ role });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') return response.status(409).json({ error: 'A role with this name already exists.' });
    console.error('Unable to create role:', error);
    response.status(503).json({ error: 'Unable to create role.' });
  }
});

adminRouter.patch('/roles/:id', async (request, response) => {
  const id = validId(request.params.id);
  const { name, description, permissions } = request.body as { name?: unknown; description?: unknown; permissions?: unknown };
  if (!id) return response.status(400).json({ error: 'Invalid role ID.' });
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) return response.status(400).json({ error: 'Enter a role name up to 80 characters.' });
  if (typeof description !== 'string' || description.length > 500) return response.status(400).json({ error: 'Enter a description up to 500 characters.' });
  if (!validPermissions(permissions)) return response.status(400).json({ error: 'Role permissions contain an unknown module.' });
  try {
    const role = await db.oneOrNone(
      `UPDATE roles SET name = $2, description = $3, permissions = $4
       WHERE id = $1 AND is_admin = false
       RETURNING id, name, description, permissions, is_admin`,
      [id, name.trim(), description.trim(), [...new Set(permissions)]]
    );
    if (!role) return response.status(404).json({ error: 'Role not found or is a protected administrator role.' });
    response.json({ role });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') return response.status(409).json({ error: 'A role with this name already exists.' });
    console.error('Unable to update role:', error);
    response.status(503).json({ error: 'Unable to update role.' });
  }
});

adminRouter.delete('/roles/:id', async (request, response) => {
  const id = validId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Invalid role ID.' });
  try {
    const role = await db.oneOrNone<{ is_admin: boolean; assigned_users: number }>(
      `SELECT r.is_admin, count(u.id)::int AS assigned_users
       FROM roles r LEFT JOIN users u ON u.role_id = r.id
       WHERE r.id = $1 GROUP BY r.id`, id
    );
    if (!role) return response.status(404).json({ error: 'Role not found.' });
    if (role.is_admin) return response.status(409).json({ error: 'The system administrator role cannot be deleted.' });
    if (role.assigned_users > 0) return response.status(409).json({ error: 'Reassign users before deleting this role.' });
    await db.none('DELETE FROM roles WHERE id = $1', id);
    response.status(204).send();
  } catch (error) {
    console.error('Unable to delete role:', error);
    response.status(503).json({ error: 'Unable to delete role.' });
  }
});
