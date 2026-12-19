import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Icon, PageLoader, Skeleton } from '../../components/ui';
import LineChart from '../../components/ui/LineChart';
import { useAsync } from '../../hooks/useAsync';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { bandText, fmtDate, SKILL_LABEL } from '../../lib/format';

const SKILL_STYLE = { listening: ['blue', 'headphones'], reading: ['purple', 'book'], writing: ['green', 'edit'], speaking: ['orange', 'mic'] };

export default function StudentProgress() {
  const toast = useToast();
  const me = useAsync(() => api.get('progress', 'me'), []);
  const results = useAsync(() => api.get('progress', 'results'), []);
  const [form, setForm] = useState({ skill: 'listening', label: '', correct: '', max: 40 });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const add = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const { result } = await api.post('progress', 'results-add', { ...form, correct: Number(form.correct), max: Number(form.max) });
      toast.success(`Saqlandi: band ${bandText(result.band)} · +${result.pct} ball`);
      setForm((f) => ({ ...f, label: '', correct: '' }));
      me.reload(); results.reload();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  const m = me.data;
  if (!m) return <div className="page"><PageLoader /></div>;

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Progress</h1><p>IELTS maqsadlaringiz sari yo'lda</p></div>
        <div className="card row" style={{ padding: '12px 18px' }}><Icon name="target" size={26} style={{ color: 'var(--accent)' }} />
          <div><b>Maqsad: {bandText(m.targetBand)}+</b><div className="muted small">Hozirgi: {bandText(m.overall)}</div></div></div>
      </div>

      <div className="grid stats">
        {m.skills.map((s) => {
          const [color, icon] = SKILL_STYLE[s.skill];
          return (
            <Card key={s.skill}><div className="stat"><span className={`ico ${color}`}><Icon name={icon} size={26} /></span>
              <div><span className="muted small">{SKILL_LABEL[s.skill]}</span><b>{bandText(s.band)}<span className="muted small"> / 9.0</span></b>
                {s.delta !== 0 && <span className="xs" style={{ color: s.delta > 0 ? 'var(--success)' : 'var(--danger)', fontWeight: 700 }}>{s.delta > 0 ? '↑' : '↓'} {Math.abs(s.delta)}</span>}</div></div></Card>
          );
        })}
      </div>

      <Card title="Band dinamikasi (so'nggi 14 kun)" icon="chart">
        <LineChart points={m.series.map((p) => ({ label: p.date.slice(5).replace('-', '/'), value: p.band }))} min={4} max={9} ticks={5} target={m.targetBand} targetLabel={`Maqsad ${bandText(m.targetBand)}`} />
      </Card>

      <div className="grid dash-s">
        <Card title="Test natijasini qo'shish" icon="plus">
          <form onSubmit={add} className="col">
            <div className="grid two">
              <Field label="Ko'nikma">{(id) => <select id={id} className="select" value={form.skill} onChange={set('skill')}>{Object.entries(SKILL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
              <Field label="Test nomi">{(id) => <input id={id} className="input" value={form.label} onChange={set('label')} placeholder="Cambridge 17 — Test 2" maxLength={80} required />}</Field>
              <Field label="To'g'ri javoblar">{(id) => <input id={id} className="input" type="number" min="0" value={form.correct} onChange={set('correct')} required />}</Field>
              <Field label="Jami savollar">{(id) => <input id={id} className="input" type="number" min="1" value={form.max} onChange={set('max')} required />}</Field>
            </div>
            <Button type="submit" variant="primary" loading={busy} icon="check">Saqlash</Button>
            <span className="hint">Natija foizi ball sifatida qo'shiladi (masalan 80% = +80 ball). Listening/Reading 40 savollik testda band IELTS jadvali bo'yicha hisoblanadi.</span>
          </form>
        </Card>

        <Card title="Yutuqlar" icon="trophy">
          <div className="col gap-sm">
            {m.achievements.map((a) => (
              <div key={a.id} className="row" style={{ opacity: a.earned ? 1 : .45 }}>
                <span className={`thumb ${a.earned ? 'ico orange' : 'ico blue'}`}><Icon name={a.earned ? 'star' : 'lock'} size={18} /></span><b>{a.title}</b>{a.earned && <Badge color="green">Olingan</Badge>}
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title="Natijalar tarixi" icon="file">
        {results.loading && !results.data ? <Skeleton h={80} /> : !results.data?.results.length ? <Empty title="Hali natija kiritilmagan" /> : (
          <div className="table-wrap"><table className="table"><thead><tr><th>Sana</th><th>Test</th><th>Ko'nikma</th><th>Natija</th><th>Band</th></tr></thead>
            <tbody>{results.data.results.map((r) => (
              <tr key={r.id}><td>{fmtDate(r.created_at)}</td><td>{r.label}</td><td>{SKILL_LABEL[r.skill]}</td><td>{r.correct}/{r.max} ({r.pct}%)</td><td><Badge>{bandText(r.band)}</Badge></td></tr>))}</tbody></table></div>
        )}
      </Card>
    </div>
  );
}
