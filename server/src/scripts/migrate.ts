import { migrate } from '../db/migrate.js';
import { pool } from '../db/pool.js';

const applied = await migrate(pool);
console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date.');
await pool.end();
