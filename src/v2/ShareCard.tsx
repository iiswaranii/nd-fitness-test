import { useEffect, useRef, useState } from 'react';
import { ICON_PATHS } from '../components/Icon';
import type { CardData } from './feedData';
import { QUOTES } from './feedData';

const HEX: Record<string, [string, string]> = {
  lime: ['#7CC21B', '#2F5A05'], coral: ['#F26A44', '#8A2410'], sky: ['#3D8CF0', '#0E3A78'], aqua: ['#17B5AA', '#065550'],
  lavender: ['#8A72F0', '#33228A'], sun: ['#F2B21B', '#8A5A00'], peach: ['#F28C2A', '#8A3D05'], rose: ['#EC5A8E', '#7A1438'],
  violet: ['#A660EE', '#4B1A85'], mint: ['#2DBF6C', '#0B5A30'], sand: ['#C99550', '#5E3E14'],
};
const fmt = (v: number) => (v % 1 ? v.toFixed(1) : v.toLocaleString('en-IN'));

/** The card as a picture (SVG), used for the download/share image. 1080 × 1350, Instagram's portrait size. */
export function cardSvg(c: CardData, name: string, city: string | null, quote: number): string {
  const [a, b] = HEX[c.tone] ?? HEX.mint;
  const W = 1080, H = 1350, cx = 300, cy = 640;
  const ring = (r: number, w: number, p: number, col: string) => {
    const L = 2 * Math.PI * r;
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="${w}"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - Math.max(0.5, p) / 100)}" transform="rotate(-90 ${cx} ${cy})" ${p ? '' : 'opacity="0"'}/>`;
  };
  const esc = (s: string) => s.replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]!));
  const sparkles = Array.from({ length: 40 }, (_, i) => { const x = (i * 197) % W, y = (i * 331) % H, r = 2 + (i % 4); return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${0.08 + (i % 5) * 0.05}"/>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Sora, Figtree, system-ui, sans-serif">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
  <linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".18"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
  <rect width="${W}" height="${H}" rx="64" fill="url(#g)"/>${sparkles}<rect width="${W}" height="${H}" rx="64" fill="url(#s)"/>
  <g transform="translate(80 90) scale(2.6)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON_PATHS[c.icon] ?? ICON_PATHS.sparkle}"/></g>
  <text x="170" y="138" fill="#fff" font-size="40" font-weight="700">${esc(c.title)}</text>
  <text x="170" y="184" fill="rgba(255,255,255,.75)" font-size="30" font-weight="600">${c.done ? 'Challenge complete' : `Day ${c.day} of ${c.days}`}</text>
  ${ring(200, 44, c.pct, '#fff')}${c.today !== undefined ? ring(140, 36, c.today, '#FFE08A') : ''}
  <text x="${cx}" y="${cy + 22}" text-anchor="middle" fill="#fff" font-size="76" font-weight="800">${Math.floor(c.pct)}%</text>
  <text x="580" y="560" fill="#fff" font-size="120" font-weight="800">${fmt(c.value)}</text>
  <text x="584" y="620" fill="rgba(255,255,255,.8)" font-size="36" font-weight="600">of ${fmt(c.target)} ${esc(c.unit)}</text>
  ${c.streak ? `<text x="584" y="700" fill="#fff" font-size="36" font-weight="700">🔥 ${c.streak}-day streak</text>` : ''}
  ${c.today !== undefined ? `<text x="584" y="760" fill="rgba(255,255,255,.8)" font-size="32" font-weight="600">Today ${Math.round(c.today)}%</text>` : ''}
  <text x="80" y="1020" fill="#fff" font-size="64" font-weight="700" font-style="italic">“${esc(QUOTES[quote] ?? QUOTES[0])}”</text>
  <line x1="80" y1="1130" x2="1000" y2="1130" stroke="rgba(255,255,255,.25)" stroke-width="3"/>
  <text x="80" y="1210" fill="#fff" font-size="44" font-weight="700">${esc(name)}${city ? ` · ${esc(city)}` : ''}</text>
  <text x="80" y="1262" fill="rgba(255,255,255,.75)" font-size="30" font-weight="600">Namdhari Fitness Connect</text>
</svg>`;
}

/** Save or share the card as a PNG (the phone's share sheet when it can, so it goes straight to Instagram or WhatsApp). */
export async function shareCardImage(c: CardData, name: string, city: string | null, quote: number) {
  const svg = cardSvg(c, name, city, quote);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 1350;
  cv.getContext('2d')!.drawImage(img, 0, 0);
  const blob: Blob = await new Promise((r) => cv.toBlob((b) => r(b!), 'image/png'));
  const file = new File([blob], `${c.title.replace(/[^\w]+/g, '-').toLowerCase()}-card.png`, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: c.title }); return; } catch { /* cancelled: fall back to saving */ } }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

let gyroAsked = false;
/**
 * The card on screen: tilts in 3D when you drag it, or as you move the phone, with a shine that follows.
 */
export function Card3D({ c, name, city, quote, live = true }: { c: CardData; name: string; city: string | null; quote: number; live?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [a, b] = HEX[c.tone] ?? HEX.mint;

  useEffect(() => {
    if (!live) return;
    const el = ref.current;
    let seen = false;
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { threshold: .3 });
    if (el) io.observe(el);
    const on = (e: DeviceOrientationEvent) => {
      if (!seen || drag.current || e.beta === null || e.gamma === null) return;
      setTilt({ x: Math.max(-14, Math.min(14, (e.beta - 45) / 2.5)), y: Math.max(-16, Math.min(16, e.gamma / 2)) });
    };
    window.addEventListener('deviceorientation', on);
    return () => { window.removeEventListener('deviceorientation', on); io.disconnect(); };
  }, [live]);

  const askGyro = async () => {
    const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    if (!gyroAsked && typeof D?.requestPermission === 'function') { gyroAsked = true; try { await D.requestPermission(); } catch { /* fine without */ } }
  };
  const move = (x: number, y: number) => {
    const r = ref.current!.getBoundingClientRect();
    setTilt({ x: ((y - r.top) / r.height - .5) * -22, y: ((x - r.left) / r.width - .5) * 26 });
  };
  const R = 48, L = 2 * Math.PI * R, r2 = 34, L2 = 2 * Math.PI * r2;

  return (
    <div className="v-card3d-wrap">
      <div ref={ref} className="v-card3d" role="img"
        aria-label={`${name}'s card: ${c.title}, ${Math.floor(c.pct)}% done, ${fmt(c.value)} of ${fmt(c.target)} ${c.unit}. “${QUOTES[quote]}”`}
        style={{ ['--a' as string]: a, ['--b' as string]: b, ['--rx' as string]: `${tilt.x}deg`, ['--ry' as string]: `${tilt.y}deg`, ['--mx' as string]: `${50 + tilt.y * 3}%`, ['--my' as string]: `${50 - tilt.x * 3}%` }}
        onPointerDown={(e) => { askGyro(); drag.current = { x: e.clientX, y: e.clientY }; (e.target as Element).setPointerCapture?.(e.pointerId); move(e.clientX, e.clientY); }}
        onPointerMove={(e) => { if (drag.current || e.pointerType === 'mouse') move(e.clientX, e.clientY); }}
        onPointerUp={() => { drag.current = null; setTilt({ x: 0, y: 0 }); }}
        onPointerLeave={() => { if (!drag.current) setTilt({ x: 0, y: 0 }); }}>
        <div className="glitter" aria-hidden="true" />
        <div className="shine" aria-hidden="true" />
        <div className="in">
          <div className="hd">
            <svg viewBox="0 0 24 24" className="ico"><path d={ICON_PATHS[c.icon] ?? ICON_PATHS.sparkle} /></svg>
            <div><b>{c.title}</b><span>{c.done ? 'Challenge complete' : `Day ${c.day} of ${c.days}`}</span></div>
          </div>
          <div className="mid">
            <svg viewBox="0 0 120 120" className="rings">
              <circle cx="60" cy="60" r={R} className="tr" strokeWidth="12" />
              <circle cx="60" cy="60" r={R} className="pr" strokeWidth="12" strokeDasharray={L} strokeDashoffset={L * (1 - Math.max(.5, c.pct) / 100)} />
              {c.today !== undefined ? <>
                <circle cx="60" cy="60" r={r2} className="tr" strokeWidth="10" />
                <circle cx="60" cy="60" r={r2} className="pr2" strokeWidth="10" strokeDasharray={L2} strokeDashoffset={L2 * (1 - Math.max(.5, c.today) / 100)} style={{ opacity: c.today ? 1 : 0 }} />
              </> : null}
              <text x="60" y="66" textAnchor="middle">{Math.floor(c.pct)}%</text>
            </svg>
            <div className="nums">
              <b>{fmt(c.value)}</b>
              <span>of {fmt(c.target)} {c.unit}</span>
              {c.streak ? <em>🔥 {c.streak}-day streak</em> : null}
              {c.today !== undefined ? <small>Today {Math.round(c.today)}%</small> : null}
            </div>
          </div>
          <p className="q">“{QUOTES[quote] ?? QUOTES[0]}”</p>
          <div className="ft"><b>{name}{city ? ` · ${city}` : ''}</b><span>Namdhari Fitness Connect</span></div>
        </div>
      </div>
    </div>
  );
}
