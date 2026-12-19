import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, Field, Icon, PageLoader } from '../../components/ui';
import Whiteboard from './Whiteboard';
import PdfPanel from './PdfPanel';
import { Gallery, ScreenStage, TileStrip } from './VideoGrid';
import { ChatPanel, ParticipantsPanel } from './Panels';
import { RoomEngine } from './engine/RoomEngine';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ApiError, request } from '../../lib/api';

const homePath = (role) => (role === 'teacher' ? '/teacher/lessons' : '/app');

/** Xonaga kirish bosqichlari: tekshiruv (guruh a'zoligi serverda) -> kutish/parol -> tayyor -> xona. */
export default function LiveRoom() {
  const { lessonId } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [phase, setPhase] = useState('entering'); // entering | password | waiting | ready | error
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [engine, setEngine] = useState(null);
  const retry = useRef(null);

  const enter = useCallback(async (pw) => {
    setPhase((p) => (p === 'waiting' ? p : 'entering'));
    try {
      const r = await request('lessons', 'enter', { method: 'POST', body: { lesson_id: lessonId, password: pw } });
      setInfo(r); setPhase('ready');
    } catch (e) {
      if (e.data?.needPassword) { setError(e.status === 401 && pw ? e.message : ''); setPhase('password'); return; }
      if (e.status === 409) { setPhase('waiting'); retry.current = setTimeout(() => enter(pw), 5000); return; }
      setError(e instanceof ApiError ? e.message : 'Xatolik'); setPhase('error');
    }
  }, [lessonId]);

  useEffect(() => { enter(''); return () => clearTimeout(retry.current); }, [enter]);
  useEffect(() => () => engine?.dispose({ leave: true }), [engine]);

  const join = () => setEngine(new RoomEngine({ token: info.room, role: info.role, name: info.name, lessonId }));
  const back = () => nav(homePath(user.role), { replace: true });

  if (engine) return <RoomView engine={engine} info={info} onExit={back} />;

  return (
    <div className="room-gate">
      <div className="card gate-card">
        {phase === 'entering' && <PageLoader />}
        {phase === 'waiting' && (<><span className="join-ico"><Icon name="clock" size={32} /></span><h2>Ustoz darsni boshlashini kutyapmiz…</h2><p className="muted">Dars boshlanishi bilan avtomatik kirasiz.</p><div className="spinner" /><Button onClick={back}>Orqaga</Button></>)}
        {phase === 'password' && (
          <form className="col gap-lg" onSubmit={(e) => { e.preventDefault(); enter(password); }}>
            <span className="join-ico" style={{ alignSelf: 'center' }}><Icon name="lock" size={30} /></span>
            <h2 className="center">Dars paroli</h2>
            <Field label="Parol" error={error}>{(id) => <input id={id} className="input" type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
            <Button type="submit" variant="primary" block>Davom etish</Button><Button type="button" block onClick={back}>Orqaga</Button>
          </form>
        )}
        {phase === 'error' && (<><span className="join-ico" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}><Icon name="x" size={32} /></span><h2>Darsga kirib bo'lmadi</h2><p className="muted">{error}</p><Button variant="primary" onClick={back}>Orqaga</Button></>)}
        {phase === 'ready' && (
          <>
            <Badge color={info.lesson.status === 'live' ? 'live' : 'gray'}>{info.lesson.status === 'live' ? 'LIVE' : 'Tayyor'}</Badge>
            <h2>{info.lesson.title}</h2>
            <p className="muted">{info.lesson.groupLabel} · {info.lesson.durationMin} daqiqa</p>
            <p className="small muted">Davom etganda brauzer kamera va mikrofonga ruxsat so'raydi.</p>
            <Button variant="primary" size="lg" block onClick={join}><Icon name="video" size={20} />{info.role === 'teacher' ? 'Darsni boshlash' : "Darsga qo'shilish"}</Button>
            <Button block onClick={back}>Bekor qilish</Button>
          </>
        )}
      </div>
    </div>
  );
}

function useElapsed(since) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  const h = Math.floor(s / 3600); const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0'); const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${m}:${sec}` : `${m}:${sec}`;
}

function RoomView({ engine, info, onExit }) {
  const snap = useSyncExternalStore(engine.subscribe, engine.getSnapshot);
  const toast = useToast();
  const isTeacher = info.role === 'teacher';
  const board = useRef(null);
  const [view, setView] = useState('board'); // board | gallery
  const viewRef = useRef('board');
  const [sheet, setSheet] = useState(null);  // mobil: 'people' | 'chat' | 'pdf'
  const [menu, setMenu] = useState(false);
  const elapsed = useElapsed(info.lesson.startedAt ? new Date(info.lesson.startedAt).getTime() : Date.now());

  useEffect(() => { engine.start(); }, [engine]);
  useEffect(() => {
    const h = () => engine.leaveBeacon();
    window.addEventListener('pagehide', h);
    return () => window.removeEventListener('pagehide', h);
  }, [engine]);

  // Ustozning "ko'rinish" tanlovi hammaga yetkaziladi.
  useEffect(() => engine.onData((peer, msg) => {
    if (msg.t === 'view' && peer.role === 'teacher') { viewRef.current = msg.view; setView(msg.view); }
    if (msg.t === 'peer-open' && isTeacher) engine.send({ t: 'view', view: viewRef.current }, peer.id);
  }), [engine, isTeacher]);

  const changeView = (v) => { viewRef.current = v; setView(v); engine.send({ t: 'view', view: v }); };

  const meInfo = snap.participants.find((p) => p.peerId === snap.peerId);
  const canDraw = isTeacher || !!meInfo?.presenter;

  const tiles = useMemo(() => {
    const local = { id: 'local', name: snap.name, role: snap.role, stream: snap.local.stream, camOn: snap.local.camOn, micOn: snap.local.micOn, speaking: snap.local.speaking, local: true };
    const rest = snap.peers.map((p) => ({ id: p.id, name: p.name, role: p.role, presenter: p.presenter, stream: p.stream, camOn: p.camOn, micOn: p.micOn, speaking: p.speaking }));
    return [local, ...rest].sort((a, b) => (a.role === 'teacher' ? 0 : 1) - (b.role === 'teacher' ? 0 : 1));
  }, [snap]);
  const peopleTiles = tiles.map((t) => ({ ...t, presenter: t.local ? canDraw && !isTeacher : t.presenter }));

  const sharer = snap.local.screenOn ? { stream: snap.local.screenStream, name: snap.name, local: true } : snap.peers.find((p) => p.screenOn);

  const teacherApi = (action, body) => engine.api(action, body).catch((e) => toast.error(e.message));
  const end = async () => {
    if (!window.confirm('Darsni hamma uchun tugatasizmi?')) return;
    await engine.leave(true); onExit();
  };
  const leave = async () => { await engine.leave(false); onExit(); };

  if (snap.status === 'kicked' || snap.status === 'closed' || snap.status === 'error') {
    const t = { kicked: ['userX', 'Ustoz sizni darsdan chiqardi', ''], closed: ['check', 'Dars yakunlandi', 'Qatnashganingiz uchun rahmat!'], error: ['x', 'Ulanib bo\'lmadi', snap.error] }[snap.status];
    return (
      <div className="room-gate"><div className="card gate-card"><span className="join-ico"><Icon name={t[0]} size={32} /></span><h2>{t[1]}</h2><p className="muted">{t[2]}</p><Button variant="primary" onClick={onExit}>Bosh sahifaga</Button></div></div>
    );
  }

  const canShare = typeof navigator.mediaDevices?.getDisplayMedia === 'function';

  return (
    <div className="room" data-sheet={sheet || ''}>
      <header className="room-top">
        <span className="brand-mini"><Icon name="grad" size={26} />Statista</span>
        <Badge color="live">LIVE</Badge>
        <b className="truncate room-title">{info.lesson.title}</b>
        <span className="chip-dark"><Icon name="clock" size={15} />{elapsed}</span>
        <span className="chip-dark hide-sm"><Icon name="users" size={15} />{info.lesson.groupLabel}</span>
        <div className="grow" />
        {snap.status === 'connecting' && <span className="chip-dark">Ulanmoqda…</span>}
        {isTeacher ? <Button variant="danger" size="sm" icon="stop" onClick={end}>Darsni tugatish</Button> : <Button variant="danger" size="sm" icon="logout" onClick={leave}>Chiqish</Button>}
      </header>

      {snap.local.mediaIssue && <div className="room-warn"><Icon name="info" size={16} />{snap.local.mediaIssue}</div>}

      <div className={`strip-wrap ${view === 'gallery' ? 'gone' : ''}`}><TileStrip tiles={tiles} /></div>

      <main className="room-main">
        {isTeacher && <aside className="room-left"><PdfPanel onPlace={(c) => { board.current?.addImage(c); changeView('board'); }} /></aside>}

        <section className="room-stage">
          <Whiteboard ref={board} room={engine} canDraw={canDraw} hidden={!!sharer || view === 'gallery'} />
          {sharer && <ScreenStage stream={sharer.stream} name={sharer.name} local={sharer.local} />}
          {!sharer && view === 'gallery' && <Gallery tiles={tiles} />}
        </section>

        <aside className="room-side">
          <div className="side-tab-people"><ParticipantsPanel role={info.role} tiles={peopleTiles}
            onKick={(id) => teacherApi('kick', { peer_id: id })} onPresenter={(id, on) => teacherApi('presenter', { peer_id: id, on })} /></div>
          <div className="side-tab-chat"><ChatPanel chat={snap.chat} onSend={(t) => engine.sendChat(t)} onClose={() => setSheet(null)} /></div>
        </aside>
      </main>

      <footer className="room-controls">
        <div className="ctrl-group">
          <button type="button" className={`ctrl ${snap.local.micOn ? '' : 'off'}`} disabled={!snap.local.hasMic} onClick={() => engine.toggleMic()}><Icon name={snap.local.micOn ? 'mic' : 'micOff'} size={22} /><span>{snap.local.micOn ? 'Mikrofon' : 'Yoqish'}</span></button>
          <button type="button" className={`ctrl ${snap.local.camOn ? '' : 'off'}`} onClick={() => engine.toggleCam()}><Icon name={snap.local.camOn ? 'camera' : 'cameraOff'} size={22} /><span>{snap.local.camOn ? 'Kamera' : 'Kamera'}</span></button>
          {canShare && <button type="button" className={`ctrl ${snap.local.screenOn ? 'active' : ''}`} onClick={() => engine.toggleScreen()}><Icon name="monitor" size={22} /><span>Ekran</span></button>}
        </div>
        <div className="ctrl-group">
          {isTeacher && <button type="button" className={`ctrl ${view === 'board' ? 'active' : ''}`} onClick={() => changeView(view === 'board' ? 'gallery' : 'board')}><Icon name={view === 'board' ? 'pen' : 'users'} size={22} /><span>{view === 'board' ? 'Doska' : 'Video'}</span></button>}
          <button type="button" className={`ctrl mobile-only ${sheet === 'people' ? 'active' : ''}`} onClick={() => setSheet(sheet === 'people' ? null : 'people')}><Icon name="users" size={22} /><span>Odamlar</span></button>
          <button type="button" className={`ctrl mobile-only ${sheet === 'chat' ? 'active' : ''}`} onClick={() => setSheet(sheet === 'chat' ? null : 'chat')}><Icon name="message" size={22} /><span>Chat</span></button>
          {isTeacher && <button type="button" className={`ctrl mobile-only ${sheet === 'pdf' ? 'active' : ''}`} onClick={() => setSheet(sheet === 'pdf' ? null : 'pdf')}><Icon name="book" size={22} /><span>PDF</span></button>}
          <div style={{ position: 'relative' }}>
            <button type="button" className="ctrl" onClick={() => setMenu((m) => !m)}><Icon name="more" size={22} /><span>Yana</span></button>
            {menu && (
              <div className="room-menu" onClick={() => setMenu(false)}>
                <button type="button" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}><Icon name="expand" size={18} />To'liq ekran</button>
                {canDraw && <button type="button" onClick={() => { const a = document.createElement('a'); a.href = board.current.exportPng(); a.download = `doska-${Date.now()}.png`; a.click(); }}><Icon name="download" size={18} />Doskani saqlash</button>}
              </div>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
