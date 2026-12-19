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
      toast.success(submit ? 'Topshirildi! +ball qo\'shildi' : 'Qoralama saqlandi');
      reload();
    } catch (e) { toast.error(e.message); } finally { setBusy(''); }
  };

  return (
    <div className="page">
      <Link to="/app/homework" className="link"><Icon name="arrowLeft" size={15} />Uy vazifalariga qaytish</Link>
      <div className="page-head">
        <div><h1>{h.title}</h1><p className="row gap-sm wrap"><Badge color="purple">{HW_TYPE_LABEL[h.type]}</Badge><span>Muddat: <b style={due.late && status !== 'submitted' && status !== 'graded' ? { color: 'var(--danger)' } : undefined}>{due.label}</b></span></p></div>
        <HwStatusBadge status={status} />
      </div>

      <div className="grid dash-s">
        <div className="col gap-lg">
          <Card title="Topshiriq" icon="clipboard">
            <p style={{ whiteSpace: 'pre-wrap' }}>{h.details || <span className="muted">Qo'shimcha izoh yo'q.</span>}</p>
            {h.attachments.length > 0 && <div className="mt"><AttachmentList items={h.attachments} /></div>}
          </Card>

          <Card title="Sizning javobingiz" icon="edit" action={<span className="muted small">{words} so'z</span>}>
            <div className="col">
              <textarea className="textarea" style={{ minHeight: 220 }} value={text} onChange={(e) => setText(e.target.value)} disabled={locked}
                placeholder={h.type === 'speaking' ? "Javob matni yoki izoh (ovozli javobni pastdan yozing)…" : 'Javobingizni shu yerga yozing…'} maxLength={20000} />
              {locked ? <AttachmentList items={files} /> : <AttachmentPicker value={files} onChange={setFiles} allowAudio={h.type === 'speaking' || h.type === 'other'} />}
              {!locked && (
                <div className="row wrap">
                  <Button onClick={() => save(false)} loading={busy === 'draft'} icon="save">Qoralamani saqlash</Button>
                  <Button variant="primary" onClick={() => save(true)} loading={busy === 'submit'} icon="send">{status === 'submitted' ? 'Qayta topshirish' : 'Topshirish'}</Button>
                </div>
              )}
            </div>
          </Card>
        </div>

        <Card title="Natija" icon="star">
          {status === 'graded' ? (
            <div className="col">
              <div className="row gap-lg"><div><b style={{ fontSize: 34 }}>{s.score}</b><span className="muted"> / 100 ball</span></div>{s.band !== null && <div><b style={{ fontSize: 34 }}>{bandText(s.band)}</b><span className="muted"> band</span></div>}</div>
              {s.feedback ? <div className="callout"><b>Ustoz izohi</b><p style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{s.feedback}</p></div> : null}
            </div>
          ) : status === 'submitted' ? <p className="muted">Javobingiz topshirildi. Ustoz baholashini kuting — ball avtomatik qo'shiladi.</p>
            : <p className="muted">Topshirgach bu yerda ustoz bahosi ko'rinadi. Muddatida topshirsangiz +10, kechiksangiz +5 ball.</p>}
        </Card>
      </div>
    </div>
  );
}
