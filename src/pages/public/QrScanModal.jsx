import { useEffect, useRef, useState } from 'react';
import { Modal } from '../../components/ui';

/** Guruh QR kodini kamera orqali o'qiydi (BarcodeDetector qo'llab-quvvatlanadigan brauzerlarda). */
export default function QrScanModal({ onClose, onCode }) {
  const video = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let stream; let raf; let stopped = false;
    (async () => {
      if (!('BarcodeDetector' in window)) { setError("Brauzeringiz QR o'qishni qo'llab-quvvatlamaydi. Kodni qo'lda kiriting yoki telefon kamerasi bilan QR'ni skanerlang."); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.current.srcObject = stream;
        await video.current.play();
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const tick = async () => {
          if (stopped) return;
          try {
            const [hit] = await detector.detect(video.current);
            if (hit?.rawValue) {
              let code = hit.rawValue;
              try { code = new URL(hit.rawValue).searchParams.get('code') || code; } catch { /* oddiy matn */ }
              onCode(code);
              return;
            }
          } catch { /* keyingi kadr */ }
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch { setError('Kameraga ruxsat berilmadi.'); }
    })();
    return () => { stopped = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [onCode]);

  return (
    <Modal title="QR kodni skanerlang" icon="qr" onClose={onClose}>
      {error ? <p className="err">{error}</p> : <video ref={video} playsInline muted style={{ width: '100%', borderRadius: 16, background: '#000', aspectRatio: '4/3', objectFit: 'cover' }} />}
    </Modal>
  );
}
