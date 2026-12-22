// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { WhiteboardEngine, BOARD_W, BOARD_H, BOARD_SCALE } from '../src/features/room/engine/whiteboard';

const make = () => {
  const ops = []; let hist = {};
  const e = new WhiteboardEngine({ onOp: (o) => ops.push(o), onHistory: (h) => { hist = h; } });
  const c = document.createElement('canvas'); c.width = BOARD_W; c.height = BOARD_H;
  const o = document.createElement('canvas'); o.width = BOARD_W; o.height = BOARD_H;
  e.attach(c, o);
  return { e, ops, hist: () => hist, c };
};
// Positions are in board units (1280x720); the canvas stores BOARD_SCALE times as many pixels.
const px = (c, x, y) => Array.from(c.getContext('2d').getImageData(x * BOARD_SCALE, y * BOARD_SCALE, 1, 1).data).slice(0, 3).join(',');

describe('doska dvigateli', () => {
  it('chizadi va masofaviy doskaga uzatadi', async () => {
    const a = make(); const b = make();
    a.e.color = '#ff0000'; a.e.size = 6;
    a.e.down([100, 100]); a.e.move([200, 100]); a.e.move([300, 100]); a.e.up();
    expect(px(a.c, 200, 100)).toBe('255,0,0');
    for (const op of a.ops) await b.e.applyRemote(op);
    expect(px(b.c, 200, 100)).toBe('255,0,0');
    expect(a.ops.at(-1).end).toBe(true);
    expect(a.ops[0].start).toBe(true);
  });

  it('shakl, matn, undo/redo va tozalash', async () => {
    const { e, ops, hist, c } = make();
    e.tool = 'rect'; e.color = '#0000ff'; e.size = 4;
    e.down([50, 50]); e.move([150, 150]); e.up();
    expect(ops.at(-1).k).toBe('shape'); expect(px(c, 50, 100)).toBe('0,0,255');
    e.addText([300, 300], 'Salom');
    expect(hist().canUndo).toBe(true);
    e.undo(); expect(ops.at(-1).k).toBe('snap'); expect(hist().canRedo).toBe(true);
    e.redo(); expect(e.actions.length).toBe(2);
    e.clear(); expect(px(c, 50, 100)).toBe('255,255,255');
    e.undo(); expect(px(c, 50, 100)).toBe('0,0,255'); // clear ham bekor qilinadi
  });

  it("snapshot kechikib kirganga to'liq holatni beradi", async () => {
    const a = make(); const late = make();
    a.e.color = '#00ff00'; a.e.size = 10; a.e.down([400, 400]); a.e.move([500, 400]); a.e.up();
    a.e.setBg('#f2f7ff');
    // jsdom data-URL rasmlarni yuklamaydi — snapshot'ni canvas manbasi orqali qo'llaymiz (redraw mantig'i bir xil).
    expect(a.e.snapshot().startsWith('data:image/jpeg')).toBe(true);
    late.e.bg = a.e.bg; late.e.base = a.c; late.e.redraw();
    const [r, g] = px(late.c, 450, 400).split(',').map(Number);
    expect(g).toBeGreaterThan(200); expect(r).toBeLessThan(80);
    expect(late.e.bg).toBe('#f2f7ff');
  });

  it("o'chirg'ich fon rangi bilan bo'yaydi", () => {
    const { e, c } = make();
    e.tool = 'pen'; e.color = '#000000'; e.size = 10; e.down([100, 300]); e.move([300, 300]); e.up();
    expect(px(c, 200, 300)).toBe('0,0,0');
    e.tool = 'eraser'; e.size = 10; e.down([200, 300]); e.move([210, 300]); e.up();
    expect(px(c, 205, 300)).toBe('255,255,255');
  });
});
