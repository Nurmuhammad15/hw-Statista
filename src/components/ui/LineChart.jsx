import { useId } from 'react';
import { useSize } from '../../hooks/useSize';

/** Smooth chiziqli grafik (SVG). points: [{ label, value|null }]. target — gorizontal punktir chiziq. */
function smooth(pts) {
  if (pts.length < 2) return pts.length ? `M${pts[0].x},${pts[0].y}` : '';
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i]; const p1 = pts[i]; const p2 = pts[i + 1]; const p3 = pts[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) / 6; const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6; const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2.x},${p2.y}`;
  }
  return d;
}

export default function LineChart({ points, min = 0, max = 100, target, ticks = 4, height = 220, unit = '', targetLabel, labelEvery }) {
  const [ref, { width }] = useSize();
  const gid = useId().replace(/:/g, '');
  const pad = { l: 38, r: 14, t: 16, b: 28 };
  const w = Math.max(width, 200); const h = height;
  const iw = w - pad.l - pad.r; const ih = h - pad.t - pad.b;
  const n = points.length;
  const x = (i) => pad.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v) => pad.t + ih - ((v - min) / (max - min || 1)) * ih;

  const segs = []; let cur = [];
  points.forEach((p, i) => {
    if (p.value === null || p.value === undefined) { if (cur.length) segs.push(cur); cur = []; } else cur.push({ x: x(i), y: y(p.value), v: p.value, i });
  });
  if (cur.length) segs.push(cur);
  const last = segs.length ? segs[segs.length - 1].at(-1) : null;
  const every = labelEvery || Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 62))));

  return (
    <div ref={ref} style={{ width: '100%', height }}>
      {width > 0 && (
        <svg width={w} height={h} role="img" aria-label="Grafik">
          <defs>
            <linearGradient id={`a${gid}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity=".28" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {Array.from({ length: ticks + 1 }, (_, i) => {
            const v = min + ((max - min) * i) / ticks;
            return (
              <g key={i}>
                <line x1={pad.l} x2={w - pad.r} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeDasharray="3 4" />
                <text x={pad.l - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{Number.isInteger(v) ? v : v.toFixed(1)}{unit}</text>
              </g>
            );
          })}
          {target !== undefined && target !== null && (
            <g>
              <line x1={pad.l} x2={w - pad.r} y1={y(target)} y2={y(target)} stroke="var(--accent)" strokeDasharray="6 5" opacity=".7" />
              {targetLabel && <text x={w - pad.r} y={y(target) - 6} textAnchor="end" fontSize="11" fill="var(--accent-600)" fontWeight="600">{targetLabel}</text>}
            </g>
          )}
          {segs.map((s, k) => (
            <g key={k}>
              {s.length > 1 && <path d={`${smooth(s)} L${s.at(-1).x},${pad.t + ih} L${s[0].x},${pad.t + ih} Z`} fill={`url(#a${gid})`} />}
              <path d={smooth(s)} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
              {s.map((p) => <circle key={p.i} cx={p.x} cy={p.y} r="4" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2.5" />)}
            </g>
          ))}
          {last && (
            <g>
              <rect x={last.x - 20} y={last.y - 34} width="40" height="22" rx="11" fill="var(--accent)" />
              <text x={last.x} y={last.y - 19} textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">{Number.isInteger(last.v) ? last.v : last.v.toFixed(1)}{unit}</text>
            </g>
          )}
          {points.map((p, i) => (i % every === 0 || i === n - 1) && (
            <text key={i} x={x(i)} y={h - 8} textAnchor="middle" fontSize="11" fill="var(--muted)">{p.label}</text>
          ))}
          {!segs.length && <text x={w / 2} y={h / 2} textAnchor="middle" fill="var(--muted)" fontSize="13">Hali ma'lumot yo'q</text>}
        </svg>
      )}
    </div>
  );
}
