import { Card, Icon, PageLoader } from '../../components/ui';
import LineChart from '../../components/ui/LineChart';
import { LeaderboardView } from '../student/Leaderboard';
import { useAsync } from '../../hooks/useAsync';
import { api } from '../../lib/api';

export default function TeacherAnalytics() {
  const { data } = useAsync(() => api.get('progress', 'teacher-overview'), []);
  return (
    <div className="page">
      <div className="page-head"><div><h1>Analitika</h1><p>Davomat, uy vazifalari va o'quvchilar reytingi</p></div></div>
      {!data ? <PageLoader /> : (
        <>
          <div className="grid stats">
            {[['users', 'blue', data.stats.students, "O'quvchilar"], ['clipboard', 'purple', data.stats.homework, 'Topshiriqlar'], ['check', 'green', `${data.stats.attendancePct}%`, 'Davomat (30 kun)'], ['video', 'orange', data.stats.lessons, 'Darslar']].map(([i, c, v, l]) => (
              <Card key={l}><div className="stat"><span className={`ico ${c}`}><Icon name={i} size={26} /></span><div><b>{v}</b><span className="muted small">{l}</span></div></div></Card>))}
          </div>
          <Card title="Uy vazifalarini topshirish darajasi" icon="chart"><LineChart points={data.weekly.map((w) => ({ label: w.label, value: w.pct }))} min={0} max={100} unit="%" labelEvery={1} /></Card>
        </>
      )}
      <h2>Reyting</h2>
      <LeaderboardView teacher />
    </div>
  );
}
