import { useState } from 'react';
import { Card, Empty, Icon, PageLoader, Segmented } from '../../components/ui';
import { Avatar } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { api } from '../../lib/api';

/** Reyting — o'quvchi va ustoz uchun umumiy (ustoz uchun scope=school). */
export function LeaderboardView({ teacher = false }) {
  const [type, setType] = useState('students');
  const [period, setPeriod] = useState('month');
  const [scope, setScope] = useState(teacher ? 'school' : 'group');
  const { data, loading } = useAsync(() => api.get('progress', 'leaderboard', { scope, period }), [scope, period]);
  if (loading && !data) return <PageLoader />;
  const top = data.students.slice(0, 3);
  const order = [top[1], top[0], top[2]]; // podium: 2-1-3

  return (
    <>
      <div className="row wrap between">
        <Segmented value={type} onChange={setType} options={[{ value: 'students', label: "O'quvchilar" }, { value: 'groups', label: 'Guruhlar' }]} />
        <div className="row wrap">
          {!teacher && <Segmented value={scope} onChange={setScope} options={[{ value: 'group', label: 'Guruhim' }, { value: 'school', label: 'Hammasi' }]} />}
          <Segmented value={period} onChange={setPeriod} options={[{ value: 'week', label: 'Hafta' }, { value: 'month', label: 'Oy' }, { value: 'all', label: 'Barchasi' }]} />
        </div>
      </div>

      {type === 'students' ? (
        <div className="grid dash-s">
          <div className="col gap-lg">
            {top.length >= 1 && (
              <div className="podium">
                {order.map((s, i) => s && (
                  <div key={s.id} className={`pod p${s.rank}`} style={{ order: i }}>
                    <Avatar name={s.name} size="lg" />
                    <b className="truncate">{s.name}</b><span className="muted small">{s.points} ball</span>
                    <div className="step"><span>{s.rank}</span></div>
                  </div>
                ))}
              </div>
            )}
            <Card>
              {!data.students.length ? <Empty title="Hali ishtirokchilar yo'q" /> : (
                <div className="table-wrap"><table className="table"><thead><tr><th>#</th><th>O'quvchi</th><th>Guruh</th><th>Ball</th><th>7 kun</th></tr></thead>
                  <tbody>{data.students.map((s) => (
                    <tr key={s.id} className={s.me ? 'me' : ''}><td><span className={`rank r${s.rank}`}>{s.rank}</span></td>
                      <td><div className="row"><Avatar name={s.name} size="sm" /><b>{s.name}{s.me && ' (siz)'}</b></div></td>
                      <td><span className="badge">{s.groupLabel}</span></td><td><b>{s.points}</b></td>
                      <td style={{ color: s.week ? 'var(--success)' : 'var(--muted)', fontWeight: 600 }}>{s.week ? `▲ +${s.week}` : '–'}</td></tr>))}</tbody></table></div>
              )}
            </Card>
          </div>
          <div className="col gap-lg">
            {!teacher && data.me && (
              <div className="card rank-card"><div className="row"><Icon name="star" size={26} /><b>Sizning o'rningiz</b></div>
                <div className="big">#{data.me.rank}</div><div>{data.me.points} ball</div></div>
            )}
            <GroupsCard groups={data.groups} />
          </div>
        </div>
      ) : <Card title="Guruhlar reytingi" icon="trophy"><GroupsList groups={data.groups} /></Card>}
    </>
  );
}

function GroupsList({ groups }) {
  const max = Math.max(1, ...groups.map((g) => g.points));
  return groups.length ? (
    <div className="list">{groups.map((g) => (
      <div key={g.id} className="list-item" style={g.me ? { background: 'var(--accent-50)', borderRadius: 12, padding: '10px 8px' } : undefined}>
        <span className={`rank r${g.rank}`}>{g.rank}</span>
        <div className="grow"><b>{g.label}{g.me && ' (sizniki)'}</b><div className="pbar" style={{ marginTop: 6 }}><i style={{ width: `${(g.points / max) * 100}%` }} /></div></div>
        <div style={{ textAlign: 'right' }}><b>{g.points}</b><div className="muted xs">{g.students} o'quvchi</div></div>
      </div>))}</div>
  ) : <Empty title="Guruhlar yo'q" />;
}
const GroupsCard = ({ groups }) => <Card title="Top guruhlar" icon="users"><GroupsList groups={groups.slice(0, 5)} /></Card>;

export default function Leaderboard() {
  return (
    <div className="page">
      <div className="page-head"><div><h1>Reyting</h1><p>Bellashing, o'rgan va yuqoriga chiq!</p></div></div>
      <LeaderboardView />
    </div>
  );
}
