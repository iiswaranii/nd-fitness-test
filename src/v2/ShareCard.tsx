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
    : movesOf(c).map((m, i) => {
      const y = 604 + i * 48;
      return `<circle cx="62" cy="${y}" r="16" fill="${a}"/>${icon(m.icon, 62, y, 19)}
        <text x="90" y="${y + 8}" font-size="22" font-weight="800" fill="#1A1410">${esc(m.name)}</text>
        <text x="574" y="${y + 9}" text-anchor="end" font-size="26" font-weight="800" fill="#1A1410">${esc(m.value)}</text>`;
    }).join('');
  return `<g transform="${L(.35)}">
      <rect x="24" y="24" width="${W - 48}" height="74" rx="18" fill="rgba(255,255,255,.82)"/>
      <text x="44" y="52" font-size="13" font-weight="800" fill="${b}" letter-spacing="1.5">${c.multi ? 'TODAY’S UPDATE' : c.done ? 'COMPLETE' : `DAY ${c.day} / ${c.days}`}</text>
      <text x="44" y="84" font-size="28" font-weight="800" fill="#1A1410">${esc(name)}</text>
      <text x="532" y="80" text-anchor="end" font-size="32" font-weight="900" fill="#1A1410">${fmt(c.value)}<tspan font-size="14" font-weight="800" dx="4">${esc(c.unit.toUpperCase())}</tspan></text>
      <circle cx="568" cy="61" r="21" fill="${a}" stroke="#fff" stroke-width="3"/>${icon(c.icon, 568, 61, 24)}
    </g>
    <g transform="${L(.2)}">
      <rect x="24" y="${c.multi ? 520 : 528}" width="${W - 48}" height="${c.multi ? 330 : 322}" rx="22" fill="rgba(255,255,255,.86)"/>
      <rect x="44" y="${c.multi ? 538 : 546}" width="${W - 88}" height="30" rx="15" fill="${mix(a, .55)}"/>
      <text x="${W / 2}" y="${c.multi ? 558 : 566}" text-anchor="middle" font-size="14" font-weight="700" font-style="italic" fill="#1A1410">${esc(c.multi ? 'My challenges today' : c.title)}${city ? ` · ${esc(city)}` : ''}${c.multi ? '' : ` · of ${fmt(c.target)} ${esc(c.unit)}`}</text>
      ${rows}
      <text x="${W / 2}" y="${c.multi ? 788 : 768}" text-anchor="middle" font-size="19" font-weight="700" font-style="italic" fill="#3A2A20">“${esc(QUOTES[quote] ?? QUOTES[0])}”</text>
      ${c.multi ? '' : `<rect x="40" y="790" width="${W - 80}" height="44" rx="22" fill="${BRAND}"/>
      <text x="92" y="818" font-size="17" font-weight="800" fill="#fff">Namdhari Fitness Connect</text>
      <text x="${W - 56}" y="818" text-anchor="end" font-size="13" font-weight="800" fill="rgba(255,255,255,.85)">No. ${pad3(Math.min(c.day, c.days))}/${pad3(c.days)}</text>`}
    </g>`;
}
// The multi card puts the brand strip at the very bottom.
const LOGO = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(appIcon);
const logoTag = (c: CardData, o: { x: number; y: number }) => `<g transform="translate(${o.x * .2} ${o.y * .2})"><image href="${LOGO}" x="50" y="${c.multi ? 808 : 795}" width="32" height="32"/></g>`;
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
  const ly = c.multi ? 808 : 795;
  ctx.drawImage(await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(appIcon)), X + 50 * S, Y + ly * S, 32 * S, 32 * S);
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

export function Card3D({ c, name, city, quote, live = true, hint = false }: { c: CardData; name: string; city: string | null; quote: number; live?: boolean; hint?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [t, setT] = useState({ x: 0, y: 0, on: false });
  const drag = useRef(false);
  const [showHint, setShowHint] = useState(() => { try { return hint && !localStorage.getItem(HINT); } catch { return hint; } });
  const [gyro, setGyro] = useState(gyroOn || !needsGyroPermission());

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
      setT({ x: Math.max(-16, Math.min(16, (e.beta - base.b) * -.9)), y: Math.max(-18, Math.min(18, (e.gamma - base.g) * .9)), on: true });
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
    setT({ x: ((y - r.top) / r.height - .5) * -24, y: ((x - r.left) / r.width - .5) * 28, on: true });
  };
  const o = { x: t.y * .9, y: -t.x * .9 }; // layer offsets in card units
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const base = useMemo(() => baseSvg(c, o, !!c.photo, uid), [c, o.x, o.y, uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const panels = useMemo(() => panelsSvg(c, name, city, quote, o) + multiBrand(c) + logoTag(c, o), [c, name, city, quote, o.x, o.y]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="v-tcg-wrap">
      <div ref={ref} className={`v-holo${t.on ? ' on' : ''}${showHint ? ' wobble' : ''}`} role="img"
        aria-label={`${name}'s card: ${c.multi ? `${c.multi.length} challenges` : c.title}, ${Math.floor(c.pct)}% done. “${QUOTES[quote]}”`}
        style={{ ['--rx' as string]: `${t.x}deg`, ['--ry' as string]: `${t.y}deg`, ['--mx' as string]: `${50 + t.y * 2.6}%`, ['--my' as string]: `${50 - t.x * 2.6}%`, ['--hyp' as string]: `${Math.min(1, Math.hypot(t.x, t.y) / 14)}` }}
        onPointerDown={(e) => { used(); askGyro(); drag.current = true; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); move(e.clientX, e.clientY); }}
        onPointerMove={(e) => { if (drag.current || e.pointerType === 'mouse') move(e.clientX, e.clientY); }}
        onPointerUp={() => { drag.current = false; setT({ x: 0, y: 0, on: false }); }}
        onPointerCancel={() => { drag.current = false; setT({ x: 0, y: 0, on: false }); }}
        onPointerLeave={() => { if (!drag.current) setT({ x: 0, y: 0, on: false }); }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="layer" aria-hidden="true" dangerouslySetInnerHTML={{ __html: base }} />
        {c.photo ? <div className="photo" style={{ backgroundImage: `url("${c.photo}")`, transform: `translate(${o.x * -.3}px, ${o.y * -.3}px) scale(1.04)` }} /> : null}
        <div className="foil" aria-hidden="true" />
        <div className="stars" aria-hidden="true" />
        <svg viewBox={`0 0 ${W} ${H}`} className="layer front" aria-hidden="true" dangerouslySetInnerHTML={{ __html: panels }} />
        <div className="glare" aria-hidden="true" />
      </div>
      {showHint ? (
        <div className="v-tcg-hint" aria-hidden="true"><span className="hand">👆</span>{needsGyroPermission() && !gyro ? 'Tap the card, then tilt your phone' : 'Drag the card or tilt your phone'}</div>
      ) : needsGyroPermission() && !gyro && live ? (
        <button className="v-tcg-hint" onClick={askGyro}>✨ Turn on tilt</button>
      ) : null}
    </div>
  );
}
