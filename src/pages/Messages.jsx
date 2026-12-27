import { useEffect, useRef, useState } from 'react';
import { Avatar, Button, PageLoader } from '../components/ui';
import { AttachmentList, AttachmentPicker } from '../components/homework/Attachments';
import { useAsync } from '../hooks/useAsync';
import { api } from '../lib/api';
import { fmtDateTime } from '../lib/format';
import { useToast } from '../context/ToastContext';

const keyOf = (t) => `${t.group_id}-${t.student_id || 'g'}`;

export default function Messages() {
  const { data, error } = useAsync(() => api.get('chat', 'threads'), [], { interval: 8000 });
  const [sel, setSel] = useState(null);
  if (!data) return error ? <div className="page"><p className="err">Could not load messages</p></div> : <div className="page"><PageLoader /></div>;
  return (
    <div className="page">
      <div className={`chat ${sel ? 'open' : ''}`}>
        <aside className="chat-list">
          <h2>Messages</h2>
          {!data.threads.length && <p className="muted">No chats yet. Create a group first.</p>}
          {data.threads.map((t) => (
            <button type="button" key={keyOf(t)} className={sel && keyOf(sel) === keyOf(t) ? 'active' : ''} onClick={() => setSel(t)}>
              <Avatar name={t.title} size="sm" />
              <span className="grow"><b>{t.title}</b><small>{t.preview || t.sub}</small></span>
            </button>
          ))}
        </aside>
        {sel ? <Thread key={keyOf(sel)} thread={sel} onBack={() => setSel(null)} /> : <p className="chat-empty muted">Choose a chat</p>}
      </div>
    </div>
  );
}

function Thread({ thread, onBack }) {
  const toast = useToast();
  const ids = { group_id: thread.group_id, ...(thread.student_id && { student_id: thread.student_id }) };
  const { data, reload } = useAsync(() => api.get('chat', 'list', ids), [thread.group_id, thread.student_id], { interval: 3000 });
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const end = useRef(null);
  const count = data?.messages.length;
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [count]);

  const send = async (e) => {
    e.preventDefault();
    if (busy || (!text.trim() && !files.length)) return;
    setBusy(true);
    try {
      await api.post('chat', 'send', { ...ids, body: text, attachments: files });
      setText(''); setFiles([]); await reload();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <section className="chat-thread">
      <header><button type="button" className="chat-back" onClick={onBack} aria-label="Back">‹</button><b>{thread.title}</b><span className="muted xs">{thread.sub}</span></header>
      <div className="chat-msgs">
        {!data ? <PageLoader /> : !count && <p className="muted center">No messages yet. Say hello!</p>}
        {data?.messages.map((m) => (
          <div key={m.id} className={`msg ${m.mine ? 'mine' : ''}`}>
            {!m.mine && <b className="small">{m.name}{m.teacher ? ' · Teacher' : ''}</b>}
            {m.body && <p>{m.body}</p>}
            <AttachmentList items={m.attachments} />
            <time>{fmtDateTime(m.at)}</time>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form onSubmit={send}>
        <AttachmentPicker value={files} onChange={setFiles} allowAudio />
        <div className="row gap-sm">
          <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message…" maxLength={2000} aria-label="Message" />
          <Button type="submit" variant="primary" icon="send" loading={busy} aria-label="Send" />
        </div>
      </form>
    </section>
  );
}
