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
      ${c.multi ? '' : `<rect x="40" y="780" width="${W - 80}" height="54" rx="27" fill="${BRAND}"/><rect x="40" y="780" width="${W - 80}" height="27" rx="13.5" fill="#fff" opacity=".12"/>
      <text x="${W / 2 + 24}" y="816" text-anchor="middle" font-size="24" font-weight="900" fill="#fff" letter-spacing=".5">Namdhari Fitness Connect</text>`}
    </g>`;
}
// The multi card puts the brand strip at the very bottom.
const LOGO = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(appIcon);
const logoTag = (c: CardData, o: { x: number; y: number }) => `<g transform="translate(${o.x * .2} ${o.y * .2})"><image href="${LOGO}" x="${c.multi ? 50 : 46}" y="${c.multi ? 808 : 785}" width="${c.multi ? 32 : 44}" height="${c.multi ? 32 : 44}"/></g>`;
const multiBrand = (c: CardData) => (c.multi ? `<rect x="40" y="804" width="${W - 80}" height="40" rx="20" fill="${BRAND}"/><text x="${W / 2 + 20}" y="831" text-anchor="middle" font-size="20" font-weight="900" fill="#fff" letter-spacing=".5">Namdhari Fitness Connect</text>` : '');

const loadImg = (src: string, cors = false) => new Promise<HTMLImageElement>((res, rej) => {
  const i = new Image(); if (cors) i.crossOrigin = 'anonymous';
  i.onload = () => res(i); i.onerror = rej; i.src = src;
});
const svgUrl = (inner: string, w: number, h: number, vb = `0 0 ${W} ${H}`) =>
  'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif">${inner}</svg>`);

/** Save or share the card as a PNG, 1080 × 1350 (Instagram portrait): the share sheet on phones, a download elsewhere. */
/**
 * The card as a picture for Instagram/WhatsApp (1080 × 1350): app logo and name on top, the card in the
 * middle, and an invitation to join at the bottom, so every shared card also tells people about the app.
 */
export async function cardImage(c: CardData, name: string, city: string | null, quote: number): Promise<File> {
  // 9:16 (1080 × 1920): the size of an Instagram story or reel, WhatsApp status and most phone screens.
  const CVW = 1080, CVH = 1920;
  const cv = document.createElement('canvas');
  cv.width = CVW; cv.height = CVH;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, CVW, CVH);
  g.addColorStop(0, '#3A0F24'); g.addColorStop(.55, '#1E0B18'); g.addColorStop(1, '#0E0A14');
  ctx.fillStyle = g; ctx.fillRect(0, 0, CVW, CVH);
  const glow = ctx.createRadialGradient(540, 950, 60, 540, 950, 820);
  glow.addColorStop(0, 'rgba(232,51,110,.42)'); glow.addColorStop(1, 'rgba(232,51,110,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, CVW, CVH);
  const font = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  // Header (kept below the top 250 px, where Instagram puts its own bar)
  const logo = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(appIcon));
  ctx.save(); ctx.beginPath(); ctx.roundRect(90, 172, 104, 104, 28); ctx.clip(); ctx.drawImage(logo, 90, 172, 104, 104); ctx.restore();
  ctx.fillStyle = '#fff'; ctx.font = `800 50px ${font}`; ctx.textBaseline = 'alphabetic';
  ctx.fillText('Namdhari Fitness Connect', 220, 226);
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = `600 29px ${font}`;
  ctx.fillText('Fitness and healthy-habit challenges', 220, 266);
  // The card
  const CW = 900, S = CW / W, CH = H * S, X = (CVW - CW) / 2, Y = 330;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 70; ctx.shadowOffsetY = 28;
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.roundRect(X, Y, CW, CH, 34 * S); ctx.fill(); ctx.restore();
  let photo: HTMLImageElement | null = null;
  if (c.photo) { try { photo = await loadImg(c.photo, true); } catch { photo = null; } }
  ctx.drawImage(await loadImg(svgUrl(baseSvg(c, undefined, !!photo), W, H)), X, Y, CW, CH);
  if (photo) {
    const x = X + 14 * S, y = Y + 14 * S, w = (W - 28) * S, h = (H - 28) * S, k = Math.max(w / photo.width, h / photo.height);
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 24 * S); ctx.clip();
    ctx.drawImage(photo, x + (w - photo.width * k) / 2, y + (h - photo.height * k) / 2, photo.width * k, photo.height * k);
    ctx.restore();
  }
  ctx.drawImage(await loadImg(svgUrl(panelsSvg(c, name, city, quote) + multiBrand(c), W, H)), X, Y, CW, CH);
  const [lx, ly, ls] = c.multi ? [50, 808, 32] : [46, 785, 44];
  ctx.drawImage(logo, X + lx * S, Y + ly * S, ls * S, ls * S);
  // Footer invitation (kept above the bottom 250 px, where the reply bar sits)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff'; ctx.font = `800 40px ${font}`;
  ctx.fillText('Join the challenge on', 540, Y + CH + 96);
  ctx.fillStyle = '#FF6E9C'; ctx.font = `900 52px ${font}`;
  ctx.fillText('Namdhari Fitness Connect', 540, Y + CH + 158);
  ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.font = `600 28px ${font}`;
  ctx.fillText('Walk · run · ride · healthy habits · together', 540, Y + CH + 206);
  const blob: Blob = await new Promise((r) => cv.toBlob((b) => r(b!), 'image/png'));
  return new File([blob], `${(c.multi ? 'my-challenges' : c.title).replace(/[^\w]+/g, '-').toLowerCase()}-card.png`, { type: 'image/png' });
}

export const canShareFiles = () => {
  try { return !!(navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }).canShare?.({ files: [new File([''], 'x.png', { type: 'image/png' })] }); } catch { return false; }
};

/** Download the picture to the phone / computer. */
export async function downloadCardImage(c: CardData, name: string, city: string | null, quote: number) {
  const file = await cardImage(c, name, city, quote);
  const el = document.createElement('a');
  el.href = URL.createObjectURL(file); el.download = file.name;
  document.body.appendChild(el); el.click(); el.remove();
  setTimeout(() => URL.revokeObjectURL(el.href), 4000);
}

/** Open the phone's share sheet (Instagram, WhatsApp…), or download where sharing isn't available. */
export async function shareCardImage(c: CardData, name: string, city: string | null, quote: number) {
  const file = await cardImage(c, name, city, quote);
  if (canShareFiles()) {
    try { await navigator.share({ files: [file], text: 'My progress on Namdhari Fitness Connect 💪' }); return; }
    catch (e) { if ((e as Error)?.name === 'AbortError') return; }
  }
  const el = document.createElement('a');
  el.href = URL.createObjectURL(file); el.download = file.name;
  document.body.appendChild(el); el.click(); el.remove();
  setTimeout(() => URL.revokeObjectURL(el.href), 4000);
}

const HINT = 'ndf-card-hint-seen';

/**
 * Holo glitter, like the "sparkle" foil on real cards: a dense field of tiny grains over the whole card plus a
 * few bigger star flakes. Every grain has its own facet angle, so as the card tilts different grains catch the
 * light and flash in rainbow colours, brightest along a band of light that sweeps across the card. Grains sit at
 * three depths and slide by different amounts, which gives the glitter real depth. Redrawn only when the tilt changes.
 */
function Glitter({ x, y, seed, photo }: { x: number; y: number; seed: number; photo: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ver, setVer] = useState(0);
  const st = useRef<{ grains: Float32Array; stars: { x: number; y: number; s: number; d: number; a: number; h: number }[]; w: number; h: number; dpr: number } | null>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    let r = seed || 7; const rnd = () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296;
    const N = 5200, g = new Float32Array(N * 5); // x, y, depth, facet angle, size
    for (let i = 0; i < N; i++) { g[i * 5] = rnd(); g[i * 5 + 1] = rnd(); g[i * 5 + 2] = [.3, .65, 1][Math.floor(rnd() * 3)]; g[i * 5 + 3] = rnd() * Math.PI * 2; g[i * 5 + 4] = .7 + rnd() * 1.1; }
    const stars: { x: number; y: number; s: number; d: number; a: number; h: number }[] = [];
    const size = () => { const dpr = Math.min(2, devicePixelRatio || 1); const w = cv.clientWidth, h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; st.current = { grains: g, stars, w, h, dpr }; setVer((v) => v + 1); };
    size();
    const ro = new ResizeObserver(() => { size(); }); ro.observe(cv);
    return () => ro.disconnect();
  }, [seed]);
  useEffect(() => {
    const cv = ref.current, S = st.current; if (!cv || !S) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    const raf = requestAnimationFrame(() => {
      const { grains: g, w, h, dpr } = S;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.save(); ctx.beginPath(); ctx.roundRect(0, 0, w, h, w * .054); ctx.clip();
      const phase = (y * .075 + x * .06) * Math.PI;       // which facets face the light
      const band = .5 + y / 34 - x / 40;                 // where the light band crosses the card
      const hyp = Math.min(1, Math.hypot(x, y) / 16);
      const base = photo ? 0 : .2;
      for (let i = 0; i < g.length; i += 5) {
        const gx = g[i], gy = g[i + 1], d = g[i + 2], fa = g[i + 3], gs = g[i + 4];
        const u = gx * .62 + gy * .38;
        const inBand = Math.exp(-((u - band) ** 2) / .02);
        const lit = Math.pow(Math.max(0, Math.cos(fa - phase)), 8) * (.3 + inBand * (.5 + hyp * .6));
        const a = base * (.3 + inBand * .7) + lit * (photo ? Math.min(1, hyp * 1.6) : 1);
        if (a < .045) continue;
        const hue = (fa * 57.3 + u * 220 + phase * 90) % 360;
        ctx.fillStyle = `hsla(${hue}, 90%, ${52 + lit * 40}%, ${Math.min(1, a)})`;
        const sz = gs * (lit > .4 ? 1.6 : 1);
        ctx.fillRect(gx * w + y * d * .9, gy * h - x * d * .9, sz, sz);
      }
      ctx.restore();
    });
    return () => cancelAnimationFrame(raf);
  }, [x, y, photo, ver]);
  return <canvas ref={ref} className="glitter" aria-hidden="true" />;
}

export function Card3D({ c, name, city, quote, hint = false }: { c: CardData; name: string; city: string | null; quote: number; live?: boolean; hint?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [t, setT] = useState({ x: 0, y: 0, on: false });
  const drag = useRef(false);
  const [showHint, setShowHint] = useState(() => { try { return hint && !localStorage.getItem(HINT); } catch { return hint; } });
  const used = () => { if (showHint) { setShowHint(false); try { localStorage.setItem(HINT, '1'); } catch { /* ignore */ } } };
  const move = (x: number, y: number) => {
    const r = ref.current!.getBoundingClientRect();
    setT({ x: Math.max(-22, Math.min(22, ((y - r.top) / r.height - .5) * -36)), y: Math.max(-22, Math.min(22, ((x - r.left) / r.width - .5) * 40)), on: true });
  };
  const o = { x: t.y * .9, y: -t.x * .9 }; // layer offsets in card units
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const base = useMemo(() => baseSvg(c, o, !!c.photo, uid), [c, o.x, o.y, uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const panels = useMemo(() => panelsSvg(c, name, city, quote, o) + multiBrand(c) + logoTag(c, o), [c, name, city, quote, o.x, o.y]); // eslint-disable-line react-hooks/exhaustive-deps
  const mx = 50 + Math.max(-24, Math.min(24, t.y)) * 1.4, my = 50 - Math.max(-24, Math.min(24, t.x)) * 1.4;

  return (
    <div className="v-tcg-wrap">
      <div ref={ref} className={`v-holo${t.on ? ' on' : ''}${showHint ? ' wobble' : ''}${c.photo ? ' has-photo' : ''}`} role="img"
        aria-label={`${name}'s card: ${c.multi ? `${c.multi.length} challenges` : c.title}, ${Math.floor(c.pct)}% done. “${QUOTES[quote]}”`}
        style={{ ['--rx' as string]: `${t.x}deg`, ['--ry' as string]: `${t.y}deg`, ['--mx' as string]: `${mx}%`, ['--my' as string]: `${my}%`, ['--hyp' as string]: `${Math.min(1, Math.hypot(t.x, t.y) / 16)}` }}
        onPointerDown={(e) => { used(); drag.current = true; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); move(e.clientX, e.clientY); }}
        onPointerMove={(e) => { if (drag.current || e.pointerType === 'mouse') move(e.clientX, e.clientY); }}
        onPointerUp={() => { drag.current = false; setT({ x: 0, y: 0, on: false }); }}
        onPointerCancel={() => { drag.current = false; setT({ x: 0, y: 0, on: false }); }}
        onPointerLeave={() => { if (!drag.current) setT({ x: 0, y: 0, on: false }); }}>
        <div className="clip">
          <svg viewBox={`0 0 ${W} ${H}`} className="layer" aria-hidden="true" dangerouslySetInnerHTML={{ __html: base }} />
          {c.photo ? <div className="photo" style={{ backgroundImage: `url("${c.photo}")`, transform: `translate(${o.x * -.3}px, ${o.y * -.3}px) scale(1.05)` }} /> : null}
          <div className="foil" aria-hidden="true" />
          <svg viewBox={`0 0 ${W} ${H}`} className="layer front" aria-hidden="true" dangerouslySetInnerHTML={{ __html: panels }} />
          <Glitter x={t.x} y={t.y} seed={uid.length * 97 + c.title.length * 31} photo={!!c.photo} />
          <div className="sheen" aria-hidden="true" />
          <div className="gloss" aria-hidden="true" />
          <div className="glare" aria-hidden="true" />
        </div>
      </div>
      {showHint ? <div className="v-tcg-hint" aria-hidden="true"><span className="hand">👆</span>Drag the card to see it shine</div> : null}
    </div>
  );
}
