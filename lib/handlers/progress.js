/**
 * /api/progress — ball, reyting, progress, natijalar, bildirishnomalar
 *  O'quvchi: me | results | results-add | notifications | notifications-read | settings
 *  Hamma:    leaderboard
 *  Ustoz:    teacher-overview
 */
import { query, tx } from '../db.js';
import { defineApi, fail, clean, int, id } from '../http.js';
import { award } from '../points.js';
import { SKILLS, resultBand, roundHalf } from '../../shared/band.js';

const TZ = process.env.APP_TZ || 'Asia/Tashkent';
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });
const dayKey = (d) => dayFmt.format(new Date(d));
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

const rankList = (rows, key = 'points') => {
  let last = null; let rank = 0;
  return rows.map((r, i) => {
    if (r[key] !== last) { rank = i + 1; last = r[key]; }
    return { ...r, rank };
  });
};

/** Ketma-ket faol kunlar soni (bugun yoki kecha tugaydigan seriya). */
function streakFrom(days) {
  const set = new Set(days);
  let d = new Date();
  if (!set.has(dayKey(d))) d = new Date(d.getTime() - 86400e3);
  let n = 0;
  while (set.has(dayKey(d))) { n++; d = new Date(d.getTime() - 86400e3); }
  return n;
}

/** Ko'nikma bo'yicha band: oxirgi 3 natija o'rtachasi; oldingi 3 ta bilan farqi — "delta". */
function skillSummary(events) {
  return SKILLS.map((skill) => {
    const list = events.filter((e) => e.skill === skill).sort((a, b) => a.at - b.at).map((e) => e.band);
    const cur = mean(list.slice(-3));
    const prev = list.length > 3 ? mean(list.slice(-6, -3)) : null;
    return {
      skill,
      band: cur === null ? null : roundHalf(cur),
      delta: cur !== null && prev !== null ? Math.round((cur - prev) * 10) / 10 : 0,
      count: list.length,
    };
  });
}

function bandSeries(events, days = 14) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = dayKey(Date.now() - i * 86400e3);
    const upto = events.filter((e) => e.day <= day);
    const bands = SKILLS.map((s) => mean(upto.filter((e) => e.skill === s).sort((a, b) => a.at - b.at).slice(-3).map((e) => e.band))).filter((x) => x !== null);
    out.push({ date: day, band: bands.length ? roundHalf(mean(bands)) : null });
  }
  return out;
}

async function bandEvents(studentId) {
  const { rows } = await query(
    `SELECT skill, band, created_at AS at FROM test_results WHERE student_id=$1
     UNION ALL
     SELECT h.type, s.band, s.graded_at FROM submissions s JOIN homework h ON h.id=s.homework_id
      WHERE s.student_id=$1 AND s.band IS NOT NULL AND h.type IN ('listening','reading','writing','speaking')`, [studentId]);
  return rows.map((r) => ({ skill: r.skill, band: Number(r.band), at: new Date(r.at).getTime(), day: dayKey(r.at) }));
}

export default defineApi({
  me: {
    method: 'GET',
    auth: 'student',
    async run({ user }) {
      const sid = user.id;
      const [{ rows: [tot] }, { rows: dayRows }, events, board, hw, att] = await Promise.all([
        query(`SELECT COALESCE(sum(points),0)::int AS total,
                      COALESCE(sum(points) FILTER (WHERE created_at > now() - interval '7 days'),0)::int AS week
                 FROM point_events WHERE student_id=$1`, [sid]),
        query(`SELECT DISTINCT to_char(created_at AT TIME ZONE $2,'YYYY-MM-DD') AS d FROM point_events WHERE student_id=$1 ORDER BY d DESC LIMIT 400`, [sid, TZ]),
        bandEvents(sid),
        query(
          `SELECT s.id, s.group_id, COALESCE(sum(p.points),0)::int AS points,
                  COALESCE(sum(p.points) FILTER (WHERE p.created_at <= now() - interval '7 days'),0)::int AS points_before
             FROM students s JOIN groups g ON g.id=s.group_id LEFT JOIN point_events p ON p.student_id=s.id
            WHERE g.teacher_id=$1 GROUP BY s.id`, [user.teacherId]),
        query(
          `SELECT count(*)::int AS total,
                  count(*) FILTER (WHERE s.status IN ('submitted','graded'))::int AS done,
                  count(*) FILTER (WHERE s.status='in_progress')::int AS in_progress
             FROM homework h LEFT JOIN submissions s ON s.homework_id=h.id AND s.student_id=$2 WHERE h.group_id=$1`, [user.groupId, sid]),
        query(
          `SELECT count(*) FILTER (WHERE a.student_id IS NOT NULL)::int AS attended, count(*)::int AS held
             FROM lessons l LEFT JOIN attendance a ON a.lesson_id=l.id AND a.student_id=$2
            WHERE l.group_id=$1 AND l.started_at > now() - interval '30 days'`, [user.groupId, sid]),
      ]);

      const rankOf = (rows) => {
        const ranked = rankList(rows.sort((a, b) => b.points - a.points));
        return { rank: ranked.find((r) => r.id === sid)?.rank ?? null, size: ranked.length };
      };
      const school = rankOf(board.rows.map((r) => ({ id: r.id, points: r.points })));
      const group = rankOf(board.rows.filter((r) => r.group_id === user.groupId).map((r) => ({ id: r.id, points: r.points })));
      const before = rankList(board.rows.map((r) => ({ id: r.id, points: r.points_before })).sort((a, b) => b.points - a.points));
      const rankBefore = before.find((r) => r.id === sid)?.rank ?? school.rank;

      const skills = skillSummary(events);
      const have = skills.filter((s) => s.band !== null);
      const overall = have.length ? roundHalf(mean(have.map((s) => s.band))) : null;
      const streak = streakFrom(dayRows.map((r) => r.d));

      const achievements = [
        { id: 'first-lesson', title: 'First lesson', earned: att.rows[0].attended > 0 },
        { id: 'attendance', title: 'Regular attendee', earned: att.rows[0].held >= 3 && att.rows[0].attended === att.rows[0].held },
        { id: 'streak', title: `${Math.max(streak, 7)}-day streak`, earned: streak >= 7 },
        { id: 'top10', title: 'Top 10 in group', earned: group.rank !== null && group.rank <= 10 && group.size >= 3 },
        { id: 'homework', title: 'All homework completed', earned: hw.rows[0].total >= 3 && hw.rows[0].done === hw.rows[0].total },
      ];

      return {
        points: tot.total, weekPoints: tot.week,
        rank: group.rank, rankSize: group.size, schoolRank: school.rank, schoolSize: school.size,
        rankDelta: rankBefore && school.rank ? rankBefore - school.rank : 0,
        streak, skills, overall, targetBand: user.targetBand,
        series: bandSeries(events),
        homework: hw.rows[0], attendance: att.rows[0], achievements,
      };
    },
  },

  leaderboard: {
    method: 'GET',
    auth: 'user',
    async run({ user, query: q }) {
      const teacherId = user.role === 'teacher' ? user.id : user.teacherId;
      const groupId = q.scope === 'group' ? (user.role === 'student' ? user.groupId : id(q.group_id)) : null;
      if (q.scope === 'group' && user.role === 'teacher' && q.group_id && !groupId) fail(400, 'Invalid group');
      const since = q.period === 'week' ? "now() - interval '7 days'" : q.period === 'month' ? "now() - interval '30 days'" : "'epoch'::timestamptz";
      const params = [teacherId];
      let where = 'g.teacher_id=$1';
      if (groupId) { params.push(groupId); where += ' AND g.id=$2'; }

      const { rows } = await query(
        `SELECT s.id, s.name, g.id AS group_id, g.name AS group_name, g.section AS group_section,
                COALESCE(sum(p.points) FILTER (WHERE p.created_at >= ${since}),0)::int AS points,
                COALESCE(sum(p.points) FILTER (WHERE p.created_at > now() - interval '7 days'),0)::int AS week
           FROM students s JOIN groups g ON g.id=s.group_id LEFT JOIN point_events p ON p.student_id=s.id
          WHERE ${where} GROUP BY s.id, g.id ORDER BY points DESC, lower(s.name) LIMIT 500`, params);

      const label = (r) => (r.group_section ? `${r.group_name} ${r.group_section}` : r.group_name);
      const students = rankList(rows.map((r) => ({
        id: r.id, name: r.name, groupId: r.group_id, groupLabel: label(r), points: r.points, week: r.week,
        me: user.role === 'student' && r.id === user.id,
      })));

      const byGroup = new Map();
      for (const r of rows) {
        const e = byGroup.get(r.group_id) || { id: r.group_id, label: label(r), points: 0, students: 0 };
        e.points += r.points; e.students += 1; byGroup.set(r.group_id, e);
      }
      const groups = rankList([...byGroup.values()].sort((a, b) => b.points - a.points)).map((g) => ({
        ...g, me: user.role === 'student' && g.id === user.groupId,
      }));
      return { students: students.slice(0, 100), me: students.find((s) => s.me) || null, groups };
    },
  },

  results: {
    method: 'GET',
    auth: 'student',
    async run({ user }) {
      const { rows } = await query(
        `SELECT id, skill, label, correct, max, pct, band, created_at FROM test_results WHERE student_id=$1 ORDER BY created_at DESC LIMIT 100`, [user.id]);
      return { results: rows.map((r) => ({ ...r, band: Number(r.band) })) };
    },
  },

  'results-add': {
    method: 'POST',
    auth: 'student',
    async run({ user, body }) {
      const skill = String(body.skill || '');
      if (!SKILLS.includes(skill)) fail(400, 'Select a skill');
      const label = clean(body.label, 80);
      if (!label) fail(400, 'Enter a test name (e.g. Cambridge 17 — Test 2)');
      const max = int(body.max, 40);
      const correct = int(body.correct);
      if (!Number.isInteger(max) || max < 1 || max > 200) fail(400, 'Invalid maximum score');
      if (!Number.isInteger(correct) || correct < 0 || correct > max) fail(400, `Correct answers must be between 0 and ${max}`);
      const { rows: [{ n }] } = await query(
        `SELECT count(*)::int AS n FROM test_results WHERE student_id=$1 AND created_at > now() - interval '1 day'`, [user.id]);
      if (n >= 30) fail(429, 'Too many test results today. Please try again tomorrow.');
      const pct = Math.round((correct / max) * 100);
      const band = resultBand(skill, correct, max);
      const r = await tx(async (db) => {
        const { rows: [row] } = await db.query(
          `INSERT INTO test_results(student_id, skill, label, correct, max, pct, band) VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (student_id, skill, label) DO UPDATE SET correct=EXCLUDED.correct, max=EXCLUDED.max,
             pct=EXCLUDED.pct, band=EXCLUDED.band, created_at=now() RETURNING *`,
          [user.id, skill, label, correct, max, pct, band]);
        await award(db, user.id, pct, `Test: ${label}`, `test:${skill}:${label.toLowerCase()}`);
        return row;
      });
      return { result: { ...r, band: Number(r.band) } };
    },
  },

  notifications: {
    method: 'GET',
    auth: 'student',
    async run({ user }) {
      const { rows } = await query(
        `SELECT id, kind, title, body, read_at, created_at FROM notifications WHERE student_id=$1 ORDER BY created_at DESC LIMIT 60`, [user.id]);
      return { notifications: rows.map((n) => ({ id: Number(n.id), kind: n.kind, title: n.title, body: n.body, read: !!n.read_at, createdAt: n.created_at })),
        unread: rows.filter((n) => !n.read_at).length };
    },
  },

  'notifications-read': {
    method: 'POST',
    auth: 'student',
    async run({ user }) {
      await query('UPDATE notifications SET read_at=now() WHERE student_id=$1 AND read_at IS NULL', [user.id]);
      return {};
    },
  },

  settings: {
    method: 'POST',
    auth: 'student',
    async run({ user, body }) {
      const band = Number(body.target_band);
      if (!(band >= 4 && band <= 9) || (band * 2) % 1 !== 0) fail(400, 'Target band must be between 4 and 9');
      await query('UPDATE students SET target_band=$2 WHERE id=$1', [user.id, band]);
      return { targetBand: band };
    },
  },

  'teacher-overview': {
    method: 'GET',
    auth: 'teacher',
    async run({ user }) {
      const [counts, att, weekly, points] = await Promise.all([
        query(`SELECT (SELECT count(*) FROM groups WHERE teacher_id=$1)::int AS groups,
                      (SELECT count(*) FROM students s JOIN groups g ON g.id=s.group_id WHERE g.teacher_id=$1)::int AS students,
                      (SELECT count(*) FROM lessons WHERE teacher_id=$1 AND started_at IS NOT NULL)::int AS lessons,
                      (SELECT count(*) FROM homework WHERE teacher_id=$1)::int AS homework`, [user.id]),
        query(`SELECT COALESCE(sum(att),0)::int AS a, COALESCE(sum(exp),0)::int AS e FROM (
                 SELECT (SELECT count(*) FROM attendance a WHERE a.lesson_id=l.id) AS att,
                        (SELECT count(*) FROM students s WHERE s.group_id=l.group_id) AS exp
                   FROM lessons l WHERE l.teacher_id=$1 AND l.started_at > now() - interval '30 days') x`, [user.id]),
        query(`SELECT w.wk, COALESCE(sum(c.done),0)::int AS done, COALESCE(sum(c.expected),0)::int AS expected
                 FROM generate_series(0,3) w(wk) LEFT JOIN (
                   SELECT floor(extract(epoch FROM (now()-h.created_at))/604800)::int AS wk,
                          (SELECT count(*) FROM submissions s WHERE s.homework_id=h.id AND s.status IN ('submitted','graded')) AS done,
                          (SELECT count(*) FROM students st WHERE st.group_id=h.group_id) AS expected
                     FROM homework h WHERE h.teacher_id=$1 AND h.created_at > now() - interval '28 days') c ON c.wk=w.wk
                GROUP BY w.wk ORDER BY w.wk DESC`, [user.id]),
        query(`SELECT COALESCE(sum(p.points),0)::int AS total FROM point_events p JOIN students s ON s.id=p.student_id
                 JOIN groups g ON g.id=s.group_id WHERE g.teacher_id=$1`, [user.id]),
      ]);
      const pctOf = (a, b) => (b ? Math.round((a / b) * 100) : 0);
      return {
        stats: { ...counts.rows[0], attendancePct: pctOf(att.rows[0].a, att.rows[0].e), totalPoints: points.rows[0].total },
        weekly: weekly.rows.map((w, i) => ({ label: `Week ${i + 1}`, pct: pctOf(w.done, w.expected) })),
      };
    },
  },
});
