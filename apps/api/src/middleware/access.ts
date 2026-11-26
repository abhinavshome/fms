import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../db.js';

const authCookie = 'fms_auth';
const jwtSecret = process.env.JWT_SECRET ?? 'development-only-secret';

export type AccessUser = {
  id: number;
  name: string;
  email: string;
  roleId: number | null;
  roleName: string | null;
  isAdmin: boolean;
  permissions: string[];
};

function readToken(cookieHeader: string | undefined) {
  return cookieHeader?.split(';').map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${authCookie}=`))?.slice(authCookie.length + 1);
}

export async function loadAccessUser(userId: string | number): Promise<AccessUser | null> {
  const user = await db.oneOrNone<{
    id: number;
    name: string;
    email: string;
    role_id: number | null;
    role_name: string | null;
    is_admin: boolean | null;
    permissions: string[] | null;
  }>(
    `SELECT u.id, u.name, u.email, u.role_id, r.name AS role_name,
            r.is_admin, COALESCE(r.permissions, '{}') AS permissions
     FROM users u LEFT JOIN roles r ON r.id = u.role_id
     WHERE u.id = $1`,
    userId
  );
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    roleId: user.role_id,
    roleName: user.role_name,
    isAdmin: user.is_admin ?? false,
    permissions: user.permissions ?? []
  };
}

export function authenticate(request: Request, response: Response, next: NextFunction) {
  const token = readToken(request.headers.cookie);
  if (!token) {
    response.status(401).json({ error: 'Not authenticated.' });
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret);
    if (typeof payload === 'string' || !payload.sub) throw new Error('Invalid token');
    loadAccessUser(payload.sub)
      .then((user) => {
        if (!user) {
          response.status(401).json({ error: 'Not authenticated.' });
          return;
        }
        response.locals.accessUser = user;
        next();
      })
      .catch(next);
  } catch {
    response.status(401).json({ error: 'Not authenticated.' });
  }
}

export function requireAdmin(request: Request, response: Response, next: NextFunction) {
  authenticate(request, response, (error?: unknown) => {
    if (error) return next(error);
    const user = response.locals.accessUser as AccessUser | undefined;
    if (!user?.isAdmin) {
      response.status(403).json({ error: 'Administrator access is required.' });
      return;
    }
    next();
  });
}

export function requireModule(moduleId: string) {
  return (request: Request, response: Response, next: NextFunction) => {
    authenticate(request, response, (error?: unknown) => {
      if (error) return next(error);
      const user = response.locals.accessUser as AccessUser | undefined;
      if (!user) return;
      if (user.isAdmin || user.permissions.includes(moduleId)) {
        next();
        return;
      }
      response.status(403).json({ error: `Your assigned role does not allow access to ${moduleId}.` });
    });
  };
}
