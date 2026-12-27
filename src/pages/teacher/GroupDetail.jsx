import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, Card, Empty, ErrorBox, Field, Icon, Modal, PageLoader, Avatar } from '../../components/ui';
import CreateLessonModal from '../../components/lessons/CreateLessonModal';
import { useAsync } from '../../hooks/useAsync';
import { useGroups } from '../../hooks/useGroups';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { fmtDateTime, plural } from '../../lib/format';
import { genPassword } from '../../lib/password';

export default function TeacherGroupDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get('groups', 'students', { group_id: id }), [id]);
  const history = useAsync(() => api.get('legacy', 'group', { group_id: id }), [id]);
  const all = useGroups();
  const [form, setForm] = useState({ name: '', login: '', password: '' });
  const [created, setCreated] = useState(null);
  const [pw, setPw] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lesson, setLesson] = useState(false);
  const [move, setMove] = useState(null);
  const [edit, setEdit] = useState(null);

  if (loading && !data) return <div className="page"><PageLoader /></div>;
  if (error && !data) return <div className="page"><ErrorBox error={error} onRetry={reload} /></div>;
  const { group, students } = data;

  const run = async (fn, ok) => { try { await fn(); if (ok) toast.success(ok); reload(); } catch (e) { toast.error(e.message); } };
  const add = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      await api.post('groups', 'add-student', { group_id: group.id, ...form });
      setCreated({ ...form });
      setForm({ name: '', login: '', password: '' });
      reload();
    } catch (err) { toast.error(err.message); }
    setBusy(false);
  };
  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast.success(msg); } catch { toast.error('Could not copy'); } };

  return (
    <div className="page">
      <Link to="/teacher/groups" className="link"><Icon name="arrowLeft" size={15} />Back to groups</Link>
      <div className="page-head">
        <div><h1>{group.label}</h1><p>{plural(students.length, 'student', 'students')}</p></div>
        <div className="row wrap">
          <Button icon="edit" onClick={() => setEdit({ name: group.name, section: group.section })}>Edit</Button>
          <Button variant="primary" icon="video" onClick={() => setLesson(true)}>Create lesson for this group</Button>
        </div>
      </div>

      <div className="grid dash-s">
        <Card title="Students" icon="users">
          {!students.length ? <Empty title="No students yet">Add your first student below. They will sign in with the username and password you create.</Empty> : (
            <div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th>Username</th><th>Points</th><th>Submitted</th><th>Status</th><th /></tr></thead>
              <tbody>{students.map((s) => (
                <tr key={s.id}><td><div className="row"><Avatar name={s.name} size="sm" /><b>{s.name}</b></div></td>
                  <td>{s.login ? <span className="mono">{s.login}</span> : <Badge color="orange">No login</Badge>}</td><td>{s.points}</td><td>{s.submitted}</td>
                  <td>{s.lastSeen ? <Badge color="green">Signed in · {fmtDateTime(s.lastSeen)}</Badge> : <Badge color="gray">Never signed in</Badge>}</td>
                  <td><div className="row gap-sm" style={{ justifyContent: 'flex-end' }}>
                    <Button size="sm" variant="ghost" icon="lock" title="Change username / password" aria-label="Change credentials" onClick={() => setPw({ id: s.id, name: s.name, login: s.login || '', password: '' })} />
                    <Button size="sm" variant="ghost" icon="users" title="Move to another group" aria-label="Move" onClick={() => setMove(s)} />
                    <Button size="sm" variant="ghost" icon="trash" aria-label="Delete" onClick={() => window.confirm(`Remove ${s.name} from the group? All their points will be deleted too.`) && run(() => api.post('groups', 'remove-student', { student_id: s.id }), 'Removed')} />
                  </div></td></tr>))}</tbody></table></div>
          )}
        </Card>

        <Card title="Add a student" icon="plus">
          <form onSubmit={add} className="col gap-lg">
            <Field label="Full name">{(fid) => <input id={fid} className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ali Valiyev" maxLength={60} required minLength={2} />}</Field>
            <Field label="Username" hint="3–30 characters: letters, numbers, dot, dash, underscore">{(fid) => <input id={fid} className="input" value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} placeholder="ali.valiyev" autoCapitalize="none" autoComplete="off" maxLength={30} required minLength={3} />}</Field>
            <Field label="Password" hint="At least 8 characters. You can't view it later, so share it with the student">{(fid) => (
              <div className="row gap-sm">
                <input id={fid} className="input" style={{ flex: 1 }} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Password" autoComplete="off" maxLength={100} required minLength={8} />
                <Button type="button" icon="refresh" onClick={() => setForm({ ...form, password: genPassword() })}>Generate</Button>
              </div>)}</Field>
            <Button type="submit" variant="primary" icon="plus" loading={busy}>Add student</Button>
          </form>
        </Card>
      </div>

      <Card title="Imported history (read-only)" icon="clock">
        <p className="muted small">Records from the previous system are preserved here. They are not counted as current lesson attendance or grades.</p>
        {history.loading && !history.data ? <PageLoader /> : history.error && !history.data ? (
          <ErrorBox error={history.error} onRetry={history.reload} />
        ) : (
          <div className="col gap-lg mt">
            <section>
              <h3>Previous attendance</h3>
              {!history.data?.attendance.length ? <p className="muted">No imported attendance records.</p> : (
                <div className="col gap-sm">
                  {history.data.attendance.map((row, i) => (
                    <details key={`${row.day}-${i}`} className="callout">
                      <summary>{row.day}</summary>
                      <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 320, overflow: 'auto' }}>{JSON.stringify(row.records, null, 2)}</pre>
                    </details>
                  ))}
                </div>
              )}
            </section>
            <section>
              <h3>Previous submissions</h3>
              {!history.data?.submissions.length ? <p className="muted">No imported submissions.</p> : (
                <div className="col gap-sm">
                  {history.data.submissions.map((row, i) => (
                    <details key={`${row.student_name}-${row.legacy_ts}-${i}`} className="callout">
                      <summary>{row.student_name} · {row.hw || 'Untitled'}{row.legacy_ts ? ` · ${row.legacy_ts}` : ''}</summary>
                      <p className="muted small">Stage: {row.stage || '—'} · Lesson: {row.lesson || '—'}</p>
                      <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 320, overflow: 'auto' }}>{JSON.stringify(row.data, null, 2)}</pre>
                    </details>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </Card>

      <Card className="flat"><div className="row between wrap"><span className="muted small">Deleting a group also deletes all its students, lessons and homework.</span>
        <Button variant="soft-danger" size="sm" icon="trash" onClick={() => window.confirm(`Delete the group "${group.label}"? This cannot be undone.`) && run(async () => { await api.post('groups', 'delete', { id: group.id }); nav('/teacher/groups'); })}>Delete group</Button></div></Card>

      {lesson && all.data && <CreateLessonModal groups={all.data.groups} defaultGroupId={group.id} onClose={() => setLesson(false)} onCreated={() => nav('/teacher/lessons')} />}
      {move && (
        <Modal title={`${move.name} — move`} icon="users" onClose={() => setMove(null)}>
          <div className="col">{(all.data?.groups || []).filter((g) => g.id !== group.id).map((g) => (
            <Button key={g.id} block onClick={() => run(async () => { await api.post('groups', 'move-student', { student_id: move.id, group_id: g.id }); setMove(null); }, 'Moved')}>{g.label}</Button>))}
            {all.data?.groups.length < 2 && <p className="muted">No other groups.</p>}</div>
        </Modal>
      )}
      {created && (
        <Modal title="Student added" icon="check" onClose={() => setCreated(null)}>
          <div className="col gap-lg">
            <p className="muted">Share these sign-in details with <b>{created.name}</b>. The password can&apos;t be viewed later.</p>
            <div className="callout col" style={{ gap: 6 }}>
              <div><span className="muted small">Username: </span><b className="mono">{created.login}</b></div>
              <div><span className="muted small">Password: </span><b className="mono">{created.password}</b></div>
              <div><span className="muted small">Sign in at: </span><b className="mono">{window.location.origin}/login</b></div>
            </div>
            <Button icon="copy" onClick={() => copy(`Username: ${created.login}\nPassword: ${created.password}\n${window.location.origin}/login`, 'Copied')}>Copy details</Button>
          </div>
        </Modal>
      )}
      {pw && (
        <Modal title={`${pw.name} — sign-in details`} icon="lock" onClose={() => setPw(null)}>
          <form className="col gap-lg" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.post('groups', 'set-credentials', { student_id: pw.id, login: pw.login, password: pw.password }); setPw(null); }, 'Saved'); }}>
            <Field label="Username">{(i) => <input id={i} className="input" value={pw.login} onChange={(e) => setPw({ ...pw, login: e.target.value })} autoCapitalize="none" maxLength={30} required minLength={3} />}</Field>
            <Field label="New password" hint="Leave empty to keep the current password">{(i) => (
              <div className="row gap-sm">
                <input id={i} className="input" style={{ flex: 1 }} value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} placeholder="New password" autoComplete="off" maxLength={100} />
                <Button type="button" icon="refresh" onClick={() => setPw({ ...pw, password: genPassword() })}>Generate</Button>
              </div>)}</Field>
            <Button type="submit" variant="primary" block>Save</Button>
          </form>
        </Modal>
      )}
      {edit && (
        <Modal title="Edit group" icon="edit" onClose={() => setEdit(null)}>
          <form className="col gap-lg" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.post('groups', 'update', { id: group.id, ...edit }); setEdit(null); }, 'Saved'); }}>
            <Field label="Name">{(i) => <input id={i} className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required />}</Field>
            <Field label="Section">{(i) => <input id={i} className="input" value={edit.section} onChange={(e) => setEdit({ ...edit, section: e.target.value })} />}</Field>
            <Button type="submit" variant="primary" block>Save</Button>
          </form>
        </Modal>
      )}
    </div>
  );
}
