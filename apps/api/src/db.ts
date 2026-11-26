import pgPromise from 'pg-promise';

const pgp = pgPromise();

export const db = pgp(process.env.DATABASE_URL ?? 'postgresrr://postgresss:postgres@localhost:5432/fms_db');

export async function closeDatabase() {
  await pgp.end();
}
