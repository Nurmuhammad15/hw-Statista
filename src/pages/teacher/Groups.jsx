import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Empty, ErrorBox, Field, Icon, Modal, PageLoader } from '../../components/ui';
import { useGroups } from '../../hooks/useGroups';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';

export default function TeacherGroups() {
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useGroups();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', section: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const create = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const { group } = await api.post('groups', 'create', form);
      toast.success(`Guruh yaratildi. Kod: ${group.code}`);
      setOpen(false); setForm({ name: '', section: '' });
      nav(`/teacher/groups/${group.id}`);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };

  const names = [...new Set((data?.groups || []).map((g) => g.name))];

  return (
    <div className="page">
      <div className="page-head"><div><h1>Guruhlarim</h1><p>Bir xil nomli parallel guruhlar uchun bo'lim (A, B, 1, 2…) kiriting</p></div>
        <Button variant="primary" icon="plus" onClick={() => setOpen(true)}>Yangi guruh</Button></div>
      {loading && !data ? <PageLoader /> : error && !data ? <ErrorBox error={error} onRetry={reload} /> : !data.groups.length ? (
        <Card><Empty title="Hali guruh yo'q">Birinchi guruhni yarating va o'quvchilarga kodni yuboring.</Empty></Card>
      ) : (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
          {data.groups.map((g) => (
            <Card key={g.id} className="clickable-card" onClick={() => nav(`/teacher/groups/${g.id}`)} style={{ cursor: 'pointer' }}>
              <div className="row between"><span className="thumb ico blue"><Icon name="users" size={20} /></span>{g.liveLessonId ? <Badge color="live">LIVE</Badge> : <Badge color="green">Faol</Badge>}</div>
              <h3 style={{ marginTop: 14 }}>{g.label}</h3>
              <p className="muted small">{g.studentCount} o'quvchi</p>
              <div className="row between mt"><span className="muted xs">Kirish kodi</span><b className="mono">{g.code}</b></div>
            </Card>
          ))}
        </div>
      )}
      <Modal open={open} title="Yangi guruh" icon="users" onClose={() => setOpen(false)}>
        <form onSubmit={create} className="col gap-lg">
          <Field label="Guruh nomi">{(id) => <input id={id} className="input" list="gnames" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="IELTS Elementary" required maxLength={60} />}</Field>
          <datalist id="gnames">{names.map((n) => <option key={n} value={n} />)}</datalist>
          <Field label="Bo'lim (ixtiyoriy)" hint="Masalan: A, B yoki 1, 2 — bir xil nomli guruhlarni ajratadi">{(id) => <input id={id} className="input" value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} placeholder="A" maxLength={20} />}</Field>
          {err && <p className="err">{err}</p>}
          <Button type="submit" variant="primary" size="lg" block loading={busy}>Yaratish</Button>
        </form>
      </Modal>
    </div>
  );
}
