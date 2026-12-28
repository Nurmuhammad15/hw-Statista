import { useEffect, useRef, useState } from 'react';
import { Button, Icon } from '../ui';
import { getToken } from '../../lib/session';
import { request } from '../../lib/api';
import { useToast } from '../../context/ToastContext';

const MAX_BYTES = 2.5 * 1024 * 1024;

const toBase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1]);
  r.onerror = reject;
  r.readAsDataURL(blob);
});

export async function uploadBlob(blob, name) {
  if (blob.size > MAX_BYTES) throw new Error('File is too large (max 2.5 MB)');
  const { file } = await request('files', 'upload', { method: 'POST', body: { name, mime: blob.type || 'application/octet-stream', data: await toBase64(blob) } });
  return file;
}

/** Himoyalangan faylni (Authorization bilan) yuklab, blob URL qaytaradi. */
function useAuthedBlob(url, enabled) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!enabled || !url) return undefined;
    let alive = true; let obj;
    fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } })
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((b) => { if (alive) { obj = URL.createObjectURL(b); setSrc(obj); } })
      .catch(() => {});
    return () => { alive = false; if (obj) URL.revokeObjectURL(obj); };
  }, [url, enabled]);
  return src;
}

const isInternal = (url) => typeof url === 'string' && url.startsWith('/api/files?');
const safeHref = (url) => (isInternal(url) || /^https:\/\//i.test(String(url || '')) ? url : '#');

export function AttachmentList({ items = [] }) {
  if (!items.length) return null;
  return (
    <div className="col gap-sm">
      {items.map((a, i) => (a.kind === 'audio' && isInternal(a.url)
        ? <AudioItem key={i} item={a} />
        : <FileItem key={i} item={a} />))}
    </div>
  );
}

function AudioItem({ item }) {
  const src = useAuthedBlob(item.url, true);
  return (
    <div className="attach"><Icon name="mic" size={18} /><span className="grow truncate">{item.name}</span>
      {src ? <audio controls src={src} preload="metadata" style={{ maxWidth: 240, height: 36 }} /> : <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />}
    </div>
  );
}

function FileItem({ item }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const open = async (e) => {
    if (!isInternal(item.url)) return; // tashqi havola — oddiy <a>
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch(item.url, { headers: { Authorization: `Bearer ${getToken()}` } });
      if (!r.ok) throw new Error();
      const url = URL.createObjectURL(await r.blob());
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch { toast.error('Could not open the file'); } finally { setBusy(false); }
  };
  return (
    <a className="attach" href={safeHref(item.url)} target="_blank" rel="noopener noreferrer" onClick={open}>
      <Icon name={item.kind === 'link' ? 'link' : 'file'} size={18} /><span className="grow truncate">{item.name}</span>
      {busy ? <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> : <Icon name="download" size={16} />}
    </a>
  );
}

/** Fayl yuklash / havola qo'shish / ovoz yozish (audio) — ustoz va o'quvchi uchun umumiy. */
export function AttachmentPicker({ value, onChange, allowAudio = false, max = 5 }) {
  const toast = useToast();
  const fileInput = useRef(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const rec = useRef({ mr: null, chunks: [], timer: null });
  const [secs, setSecs] = useState(0);

  const add = (a) => onChange([...value, a].slice(0, max));
  const remove = (i) => onChange(value.filter((_, k) => k !== i));

  const onFile = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    setBusy(true);
    try { const up = await uploadBlob(f, f.name); add({ name: up.name, url: up.url, kind: 'file' }); }
    catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  const addLink = () => {
    const url = window.prompt('Enter the link (https://…)');
    if (!url) return;
    if (!/^https:\/\//i.test(url)) { toast.error('The link must start with https://'); return; }
    add({ name: url.replace(/^https:\/\//i, '').slice(0, 60), url, kind: 'link' });
  };

  const startRec = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      rec.current = { mr, chunks: [], timer: null };
      mr.ondataavailable = (e) => e.data.size && rec.current.chunks.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(rec.current.timer);
        const blob = new Blob(rec.current.chunks, { type: mr.mimeType || 'audio/webm' });
        setBusy(true);
        try { const up = await uploadBlob(blob, `Voice answer ${new Date().toLocaleTimeString('en-GB').slice(0, 5)}.webm`); add({ name: up.name, url: up.url, kind: 'audio' }); }
        catch (err) { toast.error(err.message); } finally { setBusy(false); }
      };
      mr.start(1000);
      setSecs(0); setRecording(true);
      rec.current.timer = setInterval(() => setSecs((s) => { if (s >= 600) { mr.stop(); setRecording(false); } return s + 1; }), 1000);
    } catch { toast.error('Microphone access was denied'); }
  };
  const stopRec = () => { rec.current.mr?.stop(); setRecording(false); };
  useEffect(() => () => { clearInterval(rec.current.timer); if (rec.current.mr?.state === 'recording') rec.current.mr.stop(); }, []);

  return (
    <div className="col gap-sm">
      {value.map((a, i) => (
        <div key={i} className="attach"><Icon name={a.kind === 'audio' ? 'mic' : a.kind === 'link' ? 'link' : 'file'} size={18} /><span className="grow truncate">{a.name}</span>
          <Button size="sm" variant="ghost" icon="x" onClick={() => remove(i)} aria-label="Remove" />
        </div>
      ))}
      {value.length < max && (
        <div className="row wrap gap-sm">
          <input ref={fileInput} type="file" hidden onChange={onFile} accept="audio/*,image/*,application/pdf" />
          <Button size="sm" icon="upload" loading={busy} onClick={() => fileInput.current.click()}>File</Button>
          <Button size="sm" icon="link" onClick={addLink}>Link</Button>
          {allowAudio && (recording
            ? <Button size="sm" variant="danger" icon="stop" onClick={stopRec}>Stop · {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</Button>
            : <Button size="sm" icon="mic" onClick={startRec}>Record audio</Button>)}
        </div>
      )}
    </div>
  );
}
