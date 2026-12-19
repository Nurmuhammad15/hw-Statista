import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, Card, Empty, ErrorBox, Field, Icon, Modal, PageLoader, QrImage, Avatar } from '../../components/ui';
import CreateLessonModal from '../../components/lessons/CreateLessonModal';
import { useAsync } from '../../hooks/useAsync';
import { useGroups } from '../../hooks/useGroups';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { fmtDateTime, joinUrl } from '../../lib/format';

export default function TeacherGroupDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get('groups', 'students', { group_id: id }), [id]);
  const all = useGroups();
  const [names, setNames] = useState('');
  const [busy, setBusy] = useState(false);
  const [lesson, setLesson] = useState(false);
  const [move, setMove] = useState(null);
  const [edit, setEdit] = useState(null);

  if (loading && !data) return <div className="page"><PageLoader /></div>;
  if (error && !data) return <div className="page"><ErrorBox error={error} onRetry={reload} /></div>;
  const { group, students } = data;
  const url = joinUrl(group.code);

  const run = async (fn, ok) => { try { await fn(); if (ok) toast.success(ok); reload(); } catch (e) { toast.error(e.message); } };
  const add = async (e) => {
    e.preventDefault(); setBusy(true);
    await run(async () => { const r = await api.post('groups', 'add-students', { group_id: group.id, names }); setNames(''); toast.success(`${r.added} student(s) added`); });
    setBusy(false);
  };
  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast.success(msg); } catch { toast.error('Could not copy'); } };

  return (
    <div className="page">
      <Link to="/teacher/groups" className="link"><Icon name="arrowLeft" size={15} />Back to groups</Link>
      <div className="page-head">
        <div><h1>{group.label}</h1><p>{students.length} students</p></div>
        <div className="row wrap">
          <Button icon="edit" onClick={() => setEdit({ name: group.name, section: group.section })}>Edit</Button>
          <Button variant="primary" icon="video" onClick={() => setLesson(true)}>Create lesson for this group</Button>
        </div>
      </div>

      <div className="grid dash-s">
        <Card title="Students" icon="users">
          {!students.length ? <Empty title="No students yet">Share the code so students can join on their own, or enter their names below.</Empty> : (
            <div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th>Points</th><th>Submitted</th><th>Status</th><th /></tr></thead>
              <tbody>{students.map((s) => (
                <tr key={s.id}><td><div className="row"><Avatar name={s.name} size="sm" /><b>{s.name}</b></div></td><td>{s.points}</td><td>{s.submitted}</td>
                  <td>{s.claimed ? <Badge color="green">Signed in{s.lastSeen ? ` · ${fmtDateTime(s.lastSeen)}` : ''}</Badge> : <Badge color="gray">Not signed in</Badge>}</td>
                  <td><div className="row gap-sm" style={{ justifyContent: 'flex-end' }}>
                    {s.claimed && <Button size="sm" variant="ghost" icon="refresh" title="Reset access (new device)" aria-label="Reset access" onClick={() => window.confirm(`Reset access for ${s.name}? The next person to sign in will claim this name.`) && run(() => api.post('groups', 'reset-student', { student_id: s.id }), 'Access reset')} />}
                    <Button size="sm" variant="ghost" icon="users" title="Move to another group" aria-label="Move" onClick={() => setMove(s)} />
                    <Button size="sm" variant="ghost" icon="trash" aria-label="Delete" onClick={() => window.confirm(`Remove ${s.name} from the group? All their points will be deleted too.`) && run(() => api.post('groups', 'remove-student', { student_id: s.id }), 'Removed')} />
                  </div></td></tr>))}</tbody></table></div>
          )}
          <form onSubmit={add} className="col mt">
            <Field label="Add students (one name per line)">{(fid) => <textarea id={fid} className="textarea" style={{ minHeight: 90 }} value={names} onChange={(e) => setNames(e.target.value)} placeholder={'Ali Valiyev\nSardor Karimov'} />}</Field>
            <div><Button type="submit" icon="plus" loading={busy} disabled={!names.trim()}>Add</Button></div>
          </form>
        </Card>

        <Card title="Group access" icon="qr">
          <div className="col" style={{ alignItems: 'center' }}>
            <QrImage value={url} size={190} />
            <div className="code-box">{group.code}</div>
            <p className="muted small center">Students enter their name and this code on the <b>/join</b> page, or scan the QR code.</p>
            <div className="row wrap" style={{ justifyContent: 'center' }}>
              <Button size="sm" icon="copy" onClick={() => copy(url, 'Link copied')}>Link</Button>
              <Button size="sm" icon="copy" onClick={() => copy(group.code, 'Code copied')}>Code</Button>
              <Button size="sm" variant="ghost" icon="refresh" onClick={() => window.confirm('Generating a new code will make the old one stop working (existing students can still sign in). Continue?') && run(() => api.post('groups', 'regen-code', { id: group.id }), 'New code generated')}>New code</Button>
            </div>
          </div>
        </Card>
      </div>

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
