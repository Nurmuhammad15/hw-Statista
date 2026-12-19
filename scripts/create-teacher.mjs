// Foydalanish: npm run teacher:add -- <login> <parol> "Ism Familiya"
import { ensureSchema, pool } from '../api/_lib/db.js';
import { hashSecret } from '../api/_lib/auth-core.js';

const [login, password, name] = process.argv.slice(2);
if (!login || !password) { console.error('Foydalanish: npm run teacher:add -- <login> <parol> "Ism"'); process.exit(1); }
await ensureSchema();
await pool.query(
  `INSERT INTO teachers(login, name, password_hash) VALUES ($1,$2,$3)
   ON CONFLICT (lower(login)) DO UPDATE SET password_hash=EXCLUDED.password_hash, name=EXCLUDED.name, fail_count=0, locked_until=NULL`,
  [login, name || login, hashSecret(password)]);
console.log(`✅ Teacher ready: ${login}`);
await pool.end();
