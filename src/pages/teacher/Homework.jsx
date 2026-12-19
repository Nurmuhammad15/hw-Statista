import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Empty, ErrorBox, Field, Icon, Modal, PageLoader } from '../../components/ui';
import { AttachmentPicker } from '../../components/homework/Attachments';
import { hwTypeIcon } from '../student/Homework';
import { useAsync } from '../../hooks/useAsync';
import { useGroups } from '../../hooks/useGroups';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { dueInfo, HW_TYPE_LABEL, toLocalInput } from '../../lib/format';

function CreateHomework({ groups, onClose, onCreated }) {
  const toast = useToast();
  const [f, setF] = useState({ group_id: groups.length === 1 ? groups[0].id : '', title: '', type: 'writing', details: '', due: toLocalInput(new Date(Date.now() + 2 * 86400e3)) });
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      await api.post('homework', 'create', { group_id: Number(f.group_id), title: f.title, type: f.type, details: f.details, attachments: files, due_at: f.due ? new Date(f.due).toISOString() : null });
      toast.success('Topshiriq yaratildi'); onCreated(); onClose();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <Modal title="Yangi uy vazifasi" icon="clipboard" onClose={onClose}>
      <form onSubmit={submit} className="col gap-lg">
        <Field label="Guruh">{(id) => <select id={id} className="select" value={f.group_id} onChange={set('group_id')} required><option value="" disabled>Guruhni tanlang…</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>}</Field>
        <Field label="Sarlavha">{(id) => <input id={id} className="input" value={f.title} onChange={set('title')} placeholder="Writing Task 2 — Opinion Essay" required maxLength={160} />}</Field>
        <div className="grid two">
          <Field label="Turi">{(id) => <select id={id} className="select" value={f.type} onChange={set('type')}>{Object.entries(HW_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
          <Field label="Muddat">{(id) => <input id={id} className="input" type="datetime-local" value={f.due} onChange={set('due')} />}</Field>
        </div>
        <Field label="Tavsif">{(id) => <textarea id={id} className="textarea" value={f.details} onChange={set('details')} placeholder="Topshiriq shartlari, so'z soni, ko'rsatmalar…" />}</Field>
        <div className="field"><span className="label">Materiallar</span><AttachmentPicker value={files} onChange={setFiles} /></div>
        <Button type="submit" variant="primary" size="lg" block loading={busy}>Yaratish va guruhga yuborish</Button>
      </form>
    </Modal>
  );
}

export default function TeacherHomework() {
  const nav = useNavigate();
  const [groupId, setGroupId] = useState('');
  const [create, setCreate] = useState(false);
  const groups = useGroups();
  const { data, error, loading, reload } = useAsync(() => api.get('homework', 'list', { group_id: groupId }), [groupId]);

  return (
    <div className="page">
      <div className="page-head"><div><h1>Uy vazifalari</h1><p>Topshiriq bering, javoblarni baholang — ball avtomatik hisoblanadi</p></div>
        <div className="row wrap">
          <select className="select" style={{ width: 'auto' }} value={groupId} onChange={(e) => setGroupId(e.target.value)} aria-label="Guruh filtri">
            <option value="">Barcha guruhlar</option>{(groups.data?.groups || []).map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>
          <Button variant="primary" icon="plus" onClick={() => setCreate(true)}>Yangi topshiriq</Button></div></div>
      <Card>
        {loading && !data ? <PageLoader /> : error && !data ? <ErrorBox error={error} onRetry={reload} /> : !data.homework.length ? <Empty title="Topshiriq yo'q" /> : (
          <div className="table-wrap"><table className="table"><thead><tr><th>Topshiriq</th><th>Guruh</th><th>Muddat</th><th>Topshirdi</th><th>Baholandi</th><th /></tr></thead>
            <tbody>{data.homework.map((h) => (
              <tr key={h.id} className="clickable" onClick={() => nav(`/teacher/homework/${h.id}`)}>
                <td><div className="row"><span className="thumb ico purple" style={{ width: 36, height: 36 }}><Icon name={hwTypeIcon(h.type)} size={18} /></span><div><b>{h.title}</b><div className="muted xs">{HW_TYPE_LABEL[h.type]}</div></div></div></td>
                <td><Badge>{h.groupLabel}</Badge></td><td>{dueInfo(h.dueAt).label}</td>
                <td><Badge color={h.total && h.submitted >= h.total ? 'green' : 'orange'}>{h.submitted} / {h.total}</Badge></td>
                <td>{h.graded} / {h.submitted}</td><td><Icon name="chevronRight" size={18} className="muted" /></td></tr>))}</tbody></table></div>
        )}
      </Card>
      {create && groups.data && <CreateHomework groups={groups.data.groups} onClose={() => setCreate(false)} onCreated={reload} />}
    </div>
  );
}
