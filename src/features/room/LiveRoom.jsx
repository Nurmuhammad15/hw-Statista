import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, Field, Icon, PageLoader, PasswordInput } from '../../components/ui';
import Whiteboard from './Whiteboard';
import PdfTools from './PdfTools';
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
  const [phase, setPhase] = useState('entering'); // entering | password | waiting | ready | ended | error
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
      setError(e instanceof ApiError ? e.message : 'Error'); setPhase(e.status === 410 ? 'ended' : 'error');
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
        {phase === 'waiting' && (<><span className="join-ico"><Icon name="clock" size={32} /></span><h2>Waiting for the teacher to start the lesson…</h2><p className="muted">You'll join automatically as soon as the lesson starts.</p><div className="spinner" /><Button onClick={back}>Back</Button></>)}
        {phase === 'password' && (
          <form className="col gap-lg" onSubmit={(e) => { e.preventDefault(); enter(password); }}>
            <span className="join-ico" style={{ alignSelf: 'center' }}><Icon name="lock" size={30} /></span>
            <h2 className="center">Lesson password</h2>
            <Field label="Password" error={error}>{(id) => <PasswordInput id={id} className="input" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
            <Button type="submit" variant="primary" block>Continue</Button><Button type="button" block onClick={back}>Back</Button>
          </form>
        )}
        {phase === 'ended' && (<><span className="join-ico"><Icon name="check" size={32} /></span><h2>This lesson has ended</h2><p className="muted">You can't join it anymore. New lessons will appear on your lessons page.</p><Button variant="primary" block onClick={back}>Back to lessons</Button></>)}
        {phase === 'error' && (<><span className="join-ico" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}><Icon name="x" size={32} /></span><h2>Could not join the lesson</h2><p className="muted">{error}</p><Button variant="primary" onClick={back}>Back</Button></>)}
        {phase === 'ready' && (
          <>
            <Badge color={info.lesson.status === 'live' ? 'live' : 'gray'}>{info.lesson.status === 'live' ? 'LIVE' : 'Ready'}</Badge>
            <h2>{info.lesson.title}</h2>
            <p className="muted">{info.lesson.groupLabel} · {info.lesson.durationMin} min</p>
            <p className="small muted">Your browser will ask for camera and microphone access when you continue.</p>
            <Button variant="primary" size="lg" block onClick={join}><Icon name="video" size={20} />{info.role === 'teacher' ? 'Start lesson' : 'Join lesson'}</Button>
            <Button block onClick={back}>Cancel</Button>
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

function useMediaQuery(query) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const h = () => setMatch(mq.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, [query]);
  return match;
}

/** Header of a room panel: minimize (–) and full screen (F11-style) buttons. A minimized panel becomes a slim rail. */
function PanelBar({ title, icon, min, full, onMin, onFull }) {
  return (
    <div className="panel-bar">
      {!min && <span className="panel-title"><Icon name={icon} size={18} />{title}</span>}
      <div className="panel-actions">
        {!min && <button type="button" className="pbtn" onClick={onFull} title={full ? 'Exit full screen' : 'Full screen'} aria-label={full ? `Exit full screen: ${title}` : `Full screen: ${title}`}><Icon name={full ? 'compress' : 'expand'} size={20} /></button>}
        <button type="button" className="pbtn" onClick={onMin} title={min ? `Show ${title}` : `Minimize ${title}`} aria-label={min ? `Show ${title}` : `Minimize ${title}`}><Icon name={min ? 'plus' : 'minus'} size={20} /></button>
      </div>
      {min && <span className="rail-title">{title}</span>}
    </div>
  );
}

function RoomView({ engine, info, onExit }) {
  const snap = useSyncExternalStore(engine.subscribe, engine.getSnapshot);
  const toast = useToast();
  const isTeacher = info.role === 'teacher';
  const board = useRef(null);
  const stageRef = useRef(null);
  const sideRef = useRef(null);
  const [view, setView] = useState('board'); // board | gallery
  const viewRef = useRef('board');
  const [sheet, setSheet] = useState(null);  // mobil: 'people' | 'chat'
  const [menu, setMenu] = useState(false);
  const [min, setMin] = useState({ stage: false, side: false });
  const [fsKey, setFsKey] = useState(null);  // which panel is full screen: 'stage' | 'side' | 'room' | null
  const narrow = useMediaQuery('(max-width: 860px)');
  const elapsed = useElapsed(info.lesson.startedAt ? new Date(info.lesson.startedAt).getTime() : Date.now());

  const toggleMin = (key) => setMin((m) => ({ ...m, [key]: !m[key] }));
  const toggleFullPanel = (ref) => {
    if (document.fullscreenElement === ref.current) document.exitFullscreen?.();
    else ref.current?.requestFullscreen?.().catch(() => {});
  };
  const toggleRoomFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);

  useEffect(() => {
    const onChange = () => {
      const el = document.fullscreenElement;
      if (!el) setFsKey(null);
      else if (el === stageRef.current) setFsKey('stage');
      else if (el === sideRef.current) setFsKey('side');
      else setFsKey('room');
    };
    // F11 switches the whole lesson to full screen (and back) instead of the browser's own full screen.
    const onKey = (e) => { if (e.key === 'F11') { e.preventDefault(); toggleRoomFullscreen(); } };
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('fullscreenchange', onChange); window.removeEventListener('keydown', onKey); };
  }, [toggleRoomFullscreen]);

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

  // Yangi chat xabari ekranda bildirishnoma bo'lib chiqadi.
  const last = snap.chat[snap.chat.length - 1];
  useEffect(() => {
    if (last && !last.me) toast.success(`${last.from}: ${last.text.slice(0, 80)}`);
  }, [last?.id]); // eslint-disable-line react-hooks/exhaustive-deps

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
    if (!window.confirm('End the lesson for everyone?')) return;
    await engine.leave(true); onExit();
  };
  const leave = async () => { await engine.leave(false); onExit(); };

  if (snap.status === 'kicked' || snap.status === 'closed' || snap.status === 'error') {
    const t = { kicked: ['userX', 'The teacher removed you from the lesson', ''], closed: ['check', 'The lesson has ended', 'Thanks for taking part!'], error: ['x', 'Could not connect', snap.error] }[snap.status];
    return (
      <div className="room-gate"><div className="card gate-card"><span className="join-ico"><Icon name={t[0]} size={32} /></span><h2>{t[1]}</h2><p className="muted">{t[2]}</p><Button variant="primary" onClick={onExit}>Back to home</Button></div></div>
    );
  }

  const canShare = typeof navigator.mediaDevices?.getDisplayMedia === 'function';

  const RAIL = '48px';
  const flexCol = 'minmax(0, 1fr)';
  // A minimized panel shrinks to a rail; if the board itself is minimized, the other open panels share its space.
  const cols = [
    min.stage ? RAIL : flexCol,
    min.side ? RAIL : min.stage ? flexCol : 'clamp(270px, 24vw, 340px)',
  ].join(' ');

  const strip = <div className={`strip-wrap ${view === 'gallery' ? 'gone' : ''}`}><TileStrip tiles={tiles} /></div>;

  return (
    <div className="room" data-sheet={sheet || ''}>
      <header className="room-top">
        <span className="brand-mini"><Icon name="grad" size={26} />Statista</span>
        <Badge color="live">LIVE</Badge>
        <div className="grow" />
        {snap.peers.some((p) => p.stuck) && <span className="chip-dark" role="status">Video can’t connect on this network</span>}
        {snap.status === 'connecting' && <span className="chip-dark">Connecting…</span>}
        <b className="truncate room-title">{info.lesson.title}</b>
        <span className="chip-dark"><Icon name="clock" size={15} />{elapsed}</span>
        <span className="chip-dark hide-sm"><Icon name="users" size={15} />{info.lesson.groupLabel}</span>
      </header>

      {snap.local.mediaIssue && <div className="room-warn"><Icon name="info" size={16} />{snap.local.mediaIssue}</div>}

      {narrow && strip}

      <main className="room-main" style={{ '--cols': cols }}>
        <section ref={stageRef} className={`room-stage panel ${min.stage ? 'min' : ''}`}>
          <PanelBar title={view === 'gallery' && !sharer ? 'Video' : 'Board'} icon={view === 'gallery' && !sharer ? 'users' : 'pen'} min={min.stage} full={fsKey === 'stage'} onMin={() => toggleMin('stage')} onFull={() => toggleFullPanel(stageRef)} />
          <div className="panel-body">
            <Whiteboard ref={board} room={engine} canDraw={canDraw} hidden={!!sharer || view === 'gallery'}
              tools={isTeacher && <PdfTools onPlace={(c) => { board.current?.addImage(c); changeView('board'); }} />} />
            {sharer && <ScreenStage stream={sharer.stream} name={sharer.name} local={sharer.local} />}
            {!sharer && view === 'gallery' && <Gallery tiles={tiles} />}
          </div>
        </section>

        <aside ref={sideRef} className={`room-side panel ${min.side ? 'min' : ''}`}>
          <PanelBar title="People & chat" icon="users" min={min.side} full={fsKey === 'side'} onMin={() => toggleMin('side')} onFull={() => toggleFullPanel(sideRef)} />
          <div className="panel-body">
            {!narrow && strip}
            <div className="side-tab-people"><ParticipantsPanel role={info.role} tiles={peopleTiles}
              onKick={(id) => teacherApi('kick', { peer_id: id })} onPresenter={(id, on) => teacherApi('presenter', { peer_id: id, on })} /></div>
            <div className="side-tab-chat"><ChatPanel chat={snap.chat} onSend={(t) => engine.sendChat(t)} onClose={() => setSheet(null)} /></div>
          </div>
        </aside>
      </main>

      <footer className="room-controls">
        <div className="ctrl-group">
          <button type="button" className={`ctrl ${snap.local.micOn ? '' : 'off'}`} disabled={!snap.local.hasMic} onClick={() => engine.toggleMic()}><Icon name={snap.local.micOn ? 'mic' : 'micOff'} size={22} /><span>{snap.local.micOn ? 'Mute' : 'Unmute'}</span></button>
          <button type="button" className={`ctrl ${snap.local.camOn ? '' : 'off'}`} onClick={() => engine.toggleCam()}><Icon name={snap.local.camOn ? 'camera' : 'cameraOff'} size={22} /><span>Camera</span></button>
          {canShare && <button type="button" className={`ctrl ${snap.local.screenOn ? 'active' : ''}`} onClick={() => engine.toggleScreen()}><Icon name="monitor" size={22} /><span>Screen</span></button>}
        </div>
        <div className="ctrl-group">
          {isTeacher && <button type="button" className={`ctrl ${view === 'board' ? 'active' : ''}`} onClick={() => changeView(view === 'board' ? 'gallery' : 'board')}><Icon name={view === 'board' ? 'pen' : 'users'} size={22} /><span>{view === 'board' ? 'Board' : 'Video'}</span></button>}
          <button type="button" className={`ctrl mobile-only ${sheet === 'people' ? 'active' : ''}`} onClick={() => setSheet(sheet === 'people' ? null : 'people')}><Icon name="users" size={22} /><span>People</span></button>
          <button type="button" className={`ctrl mobile-only ${sheet === 'chat' ? 'active' : ''}`} onClick={() => setSheet(sheet === 'chat' ? null : 'chat')}><Icon name="message" size={22} /><span>Chat</span></button>
          <button type="button" className="ctrl-end" onClick={isTeacher ? end : leave} title={isTeacher ? 'End lesson' : 'Leave'} aria-label={isTeacher ? 'End lesson' : 'Leave'}><Icon name={isTeacher ? 'stop' : 'logout'} size={24} /></button>
        </div>
        <div className="ctrl-more">
          <button type="button" className="ctrl" onClick={() => setMenu((m) => !m)}><Icon name="more" size={22} /><span>More</span></button>
          {menu && (
            <div className="room-menu" onClick={() => setMenu(false)}>
              <button type="button" onClick={toggleRoomFullscreen}><Icon name="expand" size={18} />Fullscreen (F11)</button>
              {canDraw && <button type="button" onClick={() => { const a = document.createElement('a'); a.href = board.current.exportPng(); a.download = `board-${Date.now()}.png`; a.click(); }}><Icon name="download" size={18} />Save board</button>}
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
