import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { QUOTES, type CardData } from '../feedData';
import { artOf } from './designs';
import { H, W } from './kit';
import { startShine, type Shine } from './shine';

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
/** One flat layer of the card. Memoised: tilting never touches it, the phone only slides the finished picture. */
const Layer = memo(({ html, refs }: { html: string; refs: React.Ref<SVGSVGElement> }) => (
  <svg ref={refs} viewBox={`0 0 ${W} ${H}`} className="ly" fontFamily={FONT} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />
));

// Painted pictures are kept (the last 24), so coming back to a card shows it at once.
const painted = new Map<string, HTMLCanvasElement>();
function picture(key: string, px: number, paint: (g: CanvasRenderingContext2D) => void) {
  const id = `${key}@${px}`, had = painted.get(id); if (had) { painted.delete(id); painted.set(id, had); return had; }
  const cv = document.createElement('canvas'), s = px / W; cv.width = Math.round((W + 32) * s); cv.height = Math.round((H + 32) * s);
  const g = cv.getContext('2d')!; g.setTransform(s, 0, 0, s, 16 * s, 16 * s); paint(g);
  painted.set(id, cv); if (painted.size > 24) painted.delete(painted.keys().next().value!);
  return cv;
}

const HINT = 'ndf-card-hint-seen';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The card. `live` = it can be held: it leans on a spring towards the finger, its layers part, and the foil shines.
 * Not live = a still print that ignores touches (the Feed). `showcase` = it leans gently on its own while live.
 * `scrollable` = up-and-down swipes still scroll the page.
 *
 * All movement is written straight to the elements once per frame (no React updates, no CSS transitions on
 * top), and nothing inside is redrawn, so it cannot flicker.
 */
export function Card3D({ c, name, city, quote, hint = false, live = true, showcase = false, scrollable = false }: {
  c: CardData; name: string; city: string | null; quote: number; hint?: boolean; live?: boolean; showcase?: boolean; scrollable?: boolean;
}) {
  const u = useId().replace(/[^a-zA-Z0-9]/g, '');
  const art = useMemo(() => artOf({ c, name, city, quote, u }), [c, name, city, quote, u]);
  const box = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null), shade = useRef<HTMLDivElement>(null), gloss = useRef<HTMLCanvasElement>(null);
  const pic = useRef<HTMLCanvasElement>(null), back = useRef<SVGSVGElement>(null), mid = useRef<SVGSVGElement>(null), front = useRef<SVGSVGElement>(null);
  const want = useRef({ x: 0, y: 0, held: false });
  const [showHint, setShowHint] = useState(() => { try { return live && hint && !localStorage.getItem(HINT); } catch { return false; } });
  const [near, setNear] = useState(live);

  // Paint the picture when the card is close to the screen.
  useEffect(() => {
    if (near || !box.current) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: '900px 0px' });
    io.observe(box.current); return () => io.disconnect();
  }, [near]);
  useLayoutEffect(() => {
    const cv = pic.current; if (!cv || !art.paint || !near) return;
    const px = Math.min(900, Math.round((cv.parentElement!.clientWidth * Math.min(2.5, devicePixelRatio || 1)) / 60) * 60) || 720;
    const src = picture(art.key!, px, art.paint); cv.width = src.width; cv.height = src.height; cv.getContext('2d')!.drawImage(src, 0, 0);
  }, [art.key, near]); // eslint-disable-line react-hooks/exhaustive-deps

  // The one loop that moves everything. It ends by itself once the card is back at rest.
  const state = useRef({ x: 0, y: 0, vx: 0, vy: 0, k: 0 });
  const liveNow = useRef(live); liveNow.current = live;
  const showNow = useRef(showcase); showNow.current = showcase;
  const foil = art.foil;
  const [fx, setFx] = useState(live);
  useEffect(() => { if (live) setFx(true); }, [live]);
  useEffect(() => {
    if (!fx) return;
    let raf = 0, last = 0, t = 0, shine: Shine | null = null, gone = false, lit = 0; const s = state.current, still = calm();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="716" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${foil}</svg>`;
    if (gloss.current) startShine(gloss.current, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)).then((r) => { if (gone) r?.stop(); else shine = r; });
    const wPx = card.current?.clientWidth ?? 320;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(.032, (now - last) / 1000) : .016; last = now; t += dt;
      const on = liveNow.current, w = want.current;
      let tx = on ? w.x : 0, ty = on ? w.y : 0;
      if (on && showNow.current && !w.held && !still) { const e = Math.min(1, t / 1.2); tx = Math.sin(t * .95) * .42 * e; ty = Math.sin(t * .71 + .5) * .3 * e; }
      const K = w.held ? 190 : 70, C = w.held ? 24 : 13;
      for (let i = 0; i < 2; i++) { const h = dt / 2; s.vx += ((tx - s.x) * K - s.vx * C) * h; s.vy += ((ty - s.y) * K - s.vy * C) * h; s.x += s.vx * h; s.y += s.vy * h; }
      s.k += ((on ? 1 : 0) - s.k) * (1 - Math.exp(-dt * 7)); if (shine) lit += (1 - lit) * (1 - Math.exp(-dt * 6));
      const el = card.current; if (!el) return;
      const px = (n: number) => `translate3d(${(s.x * n * wPx).toFixed(2)}px,${(s.y * n * wPx).toFixed(2)}px,0)`;
      el.style.transform = `perspective(${Math.round(wPx * 3.2)}px) rotateX(${(-s.y * 15).toFixed(3)}deg) rotateY(${(s.x * 17).toFixed(3)}deg)`;
      if (pic.current) pic.current.style.transform = px(-.014); if (back.current) back.current.style.transform = px(-.014);
      if (mid.current) mid.current.style.transform = px(.004); if (front.current) front.current.style.transform = px(.016);
      if (shade.current) { shade.current.style.transform = `translate3d(${(-s.x * .05 * wPx).toFixed(1)}px,${(-s.y * .04 * wPx).toFixed(1)}px,0)`; shade.current.style.opacity = (.55 + s.k * .45).toFixed(3); }
      if (shine) shine.draw(s.x, s.y, s.k * lit);
      if (!on && Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.vx) + Math.abs(s.vy) + s.k < .006) {
        cancelAnimationFrame(raf); Object.assign(s, { x: 0, y: 0, vx: 0, vy: 0, k: 0 });
        for (const q of [el, pic.current, back.current, mid.current, front.current, shade.current]) if (q) { q.style.transform = ''; q.style.opacity = ''; }
        setFx(false);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => { gone = true; cancelAnimationFrame(raf); shine?.stop(); };
  }, [fx, foil]);

  const aim = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect(), f = (v: number) => Math.max(-1, Math.min(1, v));
    want.current.x = f(((e.clientX - r.left) / r.width - .5) * 2); want.current.y = f(((e.clientY - r.top) / r.height - .5) * 2);
  };
  const drop = () => { want.current = { x: 0, y: 0, held: false }; };
  const on = live ? {
    onPointerDown: (e: React.PointerEvent) => { if (showHint) { setShowHint(false); try { localStorage.setItem(HINT, '1'); } catch { /* ignore */ } } if (!scrollable) (e.currentTarget as Element).setPointerCapture?.(e.pointerId); want.current.held = true; aim(e); },
    onPointerMove: (e: React.PointerEvent) => { if (want.current.held || e.pointerType === 'mouse') aim(e); },
    onPointerUp: drop, onPointerCancel: drop, onPointerLeave: () => { if (!want.current.held) drop(); },
  } : {};

  return (
    <div className="v-card-wrap">
      <div ref={box} className={`v-card${live ? '' : ' flat'}${scrollable ? ' scrolly' : ''}`} role="img" {...on}
        aria-label={`${name}’s card: ${c.multi ? `${c.multi.length} challenges` : c.title}, ${Math.floor(c.pct)}% done. ${QUOTES[quote] ?? ''}`}>
        <div ref={shade} className="sh" aria-hidden="true" />
        <div ref={card} className="bd">
          {art.paint ? <canvas ref={pic} className="pic" aria-hidden="true" /> : null}
          {art.back ? <Layer html={art.back} refs={back} /> : null}
          {art.mid ? <Layer html={art.mid} refs={mid} /> : null}
          <Layer html={art.front} refs={front} />
          {fx ? <canvas ref={gloss} className="gl" aria-hidden="true" /> : null}
          <div className="edge" aria-hidden="true" />
        </div>
      </div>
      {showHint ? <p className="v-card-hint">Hold and tilt the card to see it shine</p> : null}
    </div>
  );
}
