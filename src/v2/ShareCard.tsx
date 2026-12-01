import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ICON_PATHS } from '../components/Icon';
import appIcon from '../assets/app-icon.svg?raw';
import type { CardData } from './feedData';
import { QUOTES } from './feedData';

/**
 * Collectible "full art" holo card. Built in layers (sky, hills, hero, glass panels) that slide at different
 * speeds as the card tilts, so it looks layered like a real card. An iridescent foil, star glitter and a glare
 * follow your finger or the phone's tilt. Your photo replaces the art; without one, each challenge has its own art.
 */
const HEX: Record<string, [string, string]> = {
  lime: ['#7CC21B', '#2F5A05'], coral: ['#F26A44', '#8A2410'], sky: ['#3D8CF0', '#0E3A78'], aqua: ['#17B5AA', '#065550'],
  lavender: ['#8A72F0', '#33228A'], sun: ['#F2B21B', '#8A5A00'], peach: ['#F28C2A', '#8A3D05'], rose: ['#EC5A8E', '#7A1438'],
  violet: ['#A660EE', '#4B1A85'], mint: ['#2DBF6C', '#0B5A30'], sand: ['#C99550', '#5E3E14'],
};
const BRAND = '#E8336E';
const W = 630, H = 880;
const fmt = (v: number) => (v % 1 ? v.toFixed(1) : v.toLocaleString('en-IN'));
const mix = (hex: string, w: number) => {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = (x: number) => Math.round(x + (255 - x) * w).toString(16).padStart(2, '0');
  return `#${f(r)}${f(g)}${f(b)}`;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[k]!));
const pad3 = (n: number) => String(n).padStart(3, '0');
const icon = (k: string, x: number, y: number, s: number, col = '#fff', w = 2.2) =>
  `<g transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 24})" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON_PATHS[k] ?? ICON_PATHS.sparkle}"/></g>`;
const star = (x: number, y: number, r: number, o: number) =>
  `<path d="M${x} ${y - r} Q${x + r * .18} ${y - r * .18} ${x + r} ${y} Q${x + r * .18} ${y + r * .18} ${x} ${y + r} Q${x - r * .18} ${y + r * .18} ${x - r} ${y} Q${x - r * .18} ${y - r * .18} ${x} ${y - r}Z" fill="#fff" opacity="${o}"/>`;

type Moves = { icon: string; name: string; value: string }[];
function movesOf(c: CardData): Moves {
  const m: Moves = [];
  if (c.streak) m.push({ icon: 'sparkle', name: 'Streak', value: `${c.streak} days` });
  if (c.today !== undefined) m.push({ icon: 'sun', name: 'Today', value: `${Math.round(c.today)}%` });
  m.push({ icon: 'trophy', name: c.done ? 'Goal complete' : 'Progress', value: `${Math.floor(c.pct)}%` });
  return m.slice(0, 3);
}

/** Card art and frame (behind the photo). Offsets move the layers for the 3D effect. */
function baseSvg(c: CardData, o = { x: 0, y: 0 }, withPhoto = false, u = 'x') {
  const [a, b] = HEX[c.tone] ?? HEX.mint;
  const L = (k: number) => `translate(${o.x * k} ${o.y * k})`;
  const stars = Array.from({ length: 26 }, (_, i) => star((i * 137) % W, 40 + ((i * 251) % 420), 3 + (i % 4) * 2, .25 + (i % 3) * .2)).join('');
  const R = 2 * Math.PI * 120;
  const art = withPhoto ? '' : `
    <g transform="${L(-.5)}"><rect x="-40" y="-40" width="${W + 80}" height="${H + 80}" fill="url(#sky${u})"/>
      <circle cx="455" cy="215" r="150" fill="#fff" opacity=".16"/><circle cx="455" cy="215" r="95" fill="#fff" opacity=".16"/>${stars}</g>
    <g transform="${L(-.2)}"><path d="M-40 520 C120 430 230 470 330 500 S520 420 680 470 V${H + 40} H-40Z" fill="${mix(a, .25)}" opacity=".55"/>
      <path d="M-40 600 C110 540 260 600 380 580 S560 520 680 560 V${H + 40} H-40Z" fill="${b}" opacity=".45"/></g>
    <g transform="${L(.6)}"><circle cx="315" cy="300" r="150" fill="#fff" opacity=".12"/>
      ${c.multi ? '' : `<circle cx="315" cy="300" r="120" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="16"/>
      <circle cx="315" cy="300" r="120" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" stroke-dasharray="${R}" stroke-dashoffset="${R * (1 - Math.max(.5, c.pct) / 100)}" transform="rotate(-90 315 300)"/>`}
      ${icon(c.icon, 315, 300, 130, '#fff', 1.6)}</g>`;
  return `<defs>
      <linearGradient id="sky${u}" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="${mix(a, .15)}"/><stop offset=".55" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
      <linearGradient id="rim${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F7F3FF"/><stop offset=".25" stop-color="#D9C9F2"/><stop offset=".5" stop-color="#C9F1F0"/><stop offset=".75" stop-color="#F6D3E8"/><stop offset="1" stop-color="#EFEAF8"/></linearGradient>
      <clipPath id="win${u}"><rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="24"/></clipPath>
    </defs>
    <rect width="${W}" height="${H}" rx="34" fill="url(#rim${u})"/>
    <g clip-path="url(#win${u})"><rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="${b}"/>${art}</g>`;
}

/** Glass panels and words (in front of the photo). */
function panelsSvg(c: CardData, name: string, city: string | null, quote: number, o = { x: 0, y: 0 }) {
  const [a, b] = HEX[c.tone] ?? HEX.mint;
  const L = (k: number) => `translate(${o.x * k} ${o.y * k})`;
  const rows = c.multi
    ? c.multi.slice(0, 4).map((m, i) => {
      const [ma] = HEX[m.tone] ?? HEX.mint, y = 600 + i * 46;
      return `<circle cx="62" cy="${y}" r="15" fill="${ma}"/>${icon(m.icon, 62, y, 18)}
        <text x="88" y="${y - 3}" font-size="16" font-weight="800" fill="#1A1410">${esc(m.title.length > 26 ? m.title.slice(0, 25) + '…' : m.title)}</text>
        <rect x="88" y="${y + 5}" width="380" height="7" rx="3.5" fill="rgba(0,0,0,.1)"/><rect x="88" y="${y + 5}" width="${3.8 * Math.max(2, m.pct)}" height="7" rx="3.5" fill="${ma}"/>
        <text x="574" y="${y + 8}" text-anchor="end" font-size="20" font-weight="800" fill="#1A1410">${Math.floor(m.pct)}%</text>`;
    }).join('')
    : movesOf(c).map((m, i, all) => {
      const n = all.length, tw = (550 - (n - 1) * 11) / n, x0 = 40 + i * (tw + 11), cx = x0 + tw / 2;
      return `<rect x="${x0}" y="650" width="${tw}" height="88" rx="16" fill="${mix(a, .82)}"/>
        <circle cx="${x0 + 22}" cy="672" r="12" fill="${a}"/>${icon(m.icon, x0 + 22, 672, 15)}
        <text x="${x0 + 40}" y="677" font-size="13" font-weight="800" fill="${b}">${esc(m.name.toUpperCase())}</text>
        <text x="${cx}" y="722" text-anchor="middle" font-size="30" font-weight="900" fill="#1A1410">${esc(m.value)}</text>`;
    }).join('');
  return `<g transform="${L(.35)}">
      <rect x="24" y="24" width="${W - 48}" height="74" rx="18" fill="rgba(255,255,255,.82)"/>
      <text x="44" y="52" font-size="13" font-weight="800" fill="${b}" letter-spacing="1.5">${c.multi ? 'TODAY’S UPDATE' : c.done ? 'COMPLETE' : `DAY ${c.day} / ${c.days}`}</text>
      <text x="44" y="84" font-size="28" font-weight="800" fill="#1A1410">${esc(name)}</text>
      <text x="532" y="80" text-anchor="end" font-size="32" font-weight="900" fill="#1A1410">${fmt(c.value)}<tspan font-size="14" font-weight="800" dx="4">${esc(c.unit.toUpperCase())}</tspan></text>
      <circle cx="568" cy="61" r="21" fill="${a}" stroke="#fff" stroke-width="3"/>${icon(c.icon, 568, 61, 24)}
    </g>
    <g transform="${L(.2)}">
      <rect x="24" y="${c.multi ? 520 : 604}" width="${W - 48}" height="${c.multi ? 330 : 246}" rx="22" fill="rgba(255,255,255,.9)"/>
      <rect x="44" y="${c.multi ? 538 : 616}" width="${W - 88}" height="26" rx="13" fill="${mix(a, .55)}"/>
      <text x="${W / 2}" y="${c.multi ? 558 : 634}" text-anchor="middle" font-size="14" font-weight="700" font-style="italic" fill="#1A1410">${esc(c.multi ? 'My challenges today' : c.title)}${city ? ` · ${esc(city)}` : ''}${c.multi ? '' : ` · of ${fmt(c.target)} ${esc(c.unit)}`}</text>
      ${rows}
      <text x="${W / 2}" y="${c.multi ? 788 : 762}" text-anchor="middle" font-size="19" font-weight="700" font-style="italic" fill="#3A2A20">“${esc(QUOTES[quote] ?? QUOTES[0])}”</text>
      ${c.multi ? '' : `<rect x="40" y="780" width="${W - 80}" height="54" rx="27" fill="${BRAND}"/>
      <text x="100" y="814" font-size="21" font-weight="800" fill="#fff">Namdhari Fitness Connect</text>
      <text x="${W - 58}" y="813" text-anchor="end" font-size="13" font-weight="800" fill="rgba(255,255,255,.85)">No. ${pad3(Math.min(c.day, c.days))}/${pad3(c.days)}</text>`}
    </g>`;
}
// The multi card puts the brand strip at the very bottom.
const LOGO = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(appIcon);
const logoTag = (c: CardData, o: { x: number; y: number }) => `<g transform="translate(${o.x * .2} ${o.y * .2})"><image href="${LOGO}" x="${c.multi ? 50 : 46}" y="${c.multi ? 808 : 785}" width="${c.multi ? 32 : 44}" height="${c.multi ? 32 : 44}"/></g>`;
const multiBrand = (c: CardData) => (c.multi ? `<rect x="40" y="804" width="${W - 80}" height="40" rx="20" fill="${BRAND}"/><text x="92" y="830" font-size="16" font-weight="800" fill="#fff">Namdhari Fitness Connect</text>` : '');

const loadImg = (src: string, cors = false) => new Promise<HTMLImageElement>((res, rej) => {
  const i = new Image(); if (cors) i.crossOrigin = 'anonymous';
  i.onload = () => res(i); i.onerror = rej; i.src = src;
});
const svgUrl = (inner: string, w: number, h: number, vb = `0 0 ${W} ${H}`) =>
  'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}" font-family="Sora, Figtree, system-ui, sans-serif">${inner}</svg>`);

/** Save or share the card as a PNG, 1080 × 1350 (Instagram portrait): the share sheet on phones, a download elsewhere. */
export async function shareCardImage(c: CardData, name: string, city: string | null, quote: number) {
  const cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 1350;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(540, 470, 50, 540, 675, 900);
  g.addColorStop(0, mix(BRAND, .2)); g.addColorStop(1, '#2A0E1A');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1350);
  const X = 90, Y = 47, S = 900 / W; // card placement on the canvas
  let photo: HTMLImageElement | null = null;
  if (c.photo) { try { photo = await loadImg(c.photo, true); } catch { photo = null; } }
  ctx.drawImage(await loadImg(svgUrl(baseSvg(c, undefined, !!photo), W, H)), X, Y, W * S, H * S);
  if (photo) {
    const x = X + 14 * S, y = Y + 14 * S, w = (W - 28) * S, h = (H - 28) * S, s = Math.max(w / photo.width, h / photo.height);
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 24 * S); ctx.clip();
    ctx.drawImage(photo, x + (w - photo.width * s) / 2, y + (h - photo.height * s) / 2, photo.width * s, photo.height * s);
    ctx.restore();
  }
  ctx.drawImage(await loadImg(svgUrl(panelsSvg(c, name, city, quote) + multiBrand(c), W, H)), X, Y, W * S, H * S);
  const [lx, ly, ls] = c.multi ? [50, 808, 32] : [46, 785, 44];
  ctx.drawImage(await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(appIcon)), X + lx * S, Y + ly * S, ls * S, ls * S);
  const blob: Blob = await new Promise((r) => cv.toBlob((b) => r(b!), 'image/png'));
  const file = new File([blob], `${(c.multi ? 'my-challenges' : c.title).replace(/[^\w]+/g, '-').toLowerCase()}-card.png`, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch { /* cancelled: save instead */ } }
  const el = document.createElement('a');
  el.href = URL.createObjectURL(blob); el.download = file.name;
  document.body.appendChild(el); el.click(); el.remove();
  setTimeout(() => URL.revokeObjectURL(el.href), 4000);
}

let gyroOn = false;
const HINT = 'ndf-card-hint-seen';
const needsGyroPermission = () => typeof (globalThis.DeviceOrientationEvent as unknown as { requestPermission?: unknown })?.requestPermission === 'function';
const gyroListeners = new Set<() => void>();
/**
 * Motion is on by default. Android and most phones just work. iPhones only allow it after the person taps
 * something once, so the first tap anywhere on the page asks (one time), and every card starts moving.
 */
export function enableMotion() {
  if (gyroOn || !needsGyroPermission()) { gyroOn = true; return; }
  const ask = async () => {
    document.removeEventListener('touchend', ask, true); document.removeEventListener('click', ask, true);
    try {
      const r = await (DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission();
      if (r === 'granted') { gyroOn = true; gyroListeners.forEach((f) => f()); }
    } catch { /* touch only */ }
  };
  document.addEventListener('touchend', ask, true); document.addEventListener('click', ask, true);
}

/**
 * Glitter: flakes of different sizes at three depths. Deeper flakes slide less as the card tilts (parallax),
 * and each flake flashes a rainbow colour only when the light catches its angle, like real holo glitter.
 */
function Glitter({ tilt, seed }: { tilt: React.MutableRefObject<{ x: number; y: number }>; seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const c2 = cv.getContext('2d'); if (!c2) return;
    const ctx: CanvasRenderingContext2D = c2;
    let r = seed || 7; const rnd = () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296;
    const flakes = Array.from({ length: 170 }, () => {
      const big = rnd() < .16;
      return { x: rnd(), y: rnd(), s: big ? 2.6 + rnd() * 3 : .7 + rnd() * 1.4, d: [.35, .7, 1.1][Math.floor(rnd() * 3)], a: rnd() * Math.PI * 2, h: rnd() * 360, big };
    });
    let raf = 0, seen = true, w = 0, h = 0, dpr = 1, last = '';
    const size = () => { dpr = Math.min(2, devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; last = ''; };
    size();
    const ro = new ResizeObserver(size); ro.observe(cv);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) loop(); }, { threshold: 0 });
    io.observe(cv);
    const star = (x: number, y: number, s: number) => {
      ctx.beginPath();
      ctx.moveTo(x, y - s * 2.4); ctx.quadraticCurveTo(x + s * .35, y - s * .35, x + s * 2.4, y); ctx.quadraticCurveTo(x + s * .35, y + s * .35, x, y + s * 2.4);
      ctx.quadraticCurveTo(x - s * .35, y + s * .35, x - s * 2.4, y); ctx.quadraticCurveTo(x - s * .35, y - s * .35, x, y - s * 2.4); ctx.fill();
    };
    function loop() {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!seen) return;
        const { x: tx, y: ty } = tilt.current;
        const key = `${tx.toFixed(2)},${ty.toFixed(2)},${w}`;
        if (key !== last) {
          last = key;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);
          const phase = (ty * .11 + tx * .085) * Math.PI; // where the light is
          for (const f of flakes) {
            const px = f.x * w + ty * f.d * 1.1, py = f.y * h - tx * f.d * 1.1;
            const lit = Math.pow(Math.max(0, Math.cos(f.a - phase)), f.big ? 6 : 10);
            const a = .22 + lit * .78;
            const hue = (f.h + phase * 120 + f.a * 40) % 360;
            ctx.fillStyle = `hsla(${hue}, 100%, ${70 + lit * 25}%, ${a})`;
            if (f.big) {
              if (lit > .25) { ctx.shadowColor = `hsla(${hue}, 100%, 70%, ${lit})`; ctx.shadowBlur = 12 * lit; }
              star(px, py, f.s * (.6 + lit * .7));
              ctx.shadowBlur = 0;
            } else { ctx.beginPath(); ctx.arc(px, py, f.s * (.7 + lit * .6), 0, Math.PI * 2); ctx.fill(); }
          }
        }
        loop();
      });
    }
    loop();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [seed, tilt]);
  return <canvas ref={ref} className="glitter" aria-hidden="true" />;
}

export function Card3D({ c, name, city, quote, live = true, hint = false }: { c: CardData; name: string; city: string | null; quote: number; live?: boolean; hint?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [t, setT] = useState({ x: 0, y: 0, on: false });
  const drag = useRef(false);
  const [showHint, setShowHint] = useState(() => { try { return hint && !localStorage.getItem(HINT); } catch { return hint; } });
  const [gyro, setGyro] = useState(gyroOn || !needsGyroPermission());
  const tiltRef = useRef({ x: 0, y: 0 });
  tiltRef.current = { x: t.x, y: t.y };
  useEffect(() => { enableMotion(); const f = () => setGyro(true); gyroListeners.add(f); return () => { gyroListeners.delete(f); }; }, []);

  useEffect(() => {
    if (!live || !gyro) return;
    const el = ref.current;
    let seen = false, base: { b: number; g: number } | null = null;
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { threshold: .4 });
    if (el) io.observe(el);
    const on = (e: DeviceOrientationEvent) => {
      if (!seen || drag.current || e.beta === null || e.gamma === null) return;
      base ??= { b: e.beta, g: e.gamma };
      base = { b: base.b * .97 + e.beta * .03, g: base.g * .97 + e.gamma * .03 };
      setT({ x: Math.max(-24, Math.min(24, (e.beta - base.b) * -1.6)), y: Math.max(-24, Math.min(24, (e.gamma - base.g) * 1.6)), on: true });
    };
    window.addEventListener('deviceorientation', on);
    return () => { window.removeEventListener('deviceorientation', on); io.disconnect(); };
  }, [live, gyro]);

  const used = () => { if (showHint) { setShowHint(false); try { localStorage.setItem(HINT, '1'); } catch { /* ignore */ } } };
  const askGyro = async () => {
    if (gyro) return;
    try { const r = await (DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission(); if (r === 'granted') { gyroOn = true; setGyro(true); } } catch { /* touch only */ }
  };
  const move = (x: number, y: number) => {
    const r = ref.current!.getBoundingClientRect();
    setT({ x: ((y - r.top) / r.height - .5) * -36, y: ((x - r.left) / r.width - .5) * 40, on: true });
  };
  const o = { x: t.y * .9, y: -t.x * .9 }; // layer offsets in card units
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const base = useMemo(() => baseSvg(c, o, !!c.photo, uid), [c, o.x, o.y, uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const panels = useMemo(() => panelsSvg(c, name, city, quote, o) + multiBrand(c) + logoTag(c, o), [c, name, city, quote, o.x, o.y]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="v-tcg-wrap">
      <div ref={ref} className={`v-holo${t.on ? ' on' : ''}${showHint ? ' wobble' : ''}`} role="img"
        aria-label={`${name}'s card: ${c.multi ? `${c.multi.length} challenges` : c.title}, ${Math.floor(c.pct)}% done. “${QUOTES[quote]}”`}
        style={{ ['--rx' as string]: `${t.x}deg`, ['--ry' as string]: `${t.y}deg`, ['--mx' as string]: `${50 + t.y * 2.4}%`, ['--my' as string]: `${50 - t.x * 2.4}%`, ['--hyp' as string]: `${Math.min(1, Math.hypot(t.x, t.y) / 16)}` }}
        onPointerDown={(e) => { used(); askGyro(); drag.current = true; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); move(e.clientX, e.clientY); }}
        onPointerMove={(e) => { if (drag.current || e.pointerType === 'mouse') move(e.clientX, e.clientY); }}
        onPointerUp={() => { drag.current = false; setT({ x: 0, y: 0, on: false }); }}
        onPointerCancel={() => { drag.current = false; setT({ x: 0, y: 0, on: false }); }}
        onPointerLeave={() => { if (!drag.current) setT({ x: 0, y: 0, on: false }); }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="layer" aria-hidden="true" dangerouslySetInnerHTML={{ __html: base }} />
        {c.photo ? <div className="photo" style={{ backgroundImage: `url("${c.photo}")`, transform: `translate(${o.x * -.3}px, ${o.y * -.3}px) scale(1.04)` }} /> : null}
        <div className="foil" aria-hidden="true" />
        <Glitter tilt={tiltRef} seed={uid.length * 97 + c.title.length * 31} />
        <svg viewBox={`0 0 ${W} ${H}`} className="layer front" aria-hidden="true" dangerouslySetInnerHTML={{ __html: panels }} />
        <div className="sheen" aria-hidden="true" />
        <div className="gloss" aria-hidden="true" />
        <div className="glare" aria-hidden="true" />
      </div>
      {showHint ? (
        <div className="v-tcg-hint" aria-hidden="true"><span className="hand">👆</span>Tilt your phone or drag the card</div>
      ) : null}
    </div>
  );
}
