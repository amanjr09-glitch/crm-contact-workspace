import pg from 'pg';
import { migrate } from '../db/migrate.js';

/** Runs once before the test suite: create the test database if needed, then migrate it. */
export default async function globalSetup() {
  const testUrl = process.env.DATABASE_URL!;
  const adminUrl = new URL(testUrl);
  const dbName = adminUrl.pathname.slice(1);
  adminUrl.pathname = '/postgres';

  const admin = new pg.Client({ connectionString: adminUrl.href });
  await admin.connect();
  const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
  if (existing.rowCount === 0) await admin.query(`CREATE DATABASE "${dbName}"`);
  await admin.end();

  const pool = new pg.Pool({ connectionString: testUrl });
  await migrate(pool);
  await pool.end();
}
