# Statista — IELTS homework tracker + live classroom

React 18 · Vite · Vercel Serverless (`/api`) · PostgreSQL (Neon) · WebRTC · pdf.js

## Roles and sign-in

| Role | Page | How the account is created |
|---|---|---|
| **Administrator** | `/admin/login` (not linked on the public site) | Password in server environment variables; passkeys enrolled in the admin panel |
| **Teacher** | `/teacher/login` | The admin adds the teacher to a school in the Admin panel |
| **Student** | `/login` | The teacher adds the student to a group (username + password) |

**Admin panel:** totals (schools, teachers, students, groups); **Add school**; click a school to see its teachers, add teachers, change a teacher's username / password / school, or delete them; every teacher shows how many students they have.

## Setup

1. **Database (Neon):** create a free project at https://neon.tech and copy the connection string (with `?sslmode=require`).
2. **Administrator credentials:** on your own computer run `npm install` and `npm run admin:setup`. It prints `ADMIN_LOGIN`, `ADMIN_PASSWORD_HASH`, a one-time `ADMIN_PASSKEY_SETUP_TOKEN`, and your password (shown once).
3. **Vercel → Project → Settings → Environment Variables** (Production): set `DATABASE_URL`, `SESSION_SECRET` (32+ random characters), and the three admin values from step 2. Optional: `ADMIN_ALLOWED_IPS`.
4. Push to `main` and let Vercel deploy (or press **Redeploy**). Tables are created / upgraded automatically on the first request. No separate server is needed: the `api/` folder runs as Vercel serverless functions.
5. On the first visit to `/admin/login`, enter the username, password and setup secret, then follow the browser prompt to register your first passkey. After registration, remove `ADMIN_PASSKEY_SETUP_TOKEN` from Vercel and redeploy. Keep a second passkey registered on another device as a backup.
6. On a new browser and once every 7 days, sign in with username + password and approve the passkey prompt. The same browser can use username + password alone until its 7-day trust expires. Passkeys require HTTPS; localhost is supported for local development.

### Reusing an existing Supabase database without touching its current tables

If the database already has tables from an older app, set `DB_SCHEMA=statista` in Vercel. Keep the same Supabase project and database, but use its **Session pooler** connection string (port `5432`) in `DATABASE_URL`. Redeploy; this app will create its tables in the new `statista` schema, leaving the existing `public` tables unchanged. Create the teacher account in the Admin panel first.

To copy the older app's groups, students, attendance and submissions into this app, sign in to the admin panel, open **Security → Import old data**, enter the school, teacher name, username and password, and press **Create teacher and import**. (Alternatively, put the same database URL and `DB_SCHEMA=statista` in your local `.env`, set `LEGACY_TEACHER_LOGIN` to an existing teacher's login, and run `npm run db:import-legacy`.) The import is repeatable: it adds missing groups/students and copies history into read-only archive tables. It never updates or deletes source rows in `public`. Old daily attendance and submissions are shown as imported history and do not count as new lesson attendance or grades.

## Security

- **Admin password is never stored in plaintext**: only its hash and username are kept in server environment variables. A phishing-resistant passkey is required for each new browser and weekly renewal. After verification, the browser receives a random, rotating, HttpOnly/Secure/SameSite cookie valid for 7 days; the server stores only its hash. Every sign-in still requires the password, and the trust is limited to that browser. Public passkey keys are stored in the application database, while private keys stay with the device or passkey provider. The one-time setup secret is only for initial enrollment; WebAuthn challenges expire after five minutes and cannot be reused. 5 failed sign-ins per IP (20 overall) lock admin sign-in for 15 minutes. Optional IP allow-list. Admin sessions last 4 hours and end automatically when the username or password hash changes.
- Teachers and students: passwords hashed with scrypt, account lockout, per-IP limit of failed sign-ins; changing a password signs the user out everywhere.
- HTTPS only (HSTS), strict Content-Security-Policy, clickjacking / MIME-sniffing protection, role checks on every API action, all input validated on the server.
- Uploads must match their declared type (magic bytes), are size- and rate-limited and served sandboxed; tokens are never put in URLs.
- No secrets in the repository (`.env` is git-ignored); generic error messages, no debug output.

To change the admin password, run `npm run admin:setup` again, update `ADMIN_LOGIN` and `ADMIN_PASSWORD_HASH` in Vercel, and redeploy. Existing passkeys remain registered; the newly printed setup secret is not needed unless passkey enrollment has not yet been completed.

## Run locally

```bash
npm install
cp .env.example .env     # fill in DATABASE_URL, SESSION_SECRET and the ADMIN_* values from `npm run admin:setup`
npm run db:migrate       # optional: the API also creates tables automatically
npm run dev              # API :3001 + Vite :5173
```

Checks: `npm run lint` · `npm test` · `npm run test:api` (needs the API running).

## Structure

```
api/index.js     the ONLY Vercel function (Hobby plan allows at most 12): dispatches /api/<name> to lib/handlers/<name>.js
lib/            all server code: handlers/ (auth, admin, groups, lessons, room, signal, ice, homework, progress, files) and shared helpers — kept OUTSIDE api/ so it is never counted as a function
db/schema.sql   single idempotent schema (also upgrades existing databases)
src/            React app (pages/public · student · teacher, features/room, components, styles)
server/         optional local/VPS server (not used on Vercel)
scripts/        migrate, create-teacher, smoke-test
```

## Points

Homework submitted +10 (late +5) · teacher grade +0…100 · attending a live lesson +10 · test result +percent. Everything is stored in `point_events`; the leaderboard is calculated from it.
