// The ONLY Vercel serverless function of this project.
// Vercel's free (Hobby) plan allows at most 12 functions per deployment, so every endpoint is a plain module in
// lib/handlers/ and this file dispatches to it. vercel.json rewrites  /api/<name>  ->  /api/index?route=<name>.
// To add an endpoint: create lib/handlers/<name>.js and register it below. Do not add more files to api/.
import admin from '../lib/handlers/admin.js';
import auth from '../lib/handlers/auth.js';
import chat from '../lib/handlers/chat.js';
import files from '../lib/handlers/files.js';
import groups from '../lib/handlers/groups.js';
import health from '../lib/handlers/health.js';
import homework from '../lib/handlers/homework.js';
import ice from '../lib/handlers/ice.js';
import legacy from '../lib/handlers/legacy.js';
import lessons from '../lib/handlers/lessons.js';
import progress from '../lib/handlers/progress.js';
import room from '../lib/handlers/room.js';
import signal from '../lib/handlers/signal.js';
import { applyCors } from '../lib/cors.js';

const routes = { admin, auth, chat, files, groups, health, homework, ice, legacy, lessons, progress, room, signal };

export default function handler(req, res) {
  applyCors(req, res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  const name = String(req.query?.route || '');
  if (!Object.hasOwn(routes, name)) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).json({ ok: false, msg: 'Unknown endpoint' });
  }
  return routes[name](req, res);
}
