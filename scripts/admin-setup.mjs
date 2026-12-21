// Generates the administrator's server-side credentials. Run it on YOUR computer:
//   npm run admin:setup                       (login "admin", random password)
//   npm run admin:setup -- myname             (custom login)
//   npm run admin:setup -- myname "My own long password"
// Copy the three printed values into Vercel -> Settings -> Environment Variables. The password itself is shown once.
import { randomInt } from 'node:crypto';
import { hashSecret, randomToken } from '../lib/auth-core.js';

const login = (process.argv[2] || 'admin').trim();
const given = process.argv[3];
if (login.length < 3) { console.error('The login must be at least 3 characters.'); process.exit(1); }
if (given && given.length < 12) { console.error('The password must be at least 12 characters.'); process.exit(1); }

const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const password = given || Array.from({ length: 20 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const setupToken = randomToken(32);

console.log('\n=== 1) Put these 3 values into Vercel -> Settings -> Environment Variables (Production) ===\n');
console.log(`ADMIN_LOGIN=${login}`);
console.log(`ADMIN_PASSWORD_HASH=${hashSecret(password)}`);
console.log(`ADMIN_PASSKEY_SETUP_TOKEN=${setupToken}`);
console.log('\n(optional) ADMIN_NAME=Your Name');
console.log('(optional) ADMIN_ALLOWED_IPS=1.2.3.4,5.6.7.8   <- only these IP addresses may open the admin panel');
console.log('\n=== 2) Your admin password. Save it in a password manager. It is NOT stored anywhere and cannot be recovered ===\n');
console.log(`Login:    ${login}`);
console.log(`Password: ${password}`);
console.log('\n=== 3) Save this one-time setup secret; it is used only to register the first passkey ===\n');
console.log(setupToken);
console.log('\nRedeploy, open /admin/login, enter the login, password and setup secret, then follow the browser prompt to save a passkey.');
console.log('After the first passkey is registered, remove ADMIN_PASSKEY_SETUP_TOKEN from Vercel and redeploy. Keep a second passkey on another device as a backup.\n');
