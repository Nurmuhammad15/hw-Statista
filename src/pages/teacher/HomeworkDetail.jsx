import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar, Badge, Button, Card, ErrorBox, Field, Icon, Modal, PageLoader } from '../../components/ui';
import { AttachmentList } from '../../components/homework/Attachments';
import { useAsync } from '../../hooks/useAsync';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { bandText, dueInfo, fmtDateTime, HW_TYPE_LABEL } from '../../lib/format';

function GradeModal({ row, onClose, onDone }) {
  const toast = useToast();
  const s = row.submission;
  const [score, setScore] = useState(s.score ?? 70);
  const [band, setBand] = useState(s.band ?? '');
  const [feedback, setFeedback] = useState(s.feedback || '');
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.post('homework', 'grade', { submission_id: s.id, score: Number(score), band: band === '' ? null : Number(band), feedback }); toast.success('Graded'); onDone(); onClose(); }
    catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <Modal wide title={`${row.name} — answer`} icon="edit" onClose={onClose}>
      <div className="grid two">
        <div className="col">
          <span className="muted small">Submitted: {fmtDateTime(s.submittedAt)}</span>
          <div className="callout" style={{ whiteSpace: 'pre-wrap', maxHeight: 340, overflow: 'auto' }}>{s.answerText || <span className="muted">No text answer</span>}</div>
          <AttachmentList items={s.attachments} />
        </div>
        <form onSubmit={save} className="col gap-lg">
          <Field label={`Points: ${score} / 100`}>{(id) => <input id={id} type="range" min="0" max="100" value={score} onChange={(e) => setScore(e.target.value)} />}</Field>
          <Field label="IELTS band (optional)" hint="Added to the student's progress chart">{(id) => <select id={id} className="select" value={band} onChange={(e) => setBand(e.target.value)}><option value="">—</option>{Array.from({ length: 19 }, (_, i) => i / 2).map((b) => <option key={b} value={b}>{b.toFixed(1)}</option>)}</select>}</Field>
          <Field label="Feedback">{(id) => <textarea id={id} className="textarea" value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={3000} />}</Field>
          <Button type="submit" variant="primary" loading={busy} block>Grade</Button>
        </form>
      </div>
    </Modal>
  );
}

export default function TeacherHomeworkDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get('homework', 'get', { id }), [id]);
  const [grading, setGrading] = useState(null);
  if (loading && !data) return <div className="page"><PageLoader /></div>;
  if (error && !data) return <div className="page"><ErrorBox error={error} onRetry={reload} /></div>;
  const { homework: h, roster } = data;
  const done = roster.filter((r) => r.submission && r.submission.status !== 'in_progress').length;

  const remove = async () => {
    if (!window.confirm('Delete this assignment and all answers?')) return;
    try { await api.post('homework', 'delete', { id: h.id }); nav('/teacher/homework'); } catch (e) { toast.error(e.message); }
  };

  return (
    <div className="page">
      <Link to="/teacher/homework" className="link"><Icon name="arrowLeft" size={15} />Back</Link>
      <div className="page-head"><div><h1>{h.title}</h1><p className="row gap-sm wrap"><Badge>{h.groupLabel}</Badge><Badge color="purple">{HW_TYPE_LABEL[h.type]}</Badge><span>Due: {dueInfo(h.dueAt).label}</span></p></div>
        <Button variant="soft-danger" icon="trash" onClick={remove}>Delete</Button></div>
      {(h.details || h.attachments.length > 0) && <Card><p style={{ whiteSpace: 'pre-wrap' }}>{h.details}</p>{h.attachments.length > 0 && <div className="mt"><AttachmentList items={h.attachments} /></div>}</Card>}
      <Card title={`Answers — ${done} / ${roster.length}`} icon="users">
        <div className="table-wrap"><table className="table"><thead><tr><th>Student</th><th>Status</th><th>Submitted</th><th>Points</th><th>Band</th><th /></tr></thead>
          <tbody>{roster.map((r) => {
            const s = r.submission;
            return (
              <tr key={r.studentId}><td><div className="row"><Avatar name={r.name} size="sm" /><b>{r.name}</b></div></td>
                <td>{!s ? <Badge color="gray">Not started</Badge> : s.status === 'graded' ? <Badge color="purple">Graded</Badge> : s.status === 'submitted' ? <Badge color="green">Submitted</Badge> : <Badge color="orange">In progress</Badge>}</td>
                <td>{s?.submittedAt ? fmtDateTime(s.submittedAt) : '—'}</td><td>{s?.score ?? '—'}</td><td>{bandText(s?.band)}</td>
                <td>{s && s.status !== 'in_progress' && <Button size="sm" variant={s.status === 'graded' ? 'ghost' : 'primary'} onClick={() => setGrading(r)}>{s.status === 'graded' ? 'View' : 'Grade'}</Button>}</td></tr>);
          })}</tbody></table></div>
      </Card>
      {grading && <GradeModal row={grading} onClose={() => setGrading(null)} onDone={reload} />}
    </div>
  );
}
