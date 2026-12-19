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
    await run(async () => { const r = await api.post('groups', 'add-students', { group_id: group.id, names }); setNames(''); toast.success(`${r.added} ta o'quvchi qo'shildi`); });
    setBusy(false);
  };
  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast.success(msg); } catch { toast.error('Nusxalab bo\'lmadi'); } };

  return (
    <div className="page">
      <Link to="/teacher/groups" className="link"><Icon name="arrowLeft" size={15} />Guruhlarga qaytish</Link>
      <div className="page-head">
        <div><h1>{group.label}</h1><p>{students.length} o'quvchi</p></div>
        <div className="row wrap">
          <Button icon="edit" onClick={() => setEdit({ name: group.name, section: group.section })}>Tahrirlash</Button>
          <Button variant="primary" icon="video" onClick={() => setLesson(true)}>Shu guruhga dars yaratish</Button>
        </div>
      </div>

      <div className="grid dash-s">
        <Card title="O'quvchilar" icon="users">
          {!students.length ? <Empty title="Hali o'quvchi yo'q">Kodni ulashing — o'quvchilar o'zlari qo'shiladi, yoki ismlarni pastdan kiriting.</Empty> : (
            <div className="table-wrap"><table className="table"><thead><tr><th>Ism</th><th>Ball</th><th>Topshirdi</th><th>Holat</th><th /></tr></thead>
              <tbody>{students.map((s) => (
                <tr key={s.id}><td><div className="row"><Avatar name={s.name} size="sm" /><b>{s.name}</b></div></td><td>{s.points}</td><td>{s.submitted}</td>
                  <td>{s.claimed ? <Badge color="green">Kirgan{s.lastSeen ? ` · ${fmtDateTime(s.lastSeen)}` : ''}</Badge> : <Badge color="gray">Kirmagan</Badge>}</td>
                  <td><div className="row gap-sm" style={{ justifyContent: 'flex-end' }}>
                    {s.claimed && <Button size="sm" variant="ghost" icon="refresh" title="Kirishni tiklash (yangi qurilma)" aria-label="Kirishni tiklash" onClick={() => window.confirm(`${s.name} uchun kirishni tiklaysizmi? Keyingi kirgan odam bu ismni egallaydi.`) && run(() => api.post('groups', 'reset-student', { student_id: s.id }), 'Kirish tiklandi')} />}
                    <Button size="sm" variant="ghost" icon="users" title="Boshqa guruhga ko'chirish" aria-label="Ko'chirish" onClick={() => setMove(s)} />
                    <Button size="sm" variant="ghost" icon="trash" aria-label="O'chirish" onClick={() => window.confirm(`${s.name} guruhdan o'chirilsinmi? Barcha ballari ham o'chadi.`) && run(() => api.post('groups', 'remove-student', { student_id: s.id }), "O'chirildi")} />
                  </div></td></tr>))}</tbody></table></div>
          )}
          <form onSubmit={add} className="col mt">
            <Field label="O'quvchilarni qo'shish (har qatorda bitta ism)">{(fid) => <textarea id={fid} className="textarea" style={{ minHeight: 90 }} value={names} onChange={(e) => setNames(e.target.value)} placeholder={'Ali Valiyev\nSardor Karimov'} />}</Field>
            <div><Button type="submit" icon="plus" loading={busy} disabled={!names.trim()}>Qo'shish</Button></div>
          </form>
        </Card>

        <Card title="Guruhga kirish" icon="qr">
          <div className="col" style={{ alignItems: 'center' }}>
            <QrImage value={url} size={190} />
            <div className="code-box">{group.code}</div>
            <p className="muted small center">O'quvchi <b>/join</b> sahifasida ism va shu kodni kiritadi yoki QR'ni skanerlaydi.</p>
            <div className="row wrap" style={{ justifyContent: 'center' }}>
              <Button size="sm" icon="copy" onClick={() => copy(url, 'Havola nusxalandi')}>Havola</Button>
              <Button size="sm" icon="copy" onClick={() => copy(group.code, 'Kod nusxalandi')}>Kod</Button>
              <Button size="sm" variant="ghost" icon="refresh" onClick={() => window.confirm("Yangi kod yaratilsa eskisi ishlamay qoladi (mavjud o'quvchilar kirishda davom etadi). Davom etasizmi?") && run(() => api.post('groups', 'regen-code', { id: group.id }), 'Yangi kod yaratildi')}>Yangi kod</Button>
            </div>
          </div>
        </Card>
      </div>

      <Card className="flat"><div className="row between wrap"><span className="muted small">Guruhni o'chirish barcha o'quvchi, dars va uy vazifalarini ham o'chiradi.</span>
        <Button variant="soft-danger" size="sm" icon="trash" onClick={() => window.confirm(`"${group.label}" guruhi o'chirilsinmi? Bu amalni qaytarib bo'lmaydi.`) && run(async () => { await api.post('groups', 'delete', { id: group.id }); nav('/teacher/groups'); })}>Guruhni o'chirish</Button></div></Card>

      {lesson && all.data && <CreateLessonModal groups={all.data.groups} defaultGroupId={group.id} onClose={() => setLesson(false)} onCreated={() => nav('/teacher/lessons')} />}
      {move && (
        <Modal title={`${move.name} — ko'chirish`} icon="users" onClose={() => setMove(null)}>
          <div className="col">{(all.data?.groups || []).filter((g) => g.id !== group.id).map((g) => (
            <Button key={g.id} block onClick={() => run(async () => { await api.post('groups', 'move-student', { student_id: move.id, group_id: g.id }); setMove(null); }, "Ko'chirildi")}>{g.label}</Button>))}
            {all.data?.groups.length < 2 && <p className="muted">Boshqa guruh yo'q.</p>}</div>
        </Modal>
      )}
      {edit && (
        <Modal title="Guruhni tahrirlash" icon="edit" onClose={() => setEdit(null)}>
          <form className="col gap-lg" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.post('groups', 'update', { id: group.id, ...edit }); setEdit(null); }, 'Saqlandi'); }}>
            <Field label="Nomi">{(i) => <input id={i} className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required />}</Field>
            <Field label="Bo'lim">{(i) => <input id={i} className="input" value={edit.section} onChange={(e) => setEdit({ ...edit, section: e.target.value })} />}</Field>
            <Button type="submit" variant="primary" block>Saqlash</Button>
          </form>
        </Modal>
      )}
    </div>
  );
}
