import { ensureSchema, pool } from '../lib/db.js';
await ensureSchema();
console.log('✅ Schema tayyor');
await pool.end();
