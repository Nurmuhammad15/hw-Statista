import { useState } from 'react';
import { Button, Card, Empty, ErrorBox, PageLoader, Segmented } from '../../components/ui';
import LessonRow from '../../components/lessons/LessonRow';
import CreateLessonModal from '../../components/lessons/CreateLessonModal';
import { useAsync } from '../../hooks/useAsync';
import { useGroups } from '../../hooks/useGroups';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';

export default function TeacherLessons() {
  const toast = useToast();
  const [scope, setScope] = useState('upcoming');
  const [create, setCreate] = useState(false);
  const groups = useGroups();
  const { data, error, loading, reload } = useAsync(() => api.get('lessons', 'list', { scope }), [scope], { interval: 20000 });

  const act = async (action, lesson, msg) => {
    try { await api.post('lessons', action, { lesson_id: lesson.id }); toast.success(msg); reload(); } catch (e) { toast.error(e.message); }
  };

  return (
    <div className="page">
      <div className="page-head"><div><h1>Jonli darslar</h1><p>Har bir dars aniq bitta guruh uchun yaratiladi</p></div>
        <div className="row wrap"><Segmented value={scope} onChange={setScope} options={[{ value: 'upcoming', label: 'Faol va rejalashtirilgan' }, { value: 'past', label: 'Tugagan' }]} />
          <Button variant="primary" icon="plus" onClick={() => setCreate(true)}>Dars yaratish</Button></div></div>
      <Card>
        {loading && !data ? <PageLoader /> : error && !data ? <ErrorBox error={error} onRetry={reload} /> : !data.lessons.length ? <Empty title="Darslar yo'q" /> : (
          <div className="list">{data.lessons.map((l) => (
            <LessonRow key={l.id} lesson={l} role="teacher"
              onCancel={(x) => window.confirm('Dars bekor qilinsinmi?') && act('cancel', x, 'Dars bekor qilindi')}
              onEnd={(x) => window.confirm('Darsni hamma uchun tugatasizmi?') && act('end', x, 'Dars tugatildi')} />))}</div>
        )}
      </Card>
      {create && groups.data && <CreateLessonModal groups={groups.data.groups} onClose={() => setCreate(false)} onCreated={reload} />}
    </div>
  );
}
