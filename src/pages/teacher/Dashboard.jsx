import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Empty, Icon, Skeleton } from '../../components/ui';
import LineChart from '../../components/ui/LineChart';
import LessonRow from '../../components/lessons/LessonRow';
import CreateLessonModal from '../../components/lessons/CreateLessonModal';
import { useAuth } from '../../context/AuthContext';
import { useAsync } from '../../hooks/useAsync';
import { useGroups } from '../../hooks/useGroups';
import { api } from '../../lib/api';
import { dueInfo, plural } from '../../lib/format';
import { hwTypeIcon } from '../student/Homework';

export default function TeacherDashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [create, setCreate] = useState(false);
  const groups = useGroups();
  const lessons = useAsync(() => api.get('lessons', 'list'), [], { interval: 15000 });
  const hw = useAsync(() => api.get('homework', 'list'), []);
  const ov = useAsync(() => api.get('progress', 'teacher-overview'), []);
  const s = ov.data?.stats;
  const live = lessons.data?.lessons.filter((l) => l.status === 'live') || [];
  const upcoming = lessons.data?.lessons.filter((l) => l.status !== 'live') || [];
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>{greet}, {user.name.replace(/^(Mr|Ms|Mrs)\.?\s*/i, '')}! <span aria-hidden>👋</span></h1><p>Manage groups, lessons and homework in one place</p></div>
        <Button variant="primary" size="lg" onClick={() => setCreate(true)}><Icon name="video" size={20} />Create live lesson <Icon name="arrowRight" size={18} /></Button>
      </div>

      <div className="grid stats teacher-stats">
        {[
          ['users', 'blue', s?.groups, 'My groups'], ['play', 'purple', s?.lessons, 'Lessons held'],
          ['check', 'green', s ? `${s.attendancePct}%` : undefined, 'Average attendance (30 days)'], ['star', 'orange', s?.totalPoints, 'Total student points'],
        ].map(([icon, color, val, label]) => (
          <Card key={label}><div className="stat"><span className={`ico ${color}`}><Icon name={icon} size={26} /></span><div><b>{val ?? '—'}</b><span className="muted small">{label}</span></div></div></Card>
        ))}
      </div>

      <div className="grid dash">
        <Card title="My groups" icon="users" action={<Link to="/teacher/groups" className="link">View all <Icon name="arrowRight" size={15} /></Link>}>
          {groups.loading && !groups.data ? <Skeleton h={150} /> : !groups.data?.groups.length ? (
            <Empty title="No groups"><Button variant="primary" size="sm" onClick={() => nav('/teacher/groups')}>Create your first group</Button></Empty>
          ) : (
            <div className="list">{groups.data.groups.slice(0, 5).map((g) => (
              <div key={g.id} className="list-item clickable" onClick={() => nav(`/teacher/groups/${g.id}`)}>
                <span className="thumb ico blue"><b>{g.name.slice(0, 2).toUpperCase()}</b></span>
                <div className="grow"><b>{g.label}</b><div className="muted small">{plural(g.studentCount, 'student', 'students')}</div></div>
                {g.liveLessonId ? <Badge color="live">LIVE</Badge> : <Badge color="green">Active</Badge>}
              </div>))}</div>
          )}
        </Card>

        <Card title="Active live lessons" icon="video" action={live.length ? <Badge color="green">Live now</Badge> : null}>
          {lessons.loading && !lessons.data ? <Skeleton h={100} /> : live.length ? <div className="list">{live.map((l) => <LessonRow key={l.id} lesson={l} role="teacher" />)}</div> : <Empty title="No live lessons right now" />}
        </Card>

        <Card title="Scheduled lessons" icon="calendar" action={<Link to="/teacher/lessons" className="link">View all <Icon name="arrowRight" size={15} /></Link>}>
          {!upcoming.length ? <Empty title="No scheduled lessons" /> : <div className="list">{upcoming.slice(0, 4).map((l) => <LessonRow key={l.id} lesson={l} role="teacher" />)}</div>}
        </Card>
      </div>

      <div className="grid dash-s">
        <Card title="Manage homework" icon="clipboard" action={<Link to="/teacher/homework" className="link">View all <Icon name="arrowRight" size={15} /></Link>}>
          {hw.loading && !hw.data ? <Skeleton h={120} /> : !hw.data?.homework.length ? <Empty title="No assignments created yet" /> : (
            <div className="table-wrap"><table className="table"><thead><tr><th>Assignment</th><th>Group</th><th>Due</th><th>Submitted</th></tr></thead>
              <tbody>{hw.data.homework.slice(0, 4).map((h) => (
                <tr key={h.id} className="clickable" onClick={() => nav(`/teacher/homework/${h.id}`)}>
                  <td><div className="row"><span className="thumb ico purple" style={{ width: 34, height: 34 }}><Icon name={hwTypeIcon(h.type)} size={17} /></span><b>{h.title}</b></div></td>
                  <td><Badge>{h.groupLabel}</Badge></td><td>{dueInfo(h.dueAt).label}</td>
                  <td><Badge color={h.submitted >= h.total && h.total ? 'green' : 'orange'}>{h.submitted} / {h.total}</Badge></td></tr>))}</tbody></table></div>
          )}
        </Card>
        <Card title="Performance" icon="chart">
          <p className="muted small" style={{ marginTop: -8, marginBottom: 6 }}>Homework submission rate (by week)</p>
          {ov.data ? <LineChart height={200} points={ov.data.weekly.map((w) => ({ label: w.label, value: w.pct }))} min={0} max={100} unit="%" labelEvery={1} /> : <Skeleton h={200} />}
        </Card>
      </div>

      {create && groups.data && <CreateLessonModal groups={groups.data.groups} onClose={() => setCreate(false)} onCreated={() => lessons.reload()} />}
    </div>
  );
}
