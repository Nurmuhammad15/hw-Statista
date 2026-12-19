import { ensureSchema, pool } from '../api/_lib/db.js';
await ensureSchema();
console.log('✅ Schema tayyor');
await pool.end();
