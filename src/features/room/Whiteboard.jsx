import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Icon } from '../../components/ui';
import { BOARD_H, BOARD_SCALE, BOARD_W, WhiteboardEngine } from './engine/whiteboard';

const COLORS = ['#1d4ed8', '#111827', '#dc2626', '#16a34a', '#f59e0b', '#7c3aed', '#ffffff'];
const BGS = [['#ffffff', 'White'], ['#f2f7ff', 'Blue'], ['#fff8e6', 'Cream'], ['#10203f', 'Dark']];
const TOOLS = [['pen', 'pen', 'Pen'], ['eraser', 'eraser', 'Eraser'], ['line', 'line', 'Line'], ['arrow', 'arrow', 'Arrow'], ['rect', 'square', 'Rectangle'], ['circle', 'circle', 'Circle'], ['text', 'text', 'Text']];

/**
 * Doska. canDraw=false bo'lsa faqat ko'rish rejimi (o'quvchi).
 * Tashqariga: addImage(canvas|img), exportPng(), isEmpty(), sendSnapshotTo(peerId).
 */
const Whiteboard = forwardRef(function Whiteboard({ room, canDraw, hidden, tools }, ref) {
  const canvasRef = useRef(null);
  const overlayRef = useRef(null);
  const wrapRef = useRef(null);
  const engineRef = useRef(null);
  const canDrawRef = useRef(canDraw);
  canDrawRef.current = canDraw;
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState('#1d4ed8');
  const [size, setSize] = useState(4);
  const [bg, setBg] = useState('#ffffff');
  const [hist, setHist] = useState({ canUndo: false, canRedo: false });
  const [textAt, setTextAt] = useState(null);

  if (!engineRef.current) engineRef.current = new WhiteboardEngine({ onOp: (op) => room.send({ t: 'wb', op }), onHistory: setHist });
  const eng = engineRef.current;

  useEffect(() => { eng.attach(canvasRef.current, overlayRef.current); }, [eng]);
  useEffect(() => { eng.tool = tool; eng.color = color; eng.size = size; }, [eng, tool, color, size]);

  // Masofaviy amallar: faqat ustoz yoki ustoz ruxsat bergan o'quvchidan qabul qilinadi.
  const queue = useRef(Promise.resolve());
  useEffect(() => room.onData((peer, msg) => {
    if (msg.t === 'peer-open') {
      if (canDrawRef.current && (!eng.isEmpty() || eng.bg !== '#ffffff')) room.send({ t: 'wb', op: { k: 'snap', data: eng.snapshot(), bg: eng.bg } }, peer.id);
      return;
    }
    if (msg.t === 'wb' && (peer.role === 'teacher' || peer.presenter)) {
      // Navbat bilan: rasm yuklanmaguncha keyingi chiziqlar kutadi.
      queue.current = queue.current.then(() => eng.applyRemote(msg.op)).then(() => { if (msg.op.k === 'bg' || msg.op.k === 'snap') setBg(eng.bg); }).catch(() => {});
    }
  }), [room, eng]);

  useImperativeHandle(ref, () => ({
    addImage: (src) => eng.addImage(src),
    exportPng: () => eng.exportPng(),
  }), [eng]);

  const pos = (e) => {
    const r = overlayRef.current.getBoundingClientRect();
    return [Math.max(0, Math.min(BOARD_W, ((e.clientX - r.left) * BOARD_W) / r.width)), Math.max(0, Math.min(BOARD_H, ((e.clientY - r.top) * BOARD_H) / r.height))];
  };
  const onDown = (e) => {
    if (!canDraw) return;
    e.preventDefault();
    if (tool === 'text') {
      const r = overlayRef.current.getBoundingClientRect();
      setTextAt({ p: pos(e), left: e.clientX - r.left, top: e.clientY - r.top });
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    eng.down(pos(e));
  };
  const onMove = (e) => { if (canDraw && eng.cur) { e.preventDefault(); eng.move(pos(e)); } };
  const onUp = () => { if (eng.cur) eng.up(); };

  const commitText = (value) => { if (textAt && value.trim()) eng.addText(textAt.p, value); setTextAt(null); };
  const changeBg = (c) => { setBg(c); eng.setBg(c); if (c === '#10203f' && color === '#1d4ed8') setColor('#ffffff'); };

  return (
    <div className="board-wrap" style={hidden ? { display: 'none' } : undefined}>
      {canDraw && (
        <div className="board-toolbar" role="toolbar" aria-label="Board tools">
          {TOOLS.map(([id, icon, label]) => (
            <button key={id} type="button" className={`tb ${tool === id ? 'active' : ''}`} onClick={() => setTool(id)} title={label} aria-label={label} aria-pressed={tool === id}><Icon name={icon} size={22} /></button>
          ))}
          <span className="sep" />
          {COLORS.map((c) => <button key={c} type="button" className={`swatch ${color === c ? 'active' : ''}`} style={{ background: c }} onClick={() => { setColor(c); if (tool === 'eraser') setTool('pen'); }} aria-label={`Color ${c}`} />)}
          <span className="sep" />
          <select className="tb-select" value={size} onChange={(e) => setSize(Number(e.target.value))} aria-label="Thickness">{[[2, 'Thin'], [4, 'Medium'], [8, 'Thick'], [14, 'Extra thick']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select className="tb-select" value={bg} onChange={(e) => changeBg(e.target.value)} aria-label="Background">{BGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <span className="sep" />
          <button type="button" className="tb" disabled={!hist.canUndo} onClick={() => eng.undo()} title="Undo" aria-label="Undo"><Icon name="undo" size={22} /></button>
          <button type="button" className="tb" disabled={!hist.canRedo} onClick={() => eng.redo()} title="Redo" aria-label="Redo"><Icon name="redo" size={22} /></button>
          <button type="button" className="tb" onClick={() => window.confirm('Clear the board?') && eng.clear()} title="Clear" aria-label="Clear"><Icon name="trash" size={22} /></button>
          <button type="button" className="tb primary" onClick={() => { const a = document.createElement('a'); a.href = eng.exportPng(); a.download = `board-${Date.now()}.png`; a.click(); }} title="Save (PNG)"><Icon name="save" size={18} /><span>Save</span></button>
          {tools}
        </div>
      )}
      <div className="board-stage" ref={wrapRef}>
        <canvas ref={canvasRef} width={BOARD_W * BOARD_SCALE} height={BOARD_H * BOARD_SCALE} className="board-canvas" />
        <canvas ref={overlayRef} width={BOARD_W * BOARD_SCALE} height={BOARD_H * BOARD_SCALE} className={`board-canvas board-top ${canDraw ? (tool === 'text' ? 'text-cursor' : 'draw-cursor') : ''}`}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
        {textAt && (
          <textarea className="board-text-input" autoFocus style={{ left: textAt.left, top: textAt.top, color }} placeholder="Text…"
            onBlur={(e) => commitText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setTextAt(null); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitText(e.target.value); } }} />
        )}
        {!canDraw && <span className="board-badge"><Icon name="eye" size={14} />View only</span>}
      </div>
    </div>
  );
});

export default Whiteboard;
