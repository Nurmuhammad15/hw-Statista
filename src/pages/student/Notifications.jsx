import { useEffect } from 'react';
import { Card, Empty, ErrorBox, Icon, PageLoader } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { api } from '../../lib/api';
import { fmtDateTime } from '../../lib/format';

const ICON = { lesson: ['video', 'blue'], homework: ['clipboard', 'purple'], grade: ['star', 'orange'], info: ['bell', 'blue'] };

export default function Notifications() {
  const { data, error, loading, reload } = useAsync(() => api.get('progress', 'notifications'), []);
  // Ro'yxat ochilgach hammasi o'qilgan deb belgilanadi (belgi esa shu safar ko'rinib turadi).
  useEffect(() => { if (data?.unread) api.post('progress', 'notifications-read').catch(() => {}); }, [data?.unread]);

  return (
    <div className="page">
      <div className="page-head"><div><h1>Notifications</h1><p>New lessons, homework and grades</p></div></div>
      <Card>
        {loading && !data ? <PageLoader /> : error && !data ? <ErrorBox error={error} onRetry={reload} /> : !data.notifications.length ? <Empty title="No notifications yet" /> : (
          <div className="list">{data.notifications.map((n) => {
            const [icon, color] = ICON[n.kind] || ICON.info;
            return (
              <div key={n.id} className="list-item" style={!n.read ? { background: 'var(--accent-50)', borderRadius: 12, padding: '12px 10px' } : undefined}>
                <span className={`thumb ico ${color}`}><Icon name={icon} size={20} /></span>
                <div className="grow"><b>{n.title}</b><div className="muted small">{n.body?.replace(/(\d\d)\/(\d\d)\/(\d{4}), (\d\d:\d\d)(:\d\d)?/, (_, d, m, y, t) => fmtDateTime(`${y}-${m}-${d}T${t}:00+05:00`))}</div></div>
                <span className="muted xs">{fmtDateTime(n.createdAt)}</span>
              </div>);
          })}</div>
        )}
      </Card>
    </div>
  );
}
