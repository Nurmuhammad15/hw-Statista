import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Field, Icon, Modal } from '../ui';
import { api } from '../../lib/api';
import { fmtWhen, toLocalInput, plural } from '../../lib/format';

/** Online dars yaratish (faqat ustoz). Har bir karta — bitta aniq guruh (name + section). */
export default function CreateLessonModal({ groups, defaultGroupId, onClose, onCreated }) {
  const nav = useNavigate();
  const [groupId, setGroupId] = useState(defaultGroupId || (groups.length === 1 ? groups[0].id : null));
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState(() => toLocalInput(new Date()));
  const [duration, setDuration] = useState(60);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [created, setCreated] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (!groupId) found.group = 'Choose a group for this lesson';
    if (password && password.length < 4) found.password = 'Use at least 4 characters';
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const { lesson } = await api.post('lessons', 'create', {
        group_id: groupId, title: title.trim(), scheduled_at: new Date(when).toISOString(), duration_min: duration, password,
      });
      setCreated(lesson);
      onCreated?.(lesson);
    } catch (err) { setErrors({ form: err.message }); } finally { setBusy(false); }
  };

  if (!groups.length) {
    return <Modal title="Create online lesson" icon="video" onClose={onClose}><p>Create a group first. A lesson is created for exactly one group.</p></Modal>;
  }

  if (created) {
    return (
      <Modal title="Lesson created" icon="check" onClose={onClose}>
        <div className="col gap-lg lesson-success" role="status">
          <div>
            <h3>{created.title}</h3>
            <p className="muted">{created.groupLabel} · {fmtWhen(created.scheduledAt)} · {created.durationMin} min</p>
          </div>
          <p>Students in this group have been notified. Entering the room starts the lesson.</p>
          <Button variant="primary" size="lg" block onClick={() => nav(`/room/${created.id}`)}><Icon name="video" size={18} />Enter room</Button>
          <Button block onClick={onClose}>Done</Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Create online lesson" icon="video" onClose={onClose}>
      <form onSubmit={submit} className="col gap-lg" noValidate>
        <div className="field">
          <span className="label"><Icon name="users" size={17} />Group</span>
          <div className="group-picker" role="radiogroup" aria-label="Group">
            {groups.map((g) => (
              <button type="button" key={g.id} role="radio" aria-checked={groupId === g.id} className="group-option" onClick={() => setGroupId(g.id)}>
                <b>{g.label}</b><span>{plural(g.studentCount, 'student', 'students')}</span>
              </button>
            ))}
          </div>
          {errors.group ? <span className="err" role="alert">{errors.group}</span> : <span className="hint">Only this group can see and join the lesson.</span>}
        </div>

        <Field label="Lesson topic" icon="edit">
          {(id) => <input id={id} className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Speaking Practice: Part 1" maxLength={120} />}
        </Field>
        <div className="col gap-lg">
          <Field label="Date and time" icon="calendar">{(id) => <input id={id} className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required />}</Field>
          <div className="field">
            <span className="label"><Icon name="clock" size={17} />Duration</span>
            <div className="chips" role="radiogroup" aria-label="Duration in minutes">
              {[45, 60, 90, 120].map((m) => <button type="button" key={m} role="radio" aria-checked={duration === m} className={`chip ${duration === m ? 'active' : ''}`} onClick={() => setDuration(m)}>{m} min</button>)}
            </div>
          </div>
        </div>
        <Field label="Password (optional)" icon="lock" error={errors.password} hint="Extra protection for group members. If left empty, only group membership is checked.">
          {(id) => <input id={id} className="input" type="text" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="4–64 characters" maxLength={64} />}
        </Field>
        {errors.form && <p className="form-error" role="alert"><Icon name="info" size={18} />{errors.form}</p>}
        <Button type="submit" variant="primary" size="lg" block loading={busy}><Icon name="video" size={18} />Create lesson</Button>
      </form>
    </Modal>
  );
}
