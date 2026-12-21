import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Empty, ErrorBox, Field, Icon, Modal, PageLoader } from '../../components/ui';
import TeacherModal from './TeacherModal';
import { useAsync } from '../../hooks/useAsync';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';

export function TeachersTable({ teachers, showSchool, onEdit, onDelete }) {
  return (
    <div className="table-wrap"><table className="table">
      <thead><tr><th>Teacher</th><th>Username</th>{showSchool && <th>School</th>}<th>Groups</th><th>Students</th><th /></tr></thead>
      <tbody>{teachers.map((t) => (
        <tr key={t.id}>
          <td><b>{t.name}</b></td><td><span className="mono">{t.login}</span></td>
          {showSchool && <td>{t.schoolName ? t.schoolName : <Badge color="orange">Not assigned</Badge>}</td>}
          <td>{t.groups}</td><td><b>{t.students}</b></td>
          <td><div className="row gap-sm" style={{ justifyContent: 'flex-end' }}>
            <Button size="sm" variant="ghost" icon="edit" title="Edit / change password" aria-label="Edit teacher" onClick={() => onEdit(t)} />
            <Button size="sm" variant="ghost" icon="trash" title="Delete" aria-label="Delete teacher" onClick={() => onDelete(t)} />
          </div></td>
        </tr>))}</tbody>
    </table></div>
  );
}

export const confirmDeleteTeacher = (t) =>
  window.confirm(`Delete ${t.name}? All their groups, students, lessons and homework will be deleted too. This cannot be undone.`);

export default function AdminDashboard() {
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get('admin', 'overview'), []);
  const [addSchool, setAddSchool] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [teacher, setTeacher] = useState(null);

  if (loading && !data) return <div className="page"><PageLoader /></div>;
  if (error && !data) return <div className="page"><ErrorBox error={error} onRetry={reload} /></div>;
  const { totals, schools, teachers } = data;

  const create = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await api.post('admin', 'school-create', { name });
      setAddSchool(false); setName('');
      nav(`/admin/schools/${r.school.id}`);
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };
  const remove = async (t) => {
    if (!confirmDeleteTeacher(t)) return;
    try { await api.post('admin', 'teacher-delete', { id: t.id }); toast.success('Deleted'); reload(); } catch (err) { toast.error(err.message); }
  };

  return (
    <div className="page">
      <div className="page-head"><div><h1>Admin panel</h1><p>Schools, teachers and students</p></div></div>

      <div className="grid stats">
        {[['grad', 'blue', totals.schools, 'Schools'], ['user', 'purple', totals.teachers, 'Teachers'], ['users', 'green', totals.students, 'Students'], ['clipboard', 'orange', totals.groups, 'Groups']].map(([icon, color, val, label]) => (
          <Card key={label}><div className="stat"><span className={`ico ${color}`}><Icon name={icon} size={26} /></span><div><b>{val}</b><span className="muted small">{label}</span></div></div></Card>
        ))}
      </div>

      <Card title="Schools" icon="grad" action={<Button variant="primary" size="sm" icon="plus" onClick={() => setAddSchool(true)}>Add school</Button>}>
        {!schools.length ? <Empty title="No schools yet">Add your first school, then add its teachers.</Empty> : (
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
            {schools.map((s) => (
              <Card key={s.id} className="clickable-card" style={{ cursor: 'pointer' }} onClick={() => nav(`/admin/schools/${s.id}`)}>
                <span className="thumb ico blue"><Icon name="grad" size={20} /></span>
                <h3 style={{ marginTop: 14 }}>{s.name}</h3>
                <p className="muted small">{s.teachers} teachers · {s.students} students</p>
              </Card>
            ))}
          </div>
        )}
      </Card>

      <Card title="All teachers" icon="user">
        {!teachers.length ? <Empty title="No teachers yet">Open a school and add its teachers.</Empty>
          : <TeachersTable teachers={teachers} showSchool onEdit={setTeacher} onDelete={remove} />}
      </Card>

      {addSchool && (
        <Modal title="Add school" icon="grad" onClose={() => setAddSchool(false)}>
          <form onSubmit={create} className="col gap-lg">
            <Field label="School name">{(id) => <input id={id} className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tashkent College No. 1" maxLength={80} required minLength={2} autoFocus />}</Field>
            <Button type="submit" variant="primary" size="lg" block loading={busy}>Add school</Button>
          </form>
        </Modal>
      )}
      {teacher && <TeacherModal teacher={teacher} schools={schools} onClose={() => setTeacher(null)} onSaved={() => { setTeacher(null); reload(); }} />}
    </div>
  );
}
