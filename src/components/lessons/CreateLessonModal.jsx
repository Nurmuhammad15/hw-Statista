import { useMemo, useState } from 'react';
import { Button, Field, Icon, Modal } from '../ui';
import { api } from '../../lib/api';
import { toLocalInput } from '../../lib/format';
import { useToast } from '../../context/ToastContext';

/**
 * Online dars yaratish (faqat ustoz).
 * Guruh nomi bir xil bo'lishi mumkin (Elementary A/B) — shuning uchun 2 bosqich:
 * 1) guruh nomi, 2) nom bir nechta bo'lsa — aniq bo'lim (A/B/1/2) MAJBURIY tanlanadi.
 * Serverga aniq group_id yuboriladi.
 */
export default function CreateLessonModal({ groups, defaultGroupId, onClose, onCreated }) {
  const toast = useToast();
  const names = useMemo(() => [...new Set(groups.map((g) => g.name))], [groups]);
  const initial = groups.find((g) => g.id === defaultGroupId);
  const [name, setName] = useState(initial?.name || (names.length === 1 ? names[0] : ''));
  const sections = useMemo(() => groups.filter((g) => g.name === name), [groups, name]);
  const [groupId, setGroupId] = useState(initial?.id || (sections.length === 1 ? sections[0].id : null));
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState(toLocalInput(new Date()));
  const [duration, setDuration] = useState(60);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pickName = (n) => {
    setName(n);
    const list = groups.filter((g) => g.name === n);
    setGroupId(list.length === 1 ? list[0].id : null); // bir nechta bo'lsa — o'zi tanlasin
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!groupId) { setError('Select which exact group this is for'); return; }
    setBusy(true); setError('');
    try {
      const { lesson } = await api.post('lessons', 'create', {
        group_id: groupId, title: title.trim(), scheduled_at: new Date(when).toISOString(), duration_min: duration, password,
      });
      toast.success('Lesson created. Students in the group have been notified');
      onCreated?.(lesson);
      onClose();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  if (!groups.length) {
    return <Modal title="Create online lesson" icon="video" onClose={onClose}><p>Create a group first. A lesson is created for exactly one group.</p></Modal>;
  }

  return (
    <Modal title="Create online lesson" icon="video" onClose={onClose}>
      <p className="muted" style={{ marginTop: -12, marginBottom: 18 }}>A new online lesson for your group</p>
      <form onSubmit={submit} className="col gap-lg">
        <Field label="Group" icon="users">
          {(id) => (
            <select id={id} className="select" value={name} onChange={(e) => pickName(e.target.value)} required>
              <option value="" disabled>Select a group…</option>
              {names.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          )}
        </Field>

        {sections.length > 1 && (
          <div className="field">
            <span className="label">Section (exact group) <span className="badge red">required</span></span>
            <div className="chips" role="radiogroup" aria-label="Exact group">
              {sections.map((g) => (
                <button type="button" key={g.id} role="radio" aria-checked={groupId === g.id} className={`chip ${groupId === g.id ? 'active' : ''}`} onClick={() => setGroupId(g.id)}>
                  {groupId === g.id && <Icon name="check" size={16} />}{g.label}
                  <span className="xs" style={{ opacity: .75 }}>· {g.studentCount} students</span>
                </button>
              ))}
            </div>
            <span className="hint">Only students in the selected group can see and join this lesson.</span>
          </div>
        )}

        <Field label="Lesson topic" icon="edit">
          {(id) => <input id={id} className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Speaking Practice: Part 1" maxLength={120} />}
        </Field>
        <div className="grid two">
          <Field label="Date and time" icon="calendar">{(id) => <input id={id} className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required />}</Field>
          <Field label="Duration" icon="clock">
            {(id) => (
              <select id={id} className="select" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                {[30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}
              </select>
            )}
          </Field>
        </div>
        <Field label="Password (optional)" icon="lock" hint="Extra protection for group members. If left empty, only group membership is checked.">
          {(id) => <input id={id} className="input" type="text" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="4–64 characters" maxLength={64} />}
        </Field>
        {error && <p className="err" role="alert">{error}</p>}
        <Button type="submit" variant="primary" size="lg" block loading={busy}><Icon name="video" size={18} />Create lesson</Button>
      </form>
    </Modal>
  );
}
