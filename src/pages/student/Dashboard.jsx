import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Empty, Icon, ProgressBar, Ring, Skeleton } from '../../components/ui';
import LessonRow from '../../components/lessons/LessonRow';
import { useAuth } from '../../context/AuthContext';
import { useAsync } from '../../hooks/useAsync';
import { api } from '../../lib/api';
import { bandText, dueInfo, groupLabel, HW_TYPE_LABEL, SKILL_LABEL } from '../../lib/format';
import { HwStatusBadge, hwTypeIcon } from './Homework';

export default function StudentDashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  // Dars ro'yxati serverda o'quvchining GURUHI bo'yicha filtrlanadi — boshqa guruh darslari kelmaydi.
  const lessons = useAsync(() => api.get('lessons', 'mine'), [], { interval: 15000 });
  const me = useAsync(() => api.get('progress', 'me'), []);
  const hw = useAsync(() => api.get('homework', 'list'), []);
  const board = useAsync(() => api.get('progress', 'leaderboard', { scope: 'group', period: 'all' }), []);

  const live = lessons.data?.lessons.filter((l) => l.status === 'live') || [];
  const upcoming = lessons.data?.lessons.filter((l) => l.status !== 'live') || [];
  const m = me.data;
  const pctToTarget = m?.overall ? Math.min(100, Math.round((m.overall / m.targetBand) * 100)) : 0;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Xush kelibsiz, {user.name.split(' ')[0]}! <span aria-hidden>👋</span></h1>
          <p>{groupLabel({ name: user.groupName, section: user.groupSection })} guruhi · O'rganishda davom eting!</p>
        </div>
        <div className="grid stats" style={{ gridTemplateColumns: 'repeat(3, minmax(130px, 1fr))', gap: 12 }}>
          <div className="card stat" style={{ padding: 14 }}><span className="ico orange"><Icon name="star" size={24} /></span><div><b>{m?.points ?? '—'}</b><span className="muted xs">Ballaringiz {m?.weekPoints ? <span style={{ color: 'var(--success)' }}>↑{m.weekPoints}</span> : null}</span></div></div>
          <div className="card stat" style={{ padding: 14 }}><span className="ico blue"><Icon name="trophy" size={24} /></span><div><b>{m?.rank ? `#${m.rank}` : '—'}</b><span className="muted xs">Guruhdagi o'rin</span></div></div>
          <div className="card stat" style={{ padding: 14 }}><span className="ico red"><Icon name="flame" size={24} /></span><div><b>{m ? `${m.streak} kun` : '—'}</b><span className="muted xs">Ketma-ket</span></div></div>
        </div>
      </div>

      <div className="grid dash-s">
        <div className="col gap-lg">
          <Card title="Faol jonli darslar" icon="video" action={live.length ? <Badge color="green">Hozir efirda</Badge> : null}>
            {lessons.loading && !lessons.data ? <Skeleton h={90} /> : live.length ? (
              <div className="list">{live.map((l) => <LessonRow key={l.id} lesson={l} role="student" />)}</div>
            ) : (
              <Empty title="Hozir jonli dars yo'q">Ustoz darsni boshlaganda bu yerda ko'rinadi.</Empty>
            )}
            {upcoming.length > 0 && (
              <>
                <div className="label mt" style={{ marginBottom: 4 }}><Icon name="calendar" size={16} />Rejalashtirilgan</div>
                <div className="list">{upcoming.slice(0, 3).map((l) => <LessonRow key={l.id} lesson={l} role="student" />)}</div>
              </>
            )}
          </Card>

          <Card title="So'nggi uy vazifalari" icon="clipboard" action={<Link to="/app/homework" className="link">Hammasi <Icon name="arrowRight" size={15} /></Link>}>
            {hw.loading && !hw.data ? <Skeleton h={120} /> : !hw.data?.homework.length ? <Empty title="Hali uy vazifasi yo'q" /> : (
              <div className="list">
                {hw.data.homework.slice(0, 4).map((h) => (
                  <div key={h.id} className="list-item clickable" onClick={() => nav(`/app/homework/${h.id}`)}>
                    <span className="thumb ico purple"><Icon name={hwTypeIcon(h.type)} size={20} /></span>
                    <div className="grow"><b className="truncate" style={{ display: 'block' }}>{h.title}</b><span className="muted small">{HW_TYPE_LABEL[h.type]} · {dueInfo(h.dueAt).label}</span></div>
                    <HwStatusBadge status={h.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="col gap-lg">
          <Card title="Sizning progressingiz" icon="chart">
            {!m ? <Skeleton h={160} /> : (
              <div className="row gap-lg wrap">
                <Ring value={pctToTarget} label={bandText(m.overall)} sub={`maqsad ${bandText(m.targetBand)}`} />
                <div className="col grow" style={{ minWidth: 150 }}>
                  {m.skills.map((s) => (
                    <div key={s.skill} className="col" style={{ gap: 4 }}>
                      <div className="row between small"><span>{SKILL_LABEL[s.skill]}</span><b>{bandText(s.band)}</b></div>
                      <ProgressBar value={s.band ? (s.band / 9) * 100 : 0} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card title="Guruh reytingi" icon="trophy" action={<Link to="/app/leaderboard" className="link">Hammasi <Icon name="arrowRight" size={15} /></Link>}>
            {!board.data ? <Skeleton h={140} /> : (
              <div className="list">
                {board.data.students.slice(0, 4).map((s) => (
                  <div key={s.id} className="list-item" style={s.me ? { background: 'var(--accent-50)', borderRadius: 12, padding: '10px 8px' } : undefined}>
                    <span className={`rank r${s.rank}`}>{s.rank}</span>
                    <b className="grow truncate">{s.name}{s.me && ' (siz)'}</b><span className="muted">{s.points} ball</span>
                  </div>
                ))}
                {board.data.me && board.data.me.rank > 4 && (
                  <div className="list-item" style={{ background: 'var(--accent-50)', borderRadius: 12, padding: '10px 8px' }}>
                    <span className="rank">{board.data.me.rank}</span><b className="grow">{board.data.me.name} (siz)</b><span className="muted">{board.data.me.points} ball</span>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>
      <Button className="hide-desktop" variant="primary" onClick={() => nav('/app/lessons')}>Barcha darslar</Button>
    </div>
  );
}
