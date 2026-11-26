import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db, closeDatabase } from './db.js';

const name = process.env.SAMPLE_USER_NAME ?? 'Sample User';
const email = (process.env.SAMPLE_USER_EMAIL ?? 'admin@factory.local').trim().toLowerCase();
const password = process.env.SAMPLE_USER_PASSWORD;

async function seed() {
  const adminRole = await db.one<{ id: number }>("SELECT id FROM roles WHERE is_admin = true");
  const existing = await db.oneOrNone<{ id: number }>('SELECT id FROM users WHERE email = $1', email);

  let user: { id: number; email: string };
  if (existing && (!password || password.length < 12)) {
    user = await db.one(
      'UPDATE users SET name = $2, role_id = $3 WHERE id = $1 RETURNING id, email',
      [existing.id, name, adminRole.id]
    );
  } else {
    if (!password || password.length < 12) throw new Error('Set SAMPLE_USER_PASSWORD (at least 12 characters) to create a new administrator account.');
    const passwordHash = await bcrypt.hash(password, 12);
    user = await db.one(
      `INSERT INTO users(name, email, password_hash, role_id)
       VALUES($1, $2, $3, $4)
       ON CONFLICT(email) DO UPDATE
         SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, role_id = EXCLUDED.role_id
       RETURNING id, email`,
      [name, email, passwordHash, adminRole.id]
    );
  }

  console.log(`Administrator account ready: ${user.email} (id ${user.id}); ${existing && (!password || password.length < 12) ? 'existing password preserved' : 'password updated'}.`);
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(closeDatabase);
