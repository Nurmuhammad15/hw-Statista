import { useRef, useState } from 'react';
import { Button, Icon } from '../../components/ui';
import { useToast } from '../../context/ToastContext';

/** PDF darslik (ustoz kompyuteridan ochiladi). Sahifa doskaga rasm sifatida qo'yiladi va hammaga ko'rinadi. */
export default function PdfPanel({ onPlace }) {
  const toast = useToast();
  const input = useRef(null);
  const preview = useRef(null);
  const docRef = useRef(null);
  const [meta, setMeta] = useState({ name: '', page: 1, total: 0 });
  const [busy, setBusy] = useState(false);

  const render = async (n, canvas, maxW, maxH) => {
    const page = await docRef.current.getPage(n);
    const v1 = page.getViewport({ scale: 1 });
    const scale = Math.min(maxW / v1.width, maxH / v1.height);
    const vp = page.getViewport({ scale });
    canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
  };

  const show = async (n) => {
    setMeta((m) => ({ ...m, page: n }));
    await render(n, preview.current, 280, 380);
  };

  const open = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.js?url')]);
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      docRef.current = await pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
      setMeta({ name: file.name, page: 1, total: docRef.current.numPages });
      await new Promise((r) => { requestAnimationFrame(r); });
      await render(1, preview.current, 280, 380);
    } catch { toast.error('Could not open the PDF file'); } finally { setBusy(false); }
  };

  const place = async () => {
    const c = document.createElement('canvas');
    await render(meta.page, c, 1920, 1080);
    onPlace(c);
    toast.success('Page placed on the board');
  };

  const go = (d) => { const n = Math.min(meta.total, Math.max(1, meta.page + d)); if (n !== meta.page) show(n); };

  return (
    <div className="pdf-panel">
      <div className="pdf-head"><Icon name="book" size={18} /><b>PDF textbook</b></div>
      <input ref={input} type="file" accept="application/pdf" hidden onChange={open} />
      {!meta.total ? (
        <div className="pdf-empty"><Icon name="file" size={36} /><p className="small">Open a PDF book and put its pages on the board</p>
          <Button variant="primary" size="sm" loading={busy} onClick={() => input.current.click()}>Choose PDF</Button></div>
      ) : (
        <>
          <div className="pdf-file"><Icon name="file" size={18} /><span className="truncate grow" title={meta.name}>{meta.name}</span><Button size="sm" variant="ghost" icon="upload" onClick={() => input.current.click()} aria-label="Another PDF" /></div>
          <div className="pdf-nav">
            <Button size="sm" icon="chevronLeft" onClick={() => go(-1)} disabled={meta.page <= 1} aria-label="Previous" />
            <span className="small">{meta.page} / {meta.total}</span>
            <Button size="sm" icon="chevronRight" onClick={() => go(1)} disabled={meta.page >= meta.total} aria-label="Next" />
          </div>
          <div className="pdf-preview"><canvas ref={preview} /></div>
          <Button variant="primary" size="sm" block icon="panel" onClick={place}>Place on board</Button>
        </>
      )}
    </div>
  );
}
