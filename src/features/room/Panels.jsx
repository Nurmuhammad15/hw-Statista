import { useEffect, useRef, useState } from 'react';
import { Avatar, Button, Icon } from '../../components/ui';

export function ParticipantsPanel({ role, tiles, onKick, onPresenter }) {
  return (
    <div className="side-section">
      <div className="side-head"><Icon name="users" size={18} /><b>Participants ({tiles.length})</b></div>
      <div className="plist">
        {tiles.map((t) => (
          <div key={t.id} className="prow">
            <Avatar name={t.name} size="sm" />
            <div className="grow truncate"><span className="pname">{t.local ? `${t.name} (you)` : t.name}</span>{t.role === 'teacher' && <Icon name="crown" size={14} style={{ color: '#f5b83d', marginLeft: 6 }} />}{t.presenter && t.role !== 'teacher' && <span className="badge purple" style={{ marginLeft: 6 }}>board</span>}</div>
            <Icon name={t.micOn ? 'mic' : 'micOff'} size={16} style={{ color: t.micOn ? '#34d399' : '#f87171' }} />
            {role === 'teacher' && t.role === 'student' && !t.local && (
              <>
                <button type="button" className="mini" title={t.presenter ? 'Remove board access' : 'Allow drawing on the board'} aria-label="Board access" onClick={() => onPresenter(t.id, !t.presenter)}><Icon name="pen" size={15} style={{ color: t.presenter ? '#a78bfa' : undefined }} /></button>
                <button type="button" className="mini" title="Remove from lesson" aria-label="Remove" onClick={() => window.confirm(`Remove ${t.name} from the lesson?`) && onKick(t.id)}><Icon name="userX" size={15} /></button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChatPanel({ chat, onSend, onClose }) {
  const [text, setText] = useState('');
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [chat.length]);
  const submit = (e) => { e.preventDefault(); onSend(text); setText(''); };
  return (
    <div className="side-section chat">
      <div className="side-head"><Icon name="message" size={18} /><b>Chat</b>{onClose && <button type="button" className="mini" onClick={onClose} aria-label="Close"><Icon name="x" size={16} /></button>}</div>
      <div className="msgs" aria-live="polite">
        {!chat.length && <p className="xs" style={{ opacity: .6, textAlign: 'center', marginTop: 20 }}>No messages yet</p>}
        {chat.map((m) => (
          <div key={m.id} className={`msg ${m.me ? 'me' : ''}`}>
            <div className="msg-meta"><b>{m.me ? 'You' : m.from}</b>{m.role === 'teacher' && <Icon name="crown" size={11} style={{ color: '#f5b83d' }} />}<span>{new Date(m.ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span></div>
            <div className="bubble">{m.text}</div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="chat-form" onSubmit={submit}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message…" maxLength={500} aria-label="Message" />
        <Button type="submit" variant="primary" icon="send" disabled={!text.trim()} aria-label="Send" />
      </form>
    </div>
  );
}
