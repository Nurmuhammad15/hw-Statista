import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Empty, ErrorBox, Field, Icon, Modal, PageLoader } from '../../components/ui';
import TeacherModal from './TeacherModal';
import { TeachersTable, confirmDeleteTeacher } from './Dashboard';
import { useAsync } from '../../hooks/useAsync';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';

export default function AdminSchoolDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get('admin', 'school', { id }), [id]);
  const all = useAsync(() => api.get('admin', 'overview'), []);
  const [teacher, setTeacher] = useState(undefined); // undefined = closed, null = create, object = edit
  const [rename, setRename] = useState(null);

  if (loading && !data) return <div className="page"><PageLoader /></div>;
  if (error && !data) return <div className="page"><ErrorBox error={error} onRetry={reload} /></div>;
  const { school, teachers } = data;
  const schools = all.data?.schools || [];

  const refresh = () => { reload(); all.reload(); };
  const removeTeacher = async (t) => {
    if (!confirmDeleteTeacher(t)) return;
    try { await api.post('admin', 'teacher-delete', { id: t.id }); toast.success('Deleted'); refresh(); } catch (err) { toast.error(err.message); }
  };
  const removeSchool = async () => {
    if (!window.confirm(`Delete the school "${school.name}"?`)) return;
    try { await api.post('admin', 'school-delete', { id: school.id }); toast.success('School deleted'); nav('/admin'); } catch (err) { toast.error(err.message); }
  };
  const saveName = async (e) => {
    e.preventDefault();
    try { await api.post('admin', 'school-update', { id: school.id, name: rename }); setRename(null); toast.success('Saved'); refresh(); } catch (err) { toast.error(err.message); }
  };

  return (
    <div className="page">
      <Link to="/admin" className="link"><Icon name="arrowLeft" size={15} />Back to admin panel</Link>
      <div className="page-head">
        <div><h1>{school.name}</h1><p>{school.teachers} teachers · {school.students} students</p></div>
        <div className="row wrap">
          <Button icon="edit" onClick={() => setRename(school.name)}>Rename</Button>
          <Button variant="primary" icon="plus" onClick={() => setTeacher(null)}>Add teacher</Button>
        </div>
      </div>

      <Card title="Teachers" icon="user">
        {!teachers.length ? <Empty title="No teachers in this school yet">Add the first teacher and give them their username and password.</Empty>
          : <TeachersTable teachers={teachers} onEdit={setTeacher} onDelete={removeTeacher} />}
      </Card>

      <Card className="flat"><div className="row between wrap"><span className="muted small">A school can only be deleted when it has no teachers.</span>
        <Button variant="soft-danger" size="sm" icon="trash" onClick={removeSchool}>Delete school</Button></div></Card>

      {teacher !== undefined && (
        <TeacherModal teacher={teacher} schools={schools} defaultSchoolId={school.id} onClose={() => setTeacher(undefined)}
          onSaved={(close = true) => { if (close) setTeacher(undefined); refresh(); }} />
      )}
      {rename !== null && (
        <Modal title="Rename school" icon="edit" onClose={() => setRename(null)}>
          <form onSubmit={saveName} className="col gap-lg">
            <Field label="School name">{(i) => <input id={i} className="input" value={rename} onChange={(e) => setRename(e.target.value)} maxLength={80} required minLength={2} />}</Field>
            <Button type="submit" variant="primary" block>Save</Button>
          </form>
        </Modal>
      )}
    </div>
  );
}
