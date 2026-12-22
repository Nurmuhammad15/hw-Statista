/**
 * WhiteboardEngine — vektor "amallar jurnali" (action log) asosidagi doska.
 *  - Chizish/shakl/matn/rasm — yengil amallar sifatida tarqatiladi (JPEG emas), shuning uchun tez.
 *  - Undo/Redo/Clear — jurnaldan qayta chizish; undo/redo'dan keyin hamma bilan to'liq snapshot sinxronlanadi.
 *  - Kechikib kirganlarga snapshot (JPEG) yuboriladi.
 */
export const BOARD_W = 1280;
export const BOARD_H = 720;
// The board is drawn in 1280x720 units but stored at twice the pixels, so lines and text stay sharp on large and high-density screens.
export const BOARD_SCALE = 2;
const uid = () => Math.random().toString(36).slice(2, 10);

function drawAction(ctx, a, bg) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (a.type === 'stroke') {
    ctx.strokeStyle = a.kind === 'eraser' ? bg : a.color;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = a.kind === 'eraser' ? a.size * 4 : a.size;
    const p = a.pts;
    if (p.length === 1) { ctx.beginPath(); ctx.arc(p[0][0], p[0][1], ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill(); } else if (p.length > 1) {
      ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
      ctx.stroke();
    }
  } else if (a.type === 'shape') {
    ctx.strokeStyle = a.color; ctx.lineWidth = a.size;
    const [x1, y1] = a.a; const [x2, y2] = a.b;
    ctx.beginPath();
    if (a.shape === 'rect') ctx.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    else if (a.shape === 'circle') ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
    else {
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      if (a.shape === 'arrow') {
        const ang = Math.atan2(y2 - y1, x2 - x1); const h = 14 + a.size * 2;
        ctx.moveTo(x2, y2); ctx.lineTo(x2 - h * Math.cos(ang - 0.45), y2 - h * Math.sin(ang - 0.45));
        ctx.moveTo(x2, y2); ctx.lineTo(x2 - h * Math.cos(ang + 0.45), y2 - h * Math.sin(ang + 0.45));
      }
    }
    ctx.stroke();
  } else if (a.type === 'text') {
    ctx.fillStyle = a.color; ctx.textBaseline = 'top';
    const fs = 16 + a.size * 4; ctx.font = `600 ${fs}px system-ui, sans-serif`;
    a.text.split('\n').forEach((line, i) => ctx.fillText(line, a.x, a.y + i * fs * 1.25));
  } else if (a.type === 'image' && a.img) {
    ctx.drawImage(a.img, 0, 0, BOARD_W, BOARD_H);
  }
  ctx.restore();
}

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

export class WhiteboardEngine {
  constructor({ onOp, onHistory }) {
    this.onOp = onOp || (() => {});
    this.onHistory = onHistory || (() => {});
    this.bg = '#ffffff';
    this.base = null;       // snapshot rasmi (kechikib kirganlar / undo'dan keyin)
    this.actions = [];
    this.redoStack = [];
    this.tool = 'pen'; this.color = '#1d4ed8'; this.size = 4;
    this.cur = null;        // hozir chizilayotgan lokal amal
    this.remote = new Map(); // id -> tugallanmagan masofaviy stroke
    this.flushTimer = null; this.outbox = [];
  }

  attach(canvas, overlay) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.overlay = overlay; this.octx = overlay.getContext('2d');
    for (const [c, x] of [[canvas, this.ctx], [overlay, this.octx]]) {
      c.width = BOARD_W * BOARD_SCALE; c.height = BOARD_H * BOARD_SCALE;
      x.setTransform(BOARD_SCALE, 0, 0, BOARD_SCALE, 0, 0);
    }
    this.redraw();
  }

  history() { this.onHistory({ canUndo: this.actions.length > 0, canRedo: this.redoStack.length > 0 }); }
  isEmpty() { return !this.base && !this.actions.some((a) => a.type !== 'clear') ; }

  /* ---------- chizish ---------- */
  redraw() {
    if (!this.ctx) return;
    const { ctx } = this;
    ctx.save(); ctx.setTransform(BOARD_SCALE, 0, 0, BOARD_SCALE, 0, 0);
    ctx.fillStyle = this.bg; ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    let start = 0;
    for (let i = this.actions.length - 1; i >= 0; i--) if (this.actions[i].type === 'clear') { start = i + 1; break; }
    if (this.base && start === 0) ctx.drawImage(this.base, 0, 0, BOARD_W, BOARD_H);
    for (let i = start; i < this.actions.length; i++) drawAction(ctx, this.actions[i], this.bg);
    ctx.restore();
  }

  commit(a, { broadcast = true, op } = {}) {
    this.actions.push(a);
    this.redoStack = [];
    this.history();
    if (broadcast && op) this.onOp(op);
  }

  /* ---------- lokal ko'rsatkich ---------- */
  down(p) {
    if (this.tool === 'text') return;
    if (this.tool === 'pen' || this.tool === 'eraser') {
      this.cur = { type: 'stroke', id: uid(), kind: this.tool, color: this.color, size: this.size, pts: [p] };
      this.actions.push(this.cur); this.redoStack = [];
      drawAction(this.ctx, { ...this.cur, pts: [p] }, this.bg);
      this.outbox = [p]; this.strokeSent = false;
      this.flushTimer = setInterval(() => this.flushStroke(false), 40);
    } else {
      this.cur = { type: 'shape', id: uid(), shape: this.tool, color: this.color, size: this.size, a: p, b: p };
    }
  }

  move(p) {
    const c = this.cur; if (!c) return;
    if (c.type === 'stroke') {
      const last = c.pts.at(-1);
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 1.2) return;
      c.pts.push(p); this.outbox.push(p);
      this.ctx.save(); this.ctx.lineCap = 'round'; this.ctx.lineJoin = 'round';
      this.ctx.strokeStyle = c.kind === 'eraser' ? this.bg : c.color; this.ctx.lineWidth = c.kind === 'eraser' ? c.size * 4 : c.size;
      this.ctx.beginPath(); this.ctx.moveTo(last[0], last[1]); this.ctx.lineTo(p[0], p[1]); this.ctx.stroke(); this.ctx.restore();
    } else {
      c.b = p;
      this.octx.clearRect(0, 0, BOARD_W, BOARD_H);
      drawAction(this.octx, c, this.bg);
    }
  }

  up() {
    const c = this.cur; if (!c) return;
    this.cur = null;
    if (c.type === 'stroke') {
      clearInterval(this.flushTimer);
      this.flushStroke(true, c);
      this.history();
    } else {
      this.octx.clearRect(0, 0, BOARD_W, BOARD_H);
      if (Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]) < 3) return;
      drawAction(this.ctx, c, this.bg);
      this.commit(c, { op: { k: 'shape', id: c.id, shape: c.shape, color: c.color, size: c.size, a: c.a, b: c.b } });
    }
  }

  flushStroke(end, stroke = this.cur) {
    if (!stroke) return;
    if (!this.outbox.length && !end) return;
    this.onOp({ k: 'stroke', id: stroke.id, kind: stroke.kind, color: stroke.color, size: stroke.size, pts: this.outbox, start: !this.strokeSent, end });
    this.strokeSent = true; this.outbox = [];
  }

  addText(p, text) {
    const t = text.trim(); if (!t) return;
    const a = { type: 'text', id: uid(), x: p[0], y: p[1], text: t.slice(0, 500), color: this.color, size: this.size };
    drawAction(this.ctx, a, this.bg);
    this.commit(a, { op: { k: 'text', id: a.id, x: a.x, y: a.y, text: a.text, color: a.color, size: a.size } });
  }

  async addImage(source) { // source: canvas yoki <img>
    const W = 2560; const H = 1440; // matches the board's stored resolution, so pages stay sharp at full board size
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    const sw = source.width || source.naturalWidth; const sh = source.height || source.naturalHeight;
    const r = Math.min(W / sw, H / sh); // sig'diradi (contain)
    x.drawImage(source, (W - sw * r) / 2, (H - sh * r) / 2, sw * r, sh * r);
    const data = c.toDataURL('image/jpeg', 0.88);
    const a = { type: 'image', id: uid(), img: c };
    this.commit(a, { op: { k: 'image', id: a.id, data } });
    this.redraw();
  }

  setBg(color, broadcast = true) {
    this.bg = color; this.redraw();
    if (broadcast) this.onOp({ k: 'bg', color });
  }

  clear(broadcast = true) {
    this.actions.push({ type: 'clear', id: uid() }); this.redoStack = [];
    this.redraw(); this.history();
    if (broadcast) this.onOp({ k: 'clear' });
  }

  undo() {
    const a = this.actions.pop(); if (!a) return;
    this.redoStack.push(a); this.redraw(); this.history(); this.syncSnapshot();
  }

  redo() {
    const a = this.redoStack.pop(); if (!a) return;
    this.actions.push(a); this.redraw(); this.history(); this.syncSnapshot();
  }

  /* ---------- snapshot ---------- */
  snapshot() { // sent to other participants at board size to keep the message small
    const c = document.createElement('canvas'); c.width = BOARD_W; c.height = BOARD_H;
    c.getContext('2d').drawImage(this.canvas, 0, 0, BOARD_W, BOARD_H);
    return c.toDataURL('image/jpeg', 0.75);
  }
  syncSnapshot() { this.onOp({ k: 'snap', data: this.snapshot(), bg: this.bg }); }

  async applySnapshot(data, bg) {
    const img = await loadImage(data);
    if (bg) this.bg = bg;
    this.base = img; this.actions = []; this.redoStack = []; this.remote.clear();
    this.redraw(); this.history();
  }

  exportPng() { return this.canvas.toDataURL('image/png'); }

  /* ---------- masofaviy amallar ---------- */
  async applyRemote(op) {
    switch (op.k) {
      case 'stroke': {
        let s = this.remote.get(op.id);
        if (!s) { s = { type: 'stroke', id: op.id, kind: op.kind, color: op.color, size: op.size, pts: [] }; this.remote.set(op.id, s); this.actions.push(s); this.redoStack = []; }
        const prev = s.pts.at(-1);
        s.pts.push(...op.pts);
        const draw = prev ? [prev, ...op.pts] : op.pts;
        drawAction(this.ctx, { ...s, pts: draw }, this.bg);
        if (op.end) this.remote.delete(op.id);
        this.history();
        break;
      }
      case 'shape': this.actions.push({ type: 'shape', id: op.id, shape: op.shape, color: op.color, size: op.size, a: op.a, b: op.b }); drawAction(this.ctx, this.actions.at(-1), this.bg); this.redoStack = []; this.history(); break;
      case 'text': this.actions.push({ type: 'text', id: op.id, x: op.x, y: op.y, text: op.text, color: op.color, size: op.size }); drawAction(this.ctx, this.actions.at(-1), this.bg); this.history(); break;
      case 'image': {
        const a = { type: 'image', id: op.id, img: null }; this.actions.push(a); this.history();
        a.img = await loadImage(op.data); this.redraw(); break;
      }
      case 'bg': this.bg = op.color; this.redraw(); break;
      case 'clear': this.clear(false); break;
      case 'snap': await this.applySnapshot(op.data, op.bg); break;
      default: break;
    }
  }
}
