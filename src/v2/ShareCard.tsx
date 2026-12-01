import { useEffect, useRef, useState } from 'react';
import { ICON_PATHS } from '../components/Icon';
import appIcon from '../assets/app-icon.svg?raw';
import type { CardData } from './feedData';
import { QUOTES } from './feedData';

/**
 * Progress cards in the style of a collectible trading card: gold frame, name and big number on top, a picture
 * window (your photo, or the challenge's art), "moves" with numbers, a flavour line, and the app's logo.
 * The holo foil, sparkle and glare follow your finger or the phone's tilt.
 */
const HEX: Record<string, [string, string]> = {
  lime: ['#7CC21B', '#2F5A05'], coral: ['#F26A44', '#8A2410'], sky: ['#3D8CF0', '#0E3A78'], aqua: ['#17B5AA', '#065550'],
  lavender: ['#8A72F0', '#33228A'], sun: ['#F2B21B', '#8A5A00'], peach: ['#F28C2A', '#8A3D05'], rose: ['#EC5A8E', '#7A1438'],
  violet: ['#A660EE', '#4B1A85'], mint: ['#2DBF6C', '#0B5A30'], sand: ['#C99550', '#5E3E14'],
};
const BRAND = '#E8336E';
const fmt = (v: number) => (v % 1 ? v.toFixed(1) : v.toLocaleString('en-IN'));
const mix = (hex: string, w: number) => { // blend with white, w = share of white
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = (x: number) => Math.round(x + (255 - x) * w).toString(16).padStart(2, '0');
  return `#${f(r)}${f(g)}${f(b)}`;
};
const pad3 = (n: number) => String(n).padStart(3, '0');

type Move = { icon: string; name: string; value: string };
function movesOf(c: CardData): Move[] {
  const m: Move[] = [];
  if (c.streak) m.push({ icon: 'sparkle', name: 'Streak', value: `${c.streak} 🔥` });
  if (c.today !== undefined) m.push({ icon: 'sun', name: 'Today', value: `${Math.round(c.today)}%` });
  m.push({ icon: 'trophy', name: c.done ? 'Goal complete' : 'Progress', value: `${Math.floor(c.pct)}%` });
  return m.slice(0, 3);
}

/* Picture for saving and sharing: 1080 × 1350 (Instagram portrait). */
function frameSvg(c: CardData, name: string, city: string | null, quote: number, hasPhoto: boolean): string {
  const [a, b] = HEX[c.tone] ?? HEX.mint;
  const esc = (s: string) => s.replace(/[&<>"]/g, (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[k]!));
  const X = 90, Y = 47;
  const icon = (k: string, x: number, y: number, s: number) => `<g transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 24})" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON_PATHS[k] ?? ICON_PATHS.sparkle}"/></g>`;
  const moves = movesOf(c).map((mv, i) => {
    const y = Y + 800 + i * 80;
    return `<circle cx="${X + 92}" cy="${y}" r="28" fill="${a}"/>${icon(mv.icon, X + 92, y, 30)}
      <text x="${X + 140}" y="${y + 14}" font-size="40" font-weight="800" fill="#1A1410">${esc(mv.name)}</text>
      <text x="${X + 840}" y="${y + 16}" text-anchor="end" font-size="50" font-weight="800" fill="#1A1410">${esc(mv.value)}</text>`;
  }).join('');
  const L = 2 * Math.PI * 170;
  const art = hasPhoto ? '' : `<rect x="${X + 50}" y="${Y + 170}" width="800" height="520" fill="url(#art)"/>
    <circle cx="${X + 450}" cy="${Y + 430}" r="170" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="34"/>
    <circle cx="${X + 450}" cy="${Y + 430}" r="170" fill="none" stroke="#fff" stroke-width="34" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - Math.max(.5, c.pct) / 100)}" transform="rotate(-90 ${X + 450} ${Y + 430})"/>
    ${icon(c.icon, X + 450, Y + 430, 150)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350" font-family="Sora, Figtree, system-ui, sans-serif">
  <defs>
    <radialGradient id="bg" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="${mix(BRAND, .15)}"/><stop offset="1" stop-color="#2A0E1A"/></radialGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1A8"/><stop offset=".35" stop-color="#F4CE4A"/><stop offset=".7" stop-color="#E0A92A"/><stop offset="1" stop-color="#FFE58A"/></linearGradient>
    <linearGradient id="inner" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(a, .55)}"/><stop offset="1" stop-color="${mix(a, .82)}"/></linearGradient>
    <linearGradient id="art" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
    <linearGradient id="foil" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7ad9" stop-opacity="0"/><stop offset=".3" stop-color="#7af0ff" stop-opacity=".22"/><stop offset=".5" stop-color="#fff59a" stop-opacity=".28"/><stop offset=".7" stop-color="#ff8aa8" stop-opacity=".22"/><stop offset="1" stop-color="#8affc1" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="1080" height="1350" fill="url(#bg)"/>
  <rect x="${X}" y="${Y}" width="900" height="1256" rx="44" fill="url(#gold)"/>
  <rect x="${X + 22}" y="${Y + 22}" width="856" height="1212" rx="28" fill="url(#inner)"/>
  <text x="${X + 50}" y="${Y + 82}" font-size="26" font-weight="800" fill="${b}" letter-spacing="2">${c.done ? 'COMPLETE' : `DAY ${c.day} / ${c.days}`}</text>
  <text x="${X + 50}" y="${Y + 142}" font-size="60" font-weight="800" fill="#1A1410">${esc(name)}</text>
  <text x="${X + 770}" y="${Y + 140}" text-anchor="end" font-size="66" font-weight="900" fill="#1A1410">${fmt(c.value)}<tspan font-size="28" font-weight="800" dx="6">${esc(c.unit.toUpperCase())}</tspan></text>
  <circle cx="${X + 822}" cy="${Y + 118}" r="34" fill="${a}" stroke="#fff" stroke-width="4"/>${icon(c.icon, X + 822, Y + 118, 38)}
  ${art}
  <rect x="${X + 50}" y="${Y + 170}" width="800" height="520" fill="url(#foil)"/>
  <rect x="${X + 50}" y="${Y + 170}" width="800" height="520" fill="none" stroke="#D9DEE5" stroke-width="12"/>
  <rect x="${X + 70}" y="${Y + 702}" width="760" height="44" rx="22" fill="${mix(a, .35)}"/>
  <text x="${X + 450}" y="${Y + 732}" text-anchor="middle" font-size="24" font-weight="700" font-style="italic" fill="#1A1410">${esc(c.title)}${city ? ` · ${esc(city)}` : ''} · of ${fmt(c.target)} ${esc(c.unit)}</text>
  ${moves}
  <line x1="${X + 60}" y1="${Y + 1040}" x2="${X + 840}" y2="${Y + 1040}" stroke="${b}" stroke-opacity=".35" stroke-width="3"/>
  <text x="${X + 450}" y="${Y + 1098}" text-anchor="middle" font-size="36" font-weight="700" font-style="italic" fill="#2A1F18">“${esc(QUOTES[quote] ?? QUOTES[0])}”</text>
  <rect x="${X + 40}" y="${Y + 1140}" width="820" height="72" rx="36" fill="${BRAND}"/>
  <text x="${X + 134}" y="${Y + 1187}" font-size="30" font-weight="800" fill="#fff">Namdhari Fitness Connect</text>
  <text x="${X + 840}" y="${Y + 1187}" text-anchor="end" font-size="24" font-weight="800" fill="rgba(255,255,255,.85)">No. ${pad3(Math.min(c.day, c.days))}/${pad3(c.days)}</text>
</svg>`;
}

const loadImg = (src: string, cors = false) => new Promise<HTMLImageElement>((res, rej) => {
  const i = new Image(); if (cors) i.crossOrigin = 'anonymous';
  i.onload = () => res(i); i.onerror = rej; i.src = src;
});

/** Save or share the card as a PNG (the phone's share sheet when it can, so it goes straight to Instagram or WhatsApp). */
export async function shareCardImage(c: CardData, name: string, city: string | null, quote: number) {
  const cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 1350;
  const ctx = cv.getContext('2d')!;
  let photo: HTMLImageElement | null = null;
  if (c.photo) { try { photo = await loadImg(c.photo, true); } catch { photo = null; } }
  ctx.drawImage(await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(frameSvg(c, name, city, quote, !!photo))), 0, 0);
  if (photo) {
    const x = 140, y = 217, w = 800, h = 520, s = Math.max(w / photo.width, h / photo.height);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.drawImage(photo, x + (w - photo.width * s) / 2, y + (h - photo.height * s) / 2, photo.width * s, photo.height * s);
    ctx.restore();
    ctx.lineWidth = 12; ctx.strokeStyle = '#D9DEE5'; ctx.strokeRect(x, y, w, h);
  }
  ctx.drawImage(await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(appIcon)), 142, 1195, 64, 64);
  const blob: Blob = await new Promise((r) => cv.toBlob((b) => r(b!), 'image/png'));
  const file = new File([blob], `${c.title.replace(/[^\w]+/g, '-').toLowerCase()}-card.png`, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: c.title }); return; } catch { /* cancelled: fall back to saving */ } }
  const el = document.createElement('a');
  el.href = URL.createObjectURL(blob); el.download = file.name;
  document.body.appendChild(el); el.click(); el.remove();
  setTimeout(() => URL.revokeObjectURL(el.href), 4000);
}

/* The card on screen */
let gyroOn = false;
const HINT = 'ndf-card-hint-seen';
const needsGyroPermission = () => typeof (globalThis.DeviceOrientationEvent as unknown as { requestPermission?: unknown })?.requestPermission === 'function';

export function Card3D({ c, name, city, quote, live = true, hint = false }: { c: CardData; name: string; city: string | null; quote: number; live?: boolean; hint?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [t, setT] = useState({ x: 0, y: 0, on: false });
  const drag = useRef(false);
  const [showHint, setShowHint] = useState(() => { try { return hint && !localStorage.getItem(HINT); } catch { return hint; } });
  const [gyro, setGyro] = useState(gyroOn || !needsGyroPermission());
  const [a, b] = HEX[c.tone] ?? HEX.mint;

  useEffect(() => {
    if (!live || !gyro) return;
    const el = ref.current;
    let seen = false, base: { b: number; g: number } | null = null;
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { threshold: .4 });
    if (el) io.observe(el);
    const on = (e: DeviceOrientationEvent) => {
      if (!seen || drag.current || e.beta === null || e.gamma === null) return;
      base ??= { b: e.beta, g: e.gamma };
      // The resting position slowly follows how the phone is held, so the card reacts to movement, not posture.
      base = { b: base.b * .97 + e.beta * .03, g: base.g * .97 + e.gamma * .03 };
      setT({ x: Math.max(-16, Math.min(16, (e.beta - base.b) * -.9)), y: Math.max(-18, Math.min(18, (e.gamma - base.g) * .9)), on: true });
    };
    window.addEventListener('deviceorientation', on);
    return () => { window.removeEventListener('deviceorientation', on); io.disconnect(); };
  }, [live, gyro]);

  const used = () => { if (showHint) { setShowHint(false); try { localStorage.setItem(HINT, '1'); } catch { /* ignore */ } } };
  const askGyro = async () => {
    if (gyro) return;
    try {
      const r = await (DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission();
      if (r === 'granted') { gyroOn = true; setGyro(true); }
    } catch { /* stays touch-only */ }
  };
  const move = (x: number, y: number) => {
    const r = ref.current!.getBoundingClientRect();
    setT({ x: ((y - r.top) / r.height - .5) * -24, y: ((x - r.left) / r.width - .5) * 28, on: true });
  };
  const moves = movesOf(c);

  return (
    <div className="v-tcg-wrap">
      <div ref={ref} className={`v-tcg${t.on ? ' on' : ''}${showHint ? ' wobble' : ''}`} role="img"
        aria-label={`${name}'s card: ${c.title}, ${fmt(c.value)} of ${fmt(c.target)} ${c.unit}, ${Math.floor(c.pct)}% done. “${QUOTES[quote]}”`}
        style={{ ['--a' as string]: a, ['--b' as string]: b, ['--a2' as string]: mix(a, .55), ['--a3' as string]: mix(a, .82), ['--a4' as string]: mix(a, .35),
          ['--rx' as string]: `${t.x}deg`, ['--ry' as string]: `${t.y}deg`, ['--mx' as string]: `${50 + t.y * 2.6}%`, ['--my' as string]: `${50 - t.x * 2.6}%`,
          ['--hyp' as string]: `${Math.min(1, Math.hypot(t.x, t.y) / 14)}` }}
        onPointerDown={(e) => { used(); askGyro(); drag.current = true; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); move(e.clientX, e.clientY); }}
        onPointerMove={(e) => { if (drag.current || e.pointerType === 'mouse') move(e.clientX, e.clientY); }}
        onPointerUp={() => { drag.current = false; setT({ x: 0, y: 0, on: false }); }}
        onPointerCancel={() => { drag.current = false; setT({ x: 0, y: 0, on: false }); }}
        onPointerLeave={() => { if (!drag.current) setT({ x: 0, y: 0, on: false }); }}>
        <div className="frame">
          <div className="top">
            <div className="who"><small>{c.done ? 'COMPLETE' : `DAY ${c.day} / ${c.days}`}</small><b>{name}</b></div>
            <div className="hp"><b>{fmt(c.value)}</b><small>{c.unit.toUpperCase()}</small>
              <span className="type"><svg viewBox="0 0 24 24"><path d={ICON_PATHS[c.icon] ?? ICON_PATHS.sparkle} /></svg></span></div>
          </div>
          <div className="art">
            {c.photo ? <img src={c.photo} alt="" draggable={false} /> : (
              <div className="ill">
                <svg viewBox="0 0 200 200" aria-hidden="true">
                  <circle cx="100" cy="100" r="70" className="tr" />
                  <circle cx="100" cy="100" r="70" className="pr" strokeDasharray={2 * Math.PI * 70} strokeDashoffset={2 * Math.PI * 70 * (1 - Math.max(.5, c.pct) / 100)} />
                  <g transform="translate(64 64) scale(3)"><path d={ICON_PATHS[c.icon] ?? ICON_PATHS.sparkle} className="ico" /></g>
                </svg>
              </div>
            )}
            <div className="foil" aria-hidden="true" />
            <div className="sparkle" aria-hidden="true" />
          </div>
          <div className="strip">{c.title}{city ? ` · ${city}` : ''} · of {fmt(c.target)} {c.unit}</div>
          <div className="moves">
            {moves.map((m) => (
              <div key={m.name} className="mv">
                <span className="nrg"><svg viewBox="0 0 24 24"><path d={ICON_PATHS[m.icon]} /></svg></span>
                <b>{m.name}</b><span className="val">{m.value}</span>
              </div>
            ))}
          </div>
          <p className="flavor">“{QUOTES[quote] ?? QUOTES[0]}”</p>
          <div className="brand">
            <span className="logo" dangerouslySetInnerHTML={{ __html: appIcon.replace('<svg ', '<svg width="22" height="22" aria-hidden="true" ') }} />
            <b>Namdhari Fitness Connect</b>
            <small>No. {pad3(Math.min(c.day, c.days))}/{pad3(c.days)}</small>
          </div>
        </div>
        <div className="glare" aria-hidden="true" />
      </div>
      {showHint ? (
        <div className="v-tcg-hint" aria-hidden="true"><span className="hand">👆</span>{needsGyroPermission() && !gyro ? 'Tap the card, then tilt your phone' : 'Drag the card or tilt your phone'}</div>
      ) : needsGyroPermission() && !gyro && live ? (
        <button className="v-tcg-hint btn-like" onClick={askGyro}>✨ Turn on tilt</button>
      ) : null}
    </div>
  );
}
