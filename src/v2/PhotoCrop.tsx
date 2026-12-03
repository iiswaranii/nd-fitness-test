import { useEffect, useRef, useState } from 'react';
import { Sheet } from '../components/Sheet';
import { Button } from '../components/Form';
import { Icon } from '../components/Icon';

/** The photo window of a card is this shape (width / height). */
export const CARD_PHOTO_RATIO = 602 / 852;

/** How a photo sits in the card: zoom (1 = just covers) and the centre's offset as a share of the frame's width/height. */
export type Fit = { z: number; x: number; y: number };
export const FIT0: Fit = { z: 1, x: 0, y: 0 };

/** The card-shaped JPEG for a photo placed by `fit`, with a blurred copy filling any space around it. */
export async function cropPhoto(img: HTMLImageElement, fit: Fit = FIT0): Promise<File> {
  const OW = 900, OH = Math.round(OW / CARD_PHOTO_RATIO);
  const cv = document.createElement('canvas'); cv.width = OW; cv.height = OH;
  const ctx = cv.getContext('2d')!;
  // Around a zoomed-out or moved photo: the same photo, enlarged and blurred, so there are no empty edges.
  // (Drawn tiny and scaled up, which blurs it on every phone, older iPhones included.)
  const tw = 24, th = Math.round(tw / CARD_PHOTO_RATIO), tmp = document.createElement('canvas'); tmp.width = tw; tmp.height = th;
  const tc = tmp.getContext('2d')!, bk = Math.max(tw / img.width, th / img.height) * 1.1;
  tc.drawImage(img, (tw - img.width * bk) / 2, (th - img.height * bk) / 2, img.width * bk, img.height * bk);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(tmp, 0, 0, OW, OH);
  ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(0, 0, OW, OH);
  const sc = Math.max(OW / img.width, OH / img.height) * fit.z, iw = img.width * sc, ih = img.height * sc;
  ctx.drawImage(img, OW / 2 + fit.x * OW - iw / 2, OH / 2 + fit.y * OH - ih / 2, iw, ih);
  const blob: Blob = await new Promise((r) => cv.toBlob((b) => r(b!), 'image/jpeg', .85));
  return new File([blob], 'card.jpg', { type: 'image/jpeg' });
}
export const loadPhoto = (src: string) => new Promise<HTMLImageElement>((res, rej) => {
  const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src;
});

/**
 * Fit your photo to the card: drag to move (even past the edges), pinch or use the slider to zoom.
 * `overlay` is the card's own panels and words, drawn over the photo so you can see what they will cover.
 */
export function PhotoCrop({ src, open, onCancel, onDone, overlay, initial = FIT0 }: {
  src: string | null; open: boolean; onCancel: () => void; onDone: (f: File, fit: Fit) => void; overlay?: string; initial?: Fit;
}) {
  const [showCard, setShowCard] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [z, setZ] = useState(1);            // 1 = photo just covers the frame
  const [pos, setPos] = useState({ x: 0, y: 0 }); // offset of the photo centre from the frame centre, in frame px
  const [fw, setFw] = useState(300);
  const fwRef = useRef(300);
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!src || !open) return;
    const i = new Image(); i.crossOrigin = 'anonymous';
    i.onload = () => { setImg(i); setZ(initial.z); setPos({ x: initial.x * fwRef.current, y: initial.y * fwRef.current / CARD_PHOTO_RATIO }); };
    i.src = src;
  }, [src, open]);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => {
      const nw = el.clientWidth, old = fwRef.current; if (!nw || nw === old) return;
      fwRef.current = nw; setFw(nw); setPos((p) => ({ x: p.x * nw / old, y: p.y * nw / old })); // keep the same place when the frame resizes
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  const fh = fw / CARD_PHOTO_RATIO;
  const cover = img ? Math.max(fw / img.width, fh / img.height) : 1;
  const sc = cover * z, iw = img ? img.width * sc : 0, ih = img ? img.height * sc : 0;
  const clamp = (p: { x: number; y: number }, zz = z) => {
    const w = img ? img.width * cover * zz : 0, h = img ? img.height * cover * zz : 0;
    // Free to move, even past the frame's edges; only a little of the photo (48 px) must stay inside, so it can be dragged back.
    const mx = Math.max(0, (w + fw) / 2 - 48), my = Math.max(0, (h + fh) / 2 - 48);
    return { x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y)) };
  };
  const zoomTo = (zz: number) => { const v = Math.max(.3, Math.min(4, zz)); setZ(v); setPos((p) => clamp(p, v)); };

  async function done() {
    if (!img) return;
    setBusy(true);
    const fit = { z, x: pos.x / fw, y: pos.y / fh };
    try { onDone(await cropPhoto(img, fit), fit); } finally { setBusy(false); }
  }

  return (
    <Sheet open={open} onClose={onCancel} label="Fit your photo" dismissible={false}>
      <div className="stack">
        <div>
          <h2 className="h1" style={{ fontSize: 24 }}>Fit your photo</h2>
          <p className="small muted" style={{ margin: '4px 0 0' }}>Your card on top · drag the photo anywhere, pinch or slide to zoom</p>
        </div>
        <div ref={box} className="v-crop" data-nodrag style={{ height: fh }}
          onPointerDown={(e) => {
            (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
            pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pts.current.size === 2) { const [a, b] = [...pts.current.values()]; pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z }; drag.current = null; }
            else drag.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y };
          }}
          onPointerMove={(e) => {
            if (!pts.current.has(e.pointerId)) return;
            pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pinch.current && pts.current.size === 2) { const [a, b] = [...pts.current.values()]; zoomTo(pinch.current.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d); return; }
            if (drag.current) setPos(clamp({ x: drag.current.px + e.clientX - drag.current.x, y: drag.current.py + e.clientY - drag.current.y }));
          }}
          onPointerUp={(e) => { pts.current.delete(e.pointerId); if (pts.current.size < 2) pinch.current = null; if (!pts.current.size) drag.current = null; }}
          onPointerCancel={(e) => { pts.current.delete(e.pointerId); pinch.current = null; drag.current = null; }}
          onWheel={(e) => zoomTo(z * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}>
          {img ? <img className="bg" src={img.src} alt="" draggable={false} /> : null}
          {img ? <img src={img.src} alt="" draggable={false} style={{ width: iw, height: ih, transform: `translate(${fw / 2 + pos.x - iw / 2}px, ${fh / 2 + pos.y - ih / 2}px)` }} /> : <div className="v-skel" style={{ padding: 20 }}><span /><span /></div>}
          {overlay && showCard ? <svg className="ov" viewBox="14 14 602 852" aria-hidden="true" dangerouslySetInnerHTML={{ __html: overlay }} /> : null}
          <div className="grid" aria-hidden="true" />
        </div>
        <label className="v-zoom">
          <Icon name="minus" />
          <input type="range" min={0.3} max={4} step={0.01} value={z} onChange={(e) => zoomTo(Number(e.target.value))} aria-label="Zoom" />
          <Icon name="plus" />
        </label>
        <div className="row" style={{ justifyContent: 'center', gap: 22 }}>
          {overlay ? <button className="link-btn" onClick={() => setShowCard((v) => !v)}>{showCard ? 'Hide card' : 'Show card'}</button> : null}
          <button className="link-btn" onClick={() => { setZ(1); setPos({ x: 0, y: 0 }); }}>Reset</button>
        </div>
        <Button loading={busy} disabled={!img} onClick={done}><Icon name="check" />Use this photo</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </Sheet>
  );
}
