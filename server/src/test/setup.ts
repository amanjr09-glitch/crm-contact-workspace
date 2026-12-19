import { afterAll, beforeEach } from 'vitest';
import { pool } from '../db/pool.js';
import { resetDb } from './helpers.js';

// Every test starts from an empty database.
beforeEach(resetDb);
afterAll(() => pool.end());
