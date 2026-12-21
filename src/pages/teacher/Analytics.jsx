import { Card, Icon, PageLoader } from '../../components/ui';
import LineChart from '../../components/ui/LineChart';
import { LeaderboardView } from '../student/Leaderboard';
import { useAsync } from '../../hooks/useAsync';
import { api } from '../../lib/api';

export default function TeacherAnalytics() {
  const { data } = useAsync(() => api.get('progress', 'teacher-overview'), []);
  return (
    <div className="page">
      <div className="page-head"><div><h1>Analytics</h1><p>Attendance, homework and student leaderboard</p></div></div>
      {!data ? <PageLoader /> : (
        <>
          <div className="grid stats">
            {[['users', 'blue', data.stats.students, 'Students'], ['clipboard', 'purple', data.stats.homework, 'Assignments'], ['check', 'green', `${data.stats.attendancePct}%`, 'Attendance (30 days)'], ['video', 'orange', data.stats.lessons, 'Lessons']].map(([i, c, v, l]) => (
              <Card key={l}><div className="stat"><span className={`ico ${c}`}><Icon name={i} size={26} /></span><div><b>{v}</b><span className="muted small">{l}</span></div></div></Card>))}
          </div>
          <Card title="Homework submission rate" icon="chart"><LineChart points={data.weekly.map((w) => ({ label: w.label, value: w.pct }))} min={0} max={100} unit="%" labelEvery={1} /></Card>
        </>
      )}
      <h2>Leaderboard</h2>
      <LeaderboardView teacher />
    </div>
  );
}
