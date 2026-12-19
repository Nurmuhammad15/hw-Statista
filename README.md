# Statista IELTS - React and existing databases

The app uses Vite/React and the existing Statista Supabase project for groups, student login, homework, submissions, and test scores. Online lesson metadata is stored in Supabase. Live video rooms use the Study project's PostgreSQL API.

## Project structure

```text
src/main.jsx                 Login and Dashboard, Live Lessons, Homework,
                             Progress, Leaderboard, My Groups, Settings
src/lib/db.js                Supabase queries and login
src/style.css                Responsive light theme
api/                         Existing WebRTC room and signaling functions
public/classroom.html        Live classroom, WebRTC, whiteboard, PDF, chat
public/legacy/               Original working homework tracker and media
supabase/migrations/         Online lessons and database login functions
```

## One time setup

1. Extract the ZIP and open a terminal in the project folder.
2. Install Node.js 20 or newer, then run:

   ```bash
   npm install
   ```

3. In Supabase Dashboard > SQL Editor, run the SQL files in this order:
   - If the `assignments` table does not exist yet, run `public/legacy/supabase-assignments.sql`.
   - Run `supabase/migrations/001_platform.sql`.

4. In the migration, edit the final teacher account INSERT with your own login, display name, and strong password, then run it in SQL Editor. The password is stored as a hash.

5. Copy `.env.example` to `.env.local` and set the PostgreSQL connection string and a long random secret. The existing Statista Supabase URL and publishable key are already in the client; optional overrides are supported in the example file.

   ```env
   DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
   SESSION_SECRET=replace-with-a-long-random-secret
   SUPABASE_URL=https://ycsnautlqikzldoyzqgc.supabase.co
   SUPABASE_ANON_KEY=your-supabase-publishable-key
   VITE_SUPABASE_URL=https://ycsnautlqikzldoyzqgc.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-publishable-key
   ```

   Do not place a Supabase service-role secret in browser code.

## Run the app

To run the React pages and read existing Supabase data:

```bash
npm run dev
```

To also run room creation and WebRTC API functions locally, configure `.env.local` and run:

```bash
npx vercel dev
```

Open the localhost address printed by the terminal. Vite's `npm run dev` does not run the Vercel `/api` functions.

## Sign-in and data

- Students sign in with a full name in their selected group and the password already used in the tracker. The existing first-login default is `student123`.
- Teachers sign in with the account inserted into `teacher_accounts`.
- The teacher must select a group when scheduling a lesson. Student lesson lists are returned through a database function that checks the student's password and group roster.
- Homework, progress, points, and leaderboard pages read the existing Supabase tables. The original full tracker remains available at `/legacy/tracker.html`.

## Deployment

Set `DATABASE_URL`, `SESSION_SECRET`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` in Vercel project environment variables. Use the same Supabase project values for both key pairs. Run the Supabase migration before deploying. Build command: `npm run build`.
