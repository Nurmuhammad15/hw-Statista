import { Card, Empty, ErrorBox, Icon, PageLoader } from '../../components/ui';
import LessonRow from '../../components/lessons/LessonRow';
import { useAuth } from '../../context/AuthContext';
import { useAsync } from '../../hooks/useAsync';
import { api } from '../../lib/api';
import { groupLabel } from '../../lib/format';

export default function StudentLessons() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useAsync(() => api.get('lessons', 'mine'), [], { interval: 15000 });
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Jonli darslar</h1><p>Faqat <b>{groupLabel({ name: user.groupName, section: user.groupSection })}</b> guruhining darslari ko'rsatiladi</p></div>
      </div>
      <Card title="Darslar" icon="video">
        {loading && !data ? <PageLoader /> : error && !data ? <ErrorBox error={error} onRetry={reload} /> : !data.lessons.length ? (
          <Empty title="Rejalashtirilgan dars yo'q"><Icon name="calendar" size={28} /><br />Ustoz yangi dars yaratganda bildirishnoma olasiz.</Empty>
        ) : <div className="list">{data.lessons.map((l) => <LessonRow key={l.id} lesson={l} role="student" />)}</div>}
      </Card>
    </div>
  );
}
