import { useEffect, useRef, useState } from 'react';
import { Avatar, Icon } from '../../components/ui';

function useStream(ref, stream) {
  useEffect(() => { if (ref.current && ref.current.srcObject !== stream) {
    ref.current.srcObject = stream || null;
    // Telefon ovozli videoni bosishsiz ijro etmasligi mumkin — birinchi bosishda qayta urinamiz.
    const el = ref.current;
    el.play?.()?.catch(() => document.addEventListener('pointerdown', () => el.play().catch(() => {}), { once: true }));
  } }, [ref, stream]);
}

/** Bitta ishtirokchi plitkasi. <video> har doim DOM'da — kamera o'chiq bo'lsa ham audio eshitiladi. */
export function VideoTile({ name, stream, camOn, micOn, speaking, local, role, size = 'sm', screen }) {
  const ref = useRef(null);
  const tileRef = useRef(null);
  const [full, setFull] = useState(false);
  useStream(ref, stream);
  useEffect(() => {
    const h = () => setFull(document.fullscreenElement === tileRef.current);
    document.addEventListener('fullscreenchange', h);
    return () => document.removeEventListener('fullscreenchange', h);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement === tileRef.current) document.exitFullscreen?.();
    else tileRef.current?.requestFullscreen?.().catch(() => {});
  };
  const showVideo = camOn || screen;
  return (
    <div ref={tileRef} className={`tile ${size} ${speaking ? 'speaking' : ''} ${role === 'teacher' ? 'is-teacher' : ''}`}>
      <video ref={ref} autoPlay playsInline muted={!!local} className={showVideo ? '' : 'video-hidden'} style={local && !screen ? { transform: 'scaleX(-1)' } : undefined} />
      {!showVideo && <div className="tile-avatar"><Avatar name={name} size={size === 'lg' ? 'lg' : ''} /></div>}
      <div className="tile-label"><Icon name={micOn ? 'mic' : 'micOff'} size={13} style={{ color: micOn ? '#6ee7b7' : '#fca5a5' }} /><span className="truncate">{local ? `${name} (you)` : name}</span></div>
      <button type="button" className="tile-fs" onClick={toggleFull} title={full ? 'Exit full screen' : 'Full screen'} aria-label={full ? 'Exit full screen' : 'Full screen'}><Icon name={full ? 'compress' : 'expand'} size={18} /></button>
    </div>
  );
}

export function ScreenStage({ stream, name, local }) {
  const ref = useRef(null);
  useStream(ref, stream);
  return (
    <div className="screen-stage">
      <video ref={ref} autoPlay playsInline muted /> {/* ovoz ishtirokchi plitkasidan chiqadi */}
      <span className="board-badge"><Icon name="monitor" size={14} />{local ? 'You are sharing your screen' : `${name} is sharing their screen`}</span>
    </div>
  );
}

/** tiles: [{ id, name, role, stream, camOn, micOn, speaking, local, screenOn }] */
export function TileStrip({ tiles }) {
  return <div className="strip">{tiles.map((t) => <VideoTile key={t.id} {...t} stream={t.local ? t.stream : t.stream} screen={false} />)}</div>;
}

export function Gallery({ tiles }) {
  return <div className="gallery" data-n={Math.min(tiles.length, 9)}>{tiles.map((t) => <VideoTile key={t.id} {...t} size="lg" />)}</div>;
}
