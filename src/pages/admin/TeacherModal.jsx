import { useState } from 'react';
import { Button, Field, Modal } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { genPassword } from '../../lib/password';

/** Create (teacher = null) or edit a teacher. Shows the sign-in details after creating. */
export default function TeacherModal({ teacher, schools, defaultSchoolId, onClose, onSaved }) {
  const toast = useToast();
  const editing = !!teacher;
  const [f, setF] = useState({
    name: teacher?.name || '', login: teacher?.login || '', password: '',
    school_id: String(teacher?.schoolId || defaultSchoolId || schools[0]?.id || ''),
  });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (editing) {
        await api.post('admin', 'teacher-update', { id: teacher.id, ...f });
        toast.success('Saved');
        onSaved();
      } else {
        await api.post('admin', 'teacher-create', f);
        setDone({ ...f });
        onSaved(false);
      }
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast.success('Copied'); } catch { toast.error('Could not copy'); } };

  if (done) {
    const details = `Username: ${done.login}\nPassword: ${done.password}\n${window.location.origin}/teacher/login`;
    return (
      <Modal title="Teacher added" icon="check" onClose={onClose}>
        <div className="col gap-lg">
          <p className="muted">Share these sign-in details with <b>{done.name}</b>. The password can&apos;t be viewed later.</p>
          <div className="callout col" style={{ gap: 6 }}>
            <div><span className="muted small">Username: </span><b className="mono">{done.login}</b></div>
            <div><span className="muted small">Password: </span><b className="mono">{done.password}</b></div>
            <div><span className="muted small">Sign in at: </span><b className="mono">{window.location.origin}/teacher/login</b></div>
          </div>
          <Button icon="copy" onClick={() => copy(details)}>Copy details</Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={editing ? `${teacher.name} — edit` : 'Add a teacher'} icon={editing ? 'edit' : 'user'} onClose={onClose}>
      <form className="col gap-lg" onSubmit={submit}>
        <Field label="Full name">{(i) => <input id={i} className="input" value={f.name} onChange={set('name')} maxLength={60} required minLength={2} />}</Field>
        <Field label="Username" hint="3–30 characters: letters, numbers, dot, dash, underscore">{(i) => <input id={i} className="input" value={f.login} onChange={set('login')} autoCapitalize="none" autoComplete="off" maxLength={30} required minLength={3} />}</Field>
        <Field label="School">{(i) => (
          <select id={i} className="select" value={f.school_id} onChange={set('school_id')} required>
            {!f.school_id && <option value="">Select a school…</option>}
            {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>)}</Field>
        <Field label={editing ? 'New password' : 'Password'} hint={editing ? 'Leave empty to keep the current password' : 'At least 8 characters. It can’t be viewed later, so share it with the teacher'}>{(i) => (
          <div className="row gap-sm">
            <input id={i} className="input" style={{ flex: 1 }} value={f.password} onChange={set('password')} autoComplete="off" maxLength={100} minLength={8} required={!editing} />
            <Button type="button" icon="refresh" onClick={() => setF({ ...f, password: genPassword() })}>Generate</Button>
          </div>)}</Field>
        <Button type="submit" variant="primary" size="lg" block loading={busy}>{editing ? 'Save' : 'Add teacher'}</Button>
      </form>
    </Modal>
  );
}
