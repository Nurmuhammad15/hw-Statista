import { useRef, useState } from 'react';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';
import { Icon } from '../../components/ui';
import { useToast } from '../../context/ToastContext';

/** Board toolbar: open a PDF and flip its pages straight onto the board. */
export default function PdfTools({ onPlace }) {
  const toast = useToast();
  const input = useRef(null);
  const [doc, setDoc] = useState(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);

  const show = async (pdf, n) => {
    const p = await pdf.getPage(n);
    const base = p.getViewport({ scale: 1 });
    const viewport = p.getViewport({ scale: Math.min(2560 / base.width, 1440 / base.height) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
    await p.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    onPlace(canvas);
    setPage(n);
  };
  const run = async (fn) => {
    setBusy(true);
    try { await fn(); } catch { toast.error('Could not open this PDF'); }
    setBusy(false);
  };
  const open = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    run(async () => {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
      await show(pdf, 1);
      doc?.destroy();
      setDoc(pdf);
    });
  };

  return (
    <div className="pdf-tools">
      <input ref={input} type="file" accept="application/pdf" hidden onChange={open} />
      <button type="button" className="tb pdf-open" disabled={busy} onClick={() => input.current.click()} title="Open a PDF textbook"><Icon name="book" size={18} />{busy ? 'Loading…' : 'Choose PDF'}</button>
      {doc && (
        <>
          <button type="button" className="tb" disabled={busy || page <= 1} onClick={() => run(() => show(doc, page - 1))} aria-label="Previous page">‹</button>
          <span className="pdf-count">{page} / {doc.numPages}</span>
          <button type="button" className="tb" disabled={busy || page >= doc.numPages} onClick={() => run(() => show(doc, page + 1))} aria-label="Next page">›</button>
        </>
      )}
    </div>
  );
}
