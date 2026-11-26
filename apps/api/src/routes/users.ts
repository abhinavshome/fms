import bcrypt from 'bcryptjs';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../db.js';
import { authenticate, loadAccessUser, requireAdmin } from '../middleware/access.js';
import { adminRouter } from './user-admin.js';

export const usersRouter = Router();
const authCookie = 'fms_auth';
const jwtSecret = process.env.JWT_SECRET ?? 'development-only-secret';

function recordAuthenticationActivity(userId: number, action: 'LOGIN' | 'SIGNUP') {
  void db.none(
    `INSERT INTO audit_log(entity, entity_id, action, performed_by_user_id)
     VALUES('/api/users', $1, $2, $1)`,
    [userId, action]
  ).catch((error) => console.error('Unable to record authentication activity:', error));
}

function getAuthToken(cookieHeader: string | undefined) {
  return cookieHeader?.split(';').map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(`${authCookie}=`))?.slice(authCookie.length + 1);
}

usersRouter.get('/me', async (request, response) => {
  const token = getAuthToken(request.headers.cookie);
  if (!token) {
    response.status(401).json({ error: 'Not authenticated.' });
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret);
    if (typeof payload === 'string' || !payload.sub) throw new Error('Invalid token');
    const user = await loadAccessUser(payload.sub);
    if (!user) throw new Error('User not found');
    response.json({ user });
  } catch {
    response.status(401).json({ error: 'Not authenticated.' });
  }
});

usersRouter.patch('/me', authenticate, async (request, response) => {
  const { name, email, currentPassword, newPassword } = request.body as { name?: unknown; email?: unknown; currentPassword?: unknown; newPassword?: unknown };
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) return response.status(400).json({ error: 'Enter a name up to 120 characters.' });
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return response.status(400).json({ error: 'Enter a valid email address.' });
  const changingPassword = currentPassword !== undefined || newPassword !== undefined;
  if (changingPassword && (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 8)) {
    return response.status(400).json({ error: 'Enter your current password and a new password with at least 8 characters.' });
  }
  const actor = response.locals.accessUser as { id: number; name: string; email: string };
  try {
    let newHash: string | null = null;
    if (changingPassword) {
      const existing = await db.one<{ password_hash: string | null }>('SELECT password_hash FROM users WHERE id = $1', actor.id);
      if (!existing.password_hash || !(await bcrypt.compare(currentPassword as string, existing.password_hash))) return response.status(401).json({ error: 'Current password is incorrect.' });
      newHash = await bcrypt.hash(newPassword as string, 12);
    }
    await db.none(
      `UPDATE users SET name = $2, email = lower($3),
         password_hash = COALESCE($4, password_hash) WHERE id = $1`,
      [actor.id, name.trim(), email.trim(), newHash]
    );
    const user = await loadAccessUser(actor.id);
    if (!user) return response.status(401).json({ error: 'Account no longer exists.' });
    void db.none(
      `INSERT INTO audit_log(entity, entity_id, action, performed_by_user_id, old_value, new_value)
       VALUES('user_profile', $1, 'PROFILE_UPDATE', $1, jsonb_build_object('name',$2,'email',$3), jsonb_build_object('name',$4,'email',$5))`,
      [actor.id, actor.name, actor.email, user.name, user.email]
    ).catch((error) => console.error('Unable to record profile update:', error));
    response.json({ user });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') return response.status(409).json({ error: 'Another account already uses this email.' });
    console.error('Unable to update profile:', error);
    response.status(503).json({ error: 'Unable to update account settings.' });
  }
});

usersRouter.post('/login', async (request, response) => {
  const { email, password } = request.body as { email?: unknown; password?: unknown };
  if (typeof email !== 'string' || typeof password !== 'string') {
    response.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  try {
    const user = await db.oneOrNone<{ id: number; email: string; password_hash: string | null }>(
      'SELECT id, email, password_hash FROM users WHERE email = $1',
      email.trim().toLowerCase()
    );
    const valid = user?.password_hash ? await bcrypt.compare(password, user.password_hash) : false;
    if (!user || !valid) {
      response.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const accessUser = await loadAccessUser(user.id);
    if (!accessUser) throw new Error('User access record could not be loaded.');
    recordAuthenticationActivity(user.id, 'LOGIN');

    const token = jwt.sign({ email: user.email }, jwtSecret, { subject: String(user.id), expiresIn: '7d' });
    response.cookie(authCookie, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
    response.json({ user: accessUser });
  } catch (error) {
    console.error('Login database request failed:', error);
    response.status(503).json({ error: 'Login is temporarily unavailable. Check the API database connection.' });
  }
});

usersRouter.post('/signup', async (request, response) => {
  const { name, email, password } = request.body as { name?: unknown; email?: unknown; password?: unknown };
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) {
    response.status(400).json({ error: 'Enter your name (up to 120 characters).' });
    return;
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    response.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8) {
    response.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await db.one<{ id: number; name: string; email: string }>(
      `INSERT INTO users(name, email, password_hash)
       VALUES($1, $2, $3)
       RETURNING id, name, email`,
      [name.trim(), normalizedEmail, passwordHash]
    );
    const accessUser = await loadAccessUser(user.id);
    if (!accessUser) throw new Error('User access record could not be loaded.');
    recordAuthenticationActivity(user.id, 'SIGNUP');
    const token = jwt.sign({ email: user.email }, jwtSecret, { subject: String(user.id), expiresIn: '7d' });
    response.cookie(authCookie, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
    response.status(201).json({ user: accessUser });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
      response.status(409).json({ error: 'An account with this email already exists. Sign in instead.' });
      return;
    }
    console.error('Account creation failed:', error);
    response.status(503).json({ error: 'Sign-up is temporarily unavailable. Check the API database connection.' });
  }
});

usersRouter.use('/admin', requireAdmin, adminRouter);

usersRouter.post('/logout', (_request, response) => {
  response.clearCookie(authCookie, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  response.status(204).send();
});
