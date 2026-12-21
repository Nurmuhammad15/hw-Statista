import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, ErrorBox, Icon, PageLoader } from '../../components/ui';
import { AttachmentList, AttachmentPicker } from '../../components/homework/Attachments';
import { HwStatusBadge } from './Homework';
import { useAsync } from '../../hooks/useAsync';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { bandText, dueInfo, HW_TYPE_LABEL } from '../../lib/format';

export default function StudentHomeworkDetail() {
  const { id } = useParams();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get('homework', 'get', { id }), [id]);
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (data?.submission) { setText(data.submission.answerText); setFiles(data.submission.attachments || []); }
  }, [data]);

  if (loading && !data) return <div className="page"><PageLoader /></div>;
  if (error && !data) return <div className="page"><ErrorBox error={error} onRetry={reload} /></div>;
  const { homework: h, submission: s } = data;
  const status = s?.status || 'not_started';
  const locked = status === 'graded';
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const due = dueInfo(h.dueAt);

  const save = async (submit) => {
    setBusy(submit ? 'submit' : 'draft');
    try {
      await api.post('homework', 'save', { homework_id: h.id, answer_text: text, attachments: files, submit });
      toast.success(submit ? 'Submitted! Points added' : 'Draft saved');
      reload();
    } catch (e) { toast.error(e.message); } finally { setBusy(''); }
  };

  return (
    <div className="page">
      <Link to="/app/homework" className="link"><Icon name="arrowLeft" size={15} />Back to homework</Link>
      <div className="page-head">
        <div><h1>{h.title}</h1><p className="row gap-sm wrap"><Badge color="purple">{HW_TYPE_LABEL[h.type]}</Badge><span>Due: <b style={due.late && status !== 'submitted' && status !== 'graded' ? { color: 'var(--danger)' } : undefined}>{due.label}</b></span></p></div>
        <HwStatusBadge status={status} />
      </div>

      <div className="grid dash-s">
        <div className="col gap-lg">
          <Card title="Assignment" icon="clipboard">
            <p style={{ whiteSpace: 'pre-wrap' }}>{h.details || <span className="muted">No additional notes.</span>}</p>
            {h.attachments.length > 0 && <div className="mt"><AttachmentList items={h.attachments} /></div>}
          </Card>

          <Card title="Your answer" icon="edit" action={<span className="muted small">{words} words</span>}>
            <div className="col">
              <textarea className="textarea" style={{ minHeight: 220 }} value={text} onChange={(e) => setText(e.target.value)} disabled={locked}
                placeholder={h.type === 'speaking' ? "Answer text or notes (record a voice answer below)…" : 'Write your answer here…'} maxLength={20000} />
              {locked ? <AttachmentList items={files} /> : <AttachmentPicker value={files} onChange={setFiles} allowAudio={h.type === 'speaking' || h.type === 'other'} />}
              {!locked && (
                <div className="row wrap">
                  <Button onClick={() => save(false)} loading={busy === 'draft'} icon="save">Save draft</Button>
                  <Button variant="primary" onClick={() => save(true)} loading={busy === 'submit'} icon="send">{status === 'submitted' ? 'Resubmit' : 'Submit'}</Button>
                </div>
              )}
            </div>
          </Card>
        </div>

        <Card title="Result" icon="star">
          {status === 'graded' ? (
            <div className="col">
              <div className="row gap-lg"><div><b style={{ fontSize: 34 }}>{s.score}</b><span className="muted"> / 100 pts</span></div>{s.band !== null && <div><b style={{ fontSize: 34 }}>{bandText(s.band)}</b><span className="muted"> band</span></div>}</div>
              {s.feedback ? <div className="callout"><b>Teacher feedback</b><p style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{s.feedback}</p></div> : null}
            </div>
          ) : status === 'submitted' ? <p className="muted">Your answer has been submitted. Wait for your teacher to grade it; points are added automatically.</p>
            : <p className="muted">Your teacher's grade will appear here after you submit. Submit on time for +10 points, or late for +5 points.</p>}
        </Card>
      </div>
    </div>
  );
}
