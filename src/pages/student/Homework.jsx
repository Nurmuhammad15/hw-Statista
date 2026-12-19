import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Card, Empty, ErrorBox, Icon, PageLoader, Segmented } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { api } from '../../lib/api';
import { dueInfo, HW_TYPE_LABEL } from '../../lib/format';

export const hwTypeIcon = (t) => ({ listening: 'headphones', reading: 'book', writing: 'edit', speaking: 'mic' }[t] || 'file');

export function HwStatusBadge({ status }) {
  if (status === 'graded') return <Badge color="purple"><Icon name="star" size={13} />Baholangan</Badge>;
  if (status === 'submitted') return <Badge color="green"><Icon name="check" size={13} />Topshirilgan</Badge>;
  if (status === 'in_progress') return <Badge color="orange"><Icon name="clock" size={13} />Jarayonda</Badge>;
  return <Badge color="gray">Boshlanmagan</Badge>;
}

const FILTERS = [
  { value: 'all', label: 'Hammasi' },
  { value: 'todo', label: 'Bajarilmagan' },
  { value: 'done', label: 'Topshirilgan' },
];

export default function StudentHomework() {
  const nav = useNavigate();
  const [filter, setFilter] = useState('all');
  const { data, error, loading, reload } = useAsync(() => api.get('homework', 'list'), []);
  const list = (data?.homework || []).filter((h) => (filter === 'all' ? true : filter === 'todo' ? ['not_started', 'in_progress'].includes(h.status) : ['submitted', 'graded'].includes(h.status)));

  return (
    <div className="page">
      <div className="page-head"><div><h1>Uy vazifalari</h1><p>Ustozingiz bergan topshiriqlar</p></div><Segmented value={filter} onChange={setFilter} options={FILTERS} /></div>
      <Card>
        {loading && !data ? <PageLoader /> : error && !data ? <ErrorBox error={error} onRetry={reload} /> : !list.length ? <Empty title="Topshiriq topilmadi" /> : (
          <div className="list">
            {list.map((h) => {
              const due = dueInfo(h.dueAt);
              return (
                <div key={h.id} className="list-item clickable" onClick={() => nav(`/app/homework/${h.id}`)}>
                  <span className="thumb ico purple"><Icon name={hwTypeIcon(h.type)} size={21} /></span>
                  <div className="grow">
                    <b className="truncate" style={{ display: 'block' }}>{h.title}</b>
                    <span className="muted small">{HW_TYPE_LABEL[h.type]} · muddat: <span style={due.late && h.status !== 'submitted' && h.status !== 'graded' ? { color: 'var(--danger)', fontWeight: 600 } : undefined}>{due.label}</span></span>
                  </div>
                  {h.score !== null && h.score !== undefined && <Badge color="purple">{h.score} ball</Badge>}
                  <HwStatusBadge status={h.status} />
                  <Icon name="chevronRight" size={18} className="muted" />
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
