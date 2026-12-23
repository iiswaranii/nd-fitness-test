import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ICON_PATHS } from '../components/Icon';
import appIcon from '../assets/app-icon.svg?raw';
import type { CardData, CardLayout } from './feedData';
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

/**
 * Colour themes: rich gradients (light → main → deep) with a metal edge. 'auto' uses the challenge's own colour.
 * Kept classy: warm golds, sunsets, greens and deep jewel tones; the dark ones carry gold so they never look flat.
 */
export const THEMES: { id: string; name: string; c?: [string, string, string]; metal: 'gold' | 'silver' }[] = [
  { id: 'auto', name: 'Challenge', metal: 'gold' },
  { id: 'saffron', name: 'Saffron', c: ['#FFD98A', '#F09A2C', '#8A3D0A'], metal: 'gold' },
  { id: 'sunset', name: 'Sunset', c: ['#FFC89A', '#E8606E', '#5A1636'], metal: 'gold' },
  { id: 'meadow', name: 'Meadow', c: ['#EEF0A0', '#8DBA5E', '#2C5A34'], metal: 'gold' },
  { id: 'emerald', name: 'Emerald', c: ['#8FE6C0', '#14907A', '#063A32'], metal: 'gold' },
  { id: 'rosegold', name: 'Rose gold', c: ['#FADBCB', '#D99A8C', '#7A4552'], metal: 'gold' },
  { id: 'plum', name: 'Plum', c: ['#E7C2FF', '#8D4BC6', '#33104F'], metal: 'silver' },
  { id: 'midnight', name: 'Midnight', c: ['#9DB0E0', '#33508F', '#0D1834'], metal: 'gold' },
  { id: 'onyx', name: 'Onyx', c: ['#9A948A', '#3B3833', '#121110'], metal: 'gold' },
];
/** Light, main and deep colour of a card. */
export const cardColors = (c: CardData) => colors(c);
function colors(c: CardData): [string, string, string] {
  const t = THEMES.find((x) => x.id === c.theme && x.c);
  if (t?.c) return t.c;
  const [a, b] = HEX[c.tone] ?? HEX.mint;
  return [mix(a, .2), a, b];
}
/** The app strip's colour: the app's pink, or the theme's deep shade when a colour theme is chosen. */
const brandOf = (c: CardData) => (c.theme && c.theme !== 'auto' ? colors(c)[2] : BRAND);
const metalOf = (c: CardData) => THEMES.find((x) => x.id === c.theme)?.metal ?? 'gold';

/** Background designs. 'auto' picks one that suits the activity. */
export const PATTERNS: { id: string; name: string }[] = [
  { id: 'auto', name: 'For this activity' }, { id: 'hills', name: 'Hills' }, { id: 'contour', name: 'Trail map' },
  { id: 'speed', name: 'Speed' }, { id: 'spokes', name: 'Wheel' }, { id: 'waves', name: 'Waves' }, { id: 'rays', name: 'Sunrise' },
  { id: 'stars', name: 'Night sky' }, { id: 'mandala', name: 'Mandala' }, { id: 'dots', name: 'Dots' }, { id: 'plain', name: 'Plain' },
];
const AUTO_PATTERN: Record<string, string> = { walk: 'contour', run: 'speed', ride: 'spokes', drop: 'waves', moon: 'stars', sun: 'rays', sparkle: 'mandala', heart: 'mandala', leaf: 'hills', phone: 'dots', trophy: 'dots' };
const patternOf = (c: CardData) => (c.pattern && c.pattern !== 'auto' ? c.pattern : AUTO_PATTERN[c.icon] ?? 'hills');

/** The background design, drawn in soft white lines over the card's gradient. */
function patternSvg(id: string, a: string, b: string, stars: string, u = 'x') {
  const ln = (o: number, w = 2) => `fill="none" stroke="#fff" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"`;
  switch (id) {
    case 'contour': {        // a trail map: wobbly rings around a hill, and a dashed route
      const rings = Array.from({ length: 11 }, (_, i) => {
        const r = 40 + i * 42, pts = Array.from({ length: 49 }, (_, k) => {
          const t = (k / 48) * Math.PI * 2, w = 1 + .1 * Math.sin(t * 3 + i * .7) + .06 * Math.sin(t * 5 - i);
          return `${(440 + Math.cos(t) * r * 1.15 * w).toFixed(1)},${(560 + Math.sin(t) * r * .8 * w).toFixed(1)}`;
        });
        return `<polygon points="${pts.join(' ')}" ${ln(i % 4 === 0 ? .3 : .15, i % 4 === 0 ? 2.4 : 1.6)}/>`;
      }).join('');
      return `${rings}<path d="M40 840 C140 760 120 650 230 610 S380 560 420 470" ${ln(.55, 3)} stroke-dasharray="2 12"/><circle cx="420" cy="470" r="7" fill="#fff" opacity=".7"/>`;
    }
    case 'speed':            // motion streaks
      return Array.from({ length: 26 }, (_, i) => {
        const y = 60 + ((i * 97) % 820), x = -40 + ((i * 173) % 520), len = 120 + ((i * 59) % 260);
        return `<path d="M${x} ${y} l${len} ${-len * .36}" ${ln(.08 + (i % 5) * .05, 2 + (i % 3) * 2)}/>`;
      }).join('') + `<path d="M-20 700 L700 440" ${ln(.18, 26)}/><path d="M-20 760 L700 500" ${ln(.1, 10)}/>`;
    case 'spokes':           // a bicycle wheel, big, in the corner
      return Array.from({ length: 9 }, (_, i) => `<circle cx="470" cy="680" r="${70 + i * 48}" ${ln(i === 4 ? .32 : .13, i === 4 ? 5 : 1.6)}/>`).join('')
        + Array.from({ length: 32 }, (_, i) => { const t = (i / 32) * Math.PI * 2; return `<path d="M${470 + Math.cos(t) * 40} ${680 + Math.sin(t) * 40} L${470 + Math.cos(t) * 260} ${680 + Math.sin(t) * 260}" ${ln(.16, 1.4)}/>`; }).join('')
        + `<circle cx="470" cy="680" r="34" ${ln(.4, 6)}/>`;
    case 'waves':            // water
      return Array.from({ length: 14 }, (_, i) => {
        const y = 400 + i * 34, amp = 10 + (i % 3) * 4, ph = i * 37;
        return `<path d="M-20 ${y} ${Array.from({ length: 9 }, (_, k) => `Q${-20 + k * 80 + 40 + (ph % 40)} ${y + (k % 2 ? amp : -amp)} ${60 + k * 80} ${y}`).join(' ')}" ${ln(.1 + (i % 4) * .05, 2)}/>`;
      }).join('') + [[120, 220, 14], [180, 300, 8], [90, 330, 5], [520, 180, 10]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" ${ln(.4, 2)}/>`).join('');
    case 'rays': {           // a sun rising from the bottom
      const n = 24;
      return Array.from({ length: n }, (_, i) => {
        const t0 = Math.PI + (i / n) * Math.PI, t1 = t0 + Math.PI / n * .5;
        return `<path d="M315 900 L${315 + Math.cos(t0) * 900} ${900 + Math.sin(t0) * 900} L${315 + Math.cos(t1) * 900} ${900 + Math.sin(t1) * 900}Z" fill="#fff" opacity="${i % 2 ? .07 : .12}"/>`;
      }).join('') + `<circle cx="315" cy="900" r="190" fill="#fff" opacity=".14"/><circle cx="315" cy="900" r="120" fill="#fff" opacity=".14"/>`;
    }
    case 'stars':
      return `${stars}${Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 211) % 630}" cy="${(i * 347) % 880}" r="${1 + (i % 3) * .7}" fill="#fff" opacity="${.25 + (i % 4) * .15}"/>`).join('')}
        <mask id="moon${u}"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="131" cy="187" r="41" fill="#000"/></mask><circle cx="112" cy="200" r="44" fill="#fff" opacity=".85" mask="url(#moon${u})"/>`;
    case 'mandala':          // calm petals behind the centre
      return [7, 12, 18].map((n, ri) => Array.from({ length: n }, (_, i) => {
        const t = (i / n) * 360, r = 120 + ri * 70;
        return `<ellipse cx="315" cy="${300 - r}" rx="${18 + ri * 8}" ry="${46 + ri * 14}" transform="rotate(${t} 315 300)" ${ln(.14 + (2 - ri) * .04, 1.8)}/>`;
      }).join('')).join('') + `<circle cx="315" cy="300" r="330" ${ln(.12, 1.5)}/><circle cx="315" cy="300" r="345" ${ln(.08, 1)}/>`;
    case 'dots':             // halftone, growing towards the corner
      return Array.from({ length: 14 * 19 }, (_, i) => {
        const cx = 20 + (i % 14) * 46, cy = 20 + Math.floor(i / 14) * 46, r = 1.2 + ((cx + cy) / 1500) * 9;
        return `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="#fff" opacity=".16"/>`;
      }).join('');
    case 'plain':
      return `<circle cx="470" cy="150" r="300" fill="#fff" opacity=".08"/>`;
    default:                 // hills
      return `<circle cx="455" cy="215" r="150" fill="#fff" opacity=".16"/><circle cx="455" cy="215" r="95" fill="#fff" opacity=".16"/>${stars}
        <path d="M-40 520 C120 430 230 470 330 500 S520 420 680 470 V${H + 40} H-40Z" fill="${mix(a, .25)}" opacity=".55"/>
        <path d="M-40 600 C110 540 260 600 380 580 S560 520 680 560 V${H + 40} H-40Z" fill="${b}" opacity=".45"/>`;
  }
}
/**
 * Parallax: each layer moves by --ox/--oy (set on the card) times its depth. Done in CSS, so tilting the card
 * never rebuilds the SVG (rebuilding it on every move made the logo and photo flicker).
 */
const lift = (k: number) => `transform: translate(calc(var(--ox, 0) * ${k}px), calc(var(--oy, 0) * ${k}px))`;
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

/**
 * The card's art in separate pieces, so the live card can move each as its own picture (the phone just slides
 * them; nothing is redrawn while tilting, which is what made cards flicker). `baseSvg` puts them back together
 * for the saved image.
 */
function artParts(c: CardData, u = 'x') {
  const [l, a, b] = colors(c);
  const stars = Array.from({ length: 26 }, (_, i) => star((i * 137) % W, 40 + ((i * 251) % 420), 3 + (i % 4) * 2, .25 + (i % 3) * .2)).join('');
  const R = 2 * Math.PI * 120;
  const lay = c.layout ?? 'classic';
  // The big ring + icon in the art: centred, moved to the right (stack), or left out (ring has its own).
  const heroAt = lay === 'stack' ? 'translate(440 520) scale(.8) translate(-315 -300)' : '';
  const metal = metalOf(c) === 'gold'
    ? ['#FBF1D9', '#D8B46A', '#FFF6E2', '#B88B3E', '#F3DDA8']
    : ['#F7F8FA', '#BFC6D0', '#FFFFFF', '#9AA3AF', '#E4E8EE'];
  const rimDef = (id: string) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${metal[0]}"/><stop offset=".3" stop-color="${metal[1]}"/><stop offset=".52" stop-color="${metal[2]}"/><stop offset=".78" stop-color="${metal[3]}"/><stop offset="1" stop-color="${metal[4]}"/></linearGradient>`;
  return {
    /** metal edge and the window's base colour (does not move) */
    frame: `<defs>${rimDef(`rim${u}`)}</defs><rect width="${W}" height="${H}" rx="34" fill="url(#rim${u})"/><rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="24" fill="${b}"/>`,
    /** gradient sky with a soft glow (moves least, the other way) */
    sky: `<defs><linearGradient id="sky${u}" x1="0" y1="0" x2=".55" y2="1"><stop offset="0" stop-color="${l}"/><stop offset=".5" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
      <radialGradient id="glow${u}" cx=".78" cy=".12" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      <rect x="-40" y="-40" width="${W + 80}" height="${H + 80}" fill="url(#sky${u})"/><rect x="-40" y="-40" width="${W + 80}" height="${H + 80}" fill="url(#glow${u})"/>`,
    pattern: patternSvg(patternOf(c), a, b, stars, u),
    hero: lay === 'ring' ? '' : `<g transform="${heroAt}"><circle cx="315" cy="300" r="150" fill="#fff" opacity=".12"/>
      ${c.multi ? '' : `<circle cx="315" cy="300" r="120" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="16"/>
      <circle cx="315" cy="300" r="120" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" stroke-dasharray="${R}" stroke-dashoffset="${R * (1 - Math.max(.5, c.pct) / 100)}" transform="rotate(-90 315 300)"/>`}
      ${icon(c.icon, 315, 300, 130, '#fff', 1.6)}</g>`,
    /** fine metal line just inside the edge (on top of the art) */
    keyline: `<defs>${rimDef(`rimk${u}`)}</defs><rect x="21" y="21" width="${W - 42}" height="${H - 42}" rx="19" fill="none" stroke="url(#rimk${u})" stroke-width="1.6" opacity=".9"/>`,
  };
}

/** The art as one picture (for the saved image). */
function baseSvg(c: CardData, _o = { x: 0, y: 0 }, _withPhoto = false, u = 'x') {
  const p = artParts(c, u);
  return `${p.frame}<defs><clipPath id="win${u}"><rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="24"/></clipPath></defs>
    <g clip-path="url(#win${u})">${p.sky}${p.pattern}${p.hero}</g>${p.keyline}`;
}

/** Glass panels and words (in front of the photo), in the card's chosen layout. */
function panelsSvg(c: CardData, name: string, city: string | null, quote: number, o = { x: 0, y: 0 }, u = 'x') {
  const lay = c.layout ?? 'classic';
  if (lay === 'bold') return boldSvg(c, name, city, o, u);
  if (lay === 'ring') return ringSvg(c, name, city, o, u);
  if (lay === 'stack') return stackSvg(c, name, city, quote, o, u);
  if (lay === 'minimal') return minimalSvg(c, name, o);
  return classicSvg(c, name, city, quote, o) + multiBrand(c);
}

/** The first layout: name bar on top, glass panel with three stats, a line and the app strip. */
function classicSvg(c: CardData, name: string, city: string | null, quote: number, o = { x: 0, y: 0 }) {
  const [, a, b] = colors(c);
  const L = (k: number) => lift(k); void o;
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
  return `<g style="${L(.35)}">
      <rect x="24" y="24" width="${W - 48}" height="74" rx="18" fill="rgba(255,255,255,.82)"/>
      <text x="44" y="52" font-size="13" font-weight="800" fill="${b}" letter-spacing="1.5">${c.multi ? 'TODAY’S UPDATE' : c.done ? 'COMPLETE' : `DAY ${c.day} / ${c.days}`}</text>
      <text x="44" y="84" font-size="28" font-weight="800" fill="#1A1410">${esc(name)}</text>
      <text x="532" y="80" text-anchor="end" font-size="32" font-weight="900" fill="#1A1410">${fmt(c.value)}<tspan font-size="14" font-weight="800" dx="4">${esc(c.unit.toUpperCase())}</tspan></text>
      <circle cx="568" cy="61" r="21" fill="${a}" stroke="#fff" stroke-width="3"/>${icon(c.icon, 568, 61, 24)}
    </g>
    <g style="${L(.2)}">
      <rect x="24" y="${c.multi ? 520 : 604}" width="${W - 48}" height="${c.multi ? 330 : 246}" rx="22" fill="rgba(255,255,255,.9)"/>
      <rect x="44" y="${c.multi ? 538 : 616}" width="${W - 88}" height="26" rx="13" fill="${mix(a, .55)}"/>
      <text x="${W / 2}" y="${c.multi ? 558 : 634}" text-anchor="middle" font-size="14" font-weight="700" font-style="italic" fill="#1A1410">${esc(c.multi ? 'My challenges today' : c.title)}${city ? ` · ${esc(city)}` : ''}${c.multi ? '' : ` · of ${fmt(c.target)} ${esc(c.unit)}`}</text>
      ${rows}
      <text x="${W / 2}" y="${c.multi ? 788 : 762}" text-anchor="middle" font-size="19" font-weight="700" font-style="italic" fill="#3A2A20">“${esc(QUOTES[quote] ?? QUOTES[0])}”</text>
      ${c.multi ? '' : `<rect x="40" y="780" width="${W - 80}" height="54" rx="27" fill="${brandOf(c)}"/><rect x="40" y="780" width="${W - 80}" height="27" rx="13.5" fill="#fff" opacity=".12"/>
      <text x="${W / 2 + 24}" y="816" text-anchor="middle" font-size="24" font-weight="900" fill="#fff" letter-spacing=".5">Namdhari Fitness Connect</text>`}
    </g>`;
}

export const LAYOUTS: { id: CardLayout; name: string }[] = [
  { id: 'classic', name: 'Classic' }, { id: 'bold', name: 'Big number' }, { id: 'ring', name: 'Ring' },
  { id: 'stack', name: 'Stats' }, { id: 'minimal', name: 'Clean' },
];
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const dayTxt = (c: CardData) => (c.multi ? 'TODAY’S UPDATE' : c.done ? 'COMPLETE' : `DAY ${c.day} / ${c.days}`);
const T = (x: number, y: number, size: number, weight: number, txt: string, more = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="#fff" ${more}>${txt}</text>`;
/** Up to three small stats (for a several-challenge card: each challenge's %). */
const statsOf = (c: CardData) => (c.multi
  ? c.multi.slice(0, 3).map((m) => ({ name: cut(m.title, 13), value: `${Math.floor(m.pct)}%` }))
  : movesOf(c).map((m) => ({ name: m.name, value: m.value })));
/** The big number and its unit. */
const bigOf = (c: CardData) => (c.multi ? { v: String(c.multi.length), unit: c.multi.length === 1 ? 'challenge' : 'challenges' } : { v: fmt(c.value), unit: c.unit });
const shadow = (u: string) => `<filter id="ts${u}" x="-10%" y="-30%" width="120%" height="160%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000" flood-opacity=".45"/></filter>`;
const BRAND_TXT = 'Namdhari Fitness Connect';

/** Big number (like a run-app share): the number huge in the lower part, small stats under it, over a dark fade. */
function boldSvg(c: CardData, name: string, city: string | null, o: { x: number; y: number }, u: string) {
  const [, a] = colors(c);
  const L = (k: number) => lift(k); void o;
  const big = bigOf(c), fs = Math.min(150, 420 / Math.max(1, big.v.length * .6));
  const st = statsOf(c), cw = 534 / st.length;
  return `<defs><linearGradient id="fade${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".45" stop-color="#000" stop-opacity=".45"/><stop offset="1" stop-color="#000" stop-opacity=".8"/></linearGradient>${shadow(u)}</defs>
    <rect x="14" y="420" width="${W - 28}" height="${H - 434}" rx="24" fill="url(#fade${u})"/>
    <g style="${L(.35)}"><rect x="26" y="26" width="336" height="60" rx="30" fill="rgba(0,0,0,.38)"/>
      ${T(84, 63, 19, 900, BRAND_TXT)}
      <circle cx="570" cy="56" r="26" fill="${a}" stroke="#fff" stroke-width="3"/>${icon(c.icon, 570, 56, 28)}</g>
    <g style="${L(.2)}" filter="url(#ts${u})">
      ${T(48, 560, 17, 800, esc(`${cut(c.multi ? 'My challenges' : c.title, 30)} · ${dayTxt(c)}`.toUpperCase()), 'letter-spacing="1.2" opacity=".9"')}
      ${T(44, 690, fs, 900, `${esc(big.v)}<tspan font-size="34" font-weight="800" dx="12">${esc(big.unit.toUpperCase())}</tspan>`, 'letter-spacing="-2"')}
      ${T(48, 734, 24, 800, esc(`${name}${city ? ` · ${city}` : ''}`))}
      <rect x="48" y="752" width="534" height="8" rx="4" fill="rgba(255,255,255,.28)"/><rect x="48" y="752" width="${5.34 * Math.max(2, Math.min(100, c.pct))}" height="8" rx="4" fill="${mix(a, .35)}"/>
      ${st.map((m, i) => T(48 + i * cw, 800, 13, 800, esc(m.name.toUpperCase()), 'letter-spacing="1" opacity=".75"') + T(48 + i * cw, 840, 32, 900, esc(m.value))).join('')}
    </g>`;
}

/** Ring: one big progress ring in the middle with the %, name on top, stats as glass pills under it. */
function ringSvg(c: CardData, name: string, city: string | null, o: { x: number; y: number }, u: string) {
  const [, a] = colors(c);
  const L = (k: number) => lift(k); void o;
  const R = 150, C = 2 * Math.PI * R, pct = Math.max(0, Math.min(100, c.pct));
  const st = statsOf(c), n = st.length, tw = (550 - (n - 1) * 12) / n;
  const sub = c.multi ? `${c.multi.length} challenges · average` : `${fmt(c.value)} of ${fmt(c.target)} ${c.unit}`;
  return `<defs>${shadow(u)}</defs>
    <rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="24" fill="rgba(0,0,0,.3)"/>
    <g style="${L(.35)}" filter="url(#ts${u})">
      ${T(W / 2, 84, 36, 900, esc(name), 'text-anchor="middle"')}
      ${T(W / 2, 116, 15, 800, esc(dayTxt(c)), 'text-anchor="middle" letter-spacing="2" opacity=".9"')}
    </g>
    <g style="${L(.6)}">
      <circle cx="315" cy="350" r="${R + 26}" fill="rgba(0,0,0,.25)"/>
      <circle cx="315" cy="350" r="${R}" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="24"/>
      <circle cx="315" cy="350" r="${R}" fill="none" stroke="${mix(a, .3)}" stroke-width="24" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - Math.max(1, pct) / 100)}" transform="rotate(-90 315 350)"/>
      ${icon(c.icon, 315, 278, 36)}
      ${T(315, 385, 92, 900, `${Math.floor(c.pct)}<tspan font-size="44" dx="2">%</tspan>`, 'text-anchor="middle" letter-spacing="-2"')}
      ${T(315, 428, 19, 700, esc(cut(sub, 30)), 'text-anchor="middle" opacity=".9"')}
    </g>
    <g style="${L(.2)}">
      <g filter="url(#ts${u})">${T(W / 2, 584, 25, 900, esc(cut(c.multi ? 'My challenges' : c.title, 30)), 'text-anchor="middle"')}
      ${city ? T(W / 2, 612, 16, 700, esc(city), 'text-anchor="middle" opacity=".85"') : ''}</g>
      ${st.map((m, i) => { const x0 = 40 + i * (tw + 12), cx = x0 + tw / 2; return `<rect x="${x0}" y="640" width="${tw}" height="92" rx="20" fill="rgba(255,255,255,.18)" stroke="rgba(255,255,255,.4)" stroke-width="1.5"/>
        ${T(cx, 670, 13, 800, esc(m.name.toUpperCase()), 'text-anchor="middle" letter-spacing="1" opacity=".85"')}${T(cx, 712, 30, 900, esc(m.value), 'text-anchor="middle"')}`; }).join('')}
      ${T(196, 822, 21, 900, BRAND_TXT)}
    </g>`;
}

/** Stats: a column of big numbers down the left side over a dark fade, like a run-app stats sticker. */
function stackSvg(c: CardData, name: string, city: string | null, quote: number, o: { x: number; y: number }, u: string) {
  const L = (k: number) => lift(k); void o;
  const big = bigOf(c);
  const items = c.multi
    ? c.multi.slice(0, 4).map((m) => ({ k: cut(m.title, 24), v: `${Math.floor(m.pct)}%` }))
    : [
      { k: cut(c.title, 24), v: `${big.v} ${big.unit}` },
      { k: c.done ? 'Goal complete' : 'Progress', v: `${Math.floor(c.pct)}%` },
      c.streak ? { k: 'Streak', v: `${c.streak} days` } : { k: 'Day', v: `${c.day} of ${c.days}` },
      ...(c.today !== undefined ? [{ k: 'Today', v: `${Math.round(c.today)}%` }] : []),
    ];
  return `<defs><linearGradient id="side${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".72"/><stop offset=".6" stop-color="#000" stop-opacity=".25"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>${shadow(u)}</defs>
    <rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="24" fill="url(#side${u})"/>
    <g style="${L(.35)}">${T(102, 71, 20, 900, BRAND_TXT)}</g>
    <g style="${L(.2)}" filter="url(#ts${u})">
      ${items.map((it, i) => { const y = 180 + i * 122; return T(50, y, 15, 800, esc(it.k.toUpperCase()), 'letter-spacing="1.4" opacity=".8"') + T(48, y + 56, 54, 900, esc(it.v), 'letter-spacing="-1"'); }).join('')}
      ${T(50, 790, 28, 900, esc(`${name}${city ? ` · ${city}` : ''}`))}
      ${T(50, 826, 18, 700, `“${esc(cut(QUOTES[quote] ?? QUOTES[0], 44))}”`, 'font-style="italic" opacity=".9"')}
    </g>`;
}

/** Clean: the photo almost untouched, a small day tag on top and one white label at the bottom. */
function minimalSvg(c: CardData, name: string, o: { x: number; y: number }) {
  const [, a, b] = colors(c);
  const L = (k: number) => lift(k); void o;
  const tag = dayTxt(c), tw = 34 + tag.length * 10;
  return `<g style="${L(.35)}"><rect x="32" y="32" width="${tw}" height="38" rx="19" fill="rgba(0,0,0,.42)"/>${T(32 + tw / 2, 57, 15, 800, esc(tag), 'text-anchor="middle" letter-spacing="1.4"')}</g>
    <g style="${L(.2)}">
      <rect x="30" y="690" width="${W - 60}" height="158" rx="26" fill="rgba(255,255,255,.93)"/>
      <circle cx="80" cy="742" r="26" fill="${a}"/>${icon(c.icon, 80, 742, 28)}
      <text x="120" y="738" font-size="23" font-weight="900" fill="#1A1410">${esc(cut(c.multi ? 'My challenges' : c.title, 24))}</text>
      <text x="120" y="766" font-size="16" font-weight="700" fill="${b}">${esc(cut(`${name} · ${c.multi ? `${c.multi.length} challenges` : `${fmt(c.value)} of ${fmt(c.target)} ${c.unit}`}`, 34))}</text>
      <text x="574" y="760" text-anchor="end" font-size="40" font-weight="900" fill="#1A1410">${Math.floor(c.pct)}<tspan font-size="24">%</tspan></text>
      <rect x="56" y="786" width="518" height="9" rx="4.5" fill="rgba(0,0,0,.1)"/><rect x="56" y="786" width="${5.18 * Math.max(2, Math.min(100, c.pct))}" height="9" rx="4.5" fill="${a}"/>
      <text x="90" y="830" font-size="16" font-weight="900" fill="${brandOf(c)}" letter-spacing=".4">${BRAND_TXT}</text>
    </g>`;
}

// The multi card puts the brand strip at the very bottom.
const LOGO = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(appIcon);
/** Where the app logo sits in each layout: x, y, size and how far it moves with the tilt. */
const logoPos = (c: CardData): [number, number, number, number] => {
  switch (c.layout ?? 'classic') {
    case 'bold': return [36, 32, 40, .35];
    case 'ring': return [150, 794, 36, .2];
    case 'stack': return [48, 40, 44, .35];
    case 'minimal': return [58, 811, 24, .2];
    default: return c.multi ? [50, 808, 32, .2] : [46, 785, 44, .2];
  }
};
const logoTag = (c: CardData) => { const [x, y, sz, k] = logoPos(c); return `<g style="${lift(k)}"><image href="${LOGO}" x="${x}" y="${y}" width="${sz}" height="${sz}"/></g>`; };

const multiBrand = (c: CardData) => (c.multi ? `<rect x="40" y="804" width="${W - 80}" height="40" rx="20" fill="${brandOf(c)}"/><text x="${W / 2 + 20}" y="831" text-anchor="middle" font-size="20" font-weight="900" fill="#fff" letter-spacing=".5">Namdhari Fitness Connect</text>` : '');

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
  ctx.drawImage(await loadImg(svgUrl(baseSvg(c, undefined, false, 'img'), W, H)), X, Y, CW, CH);
  ctx.drawImage(await loadImg(svgUrl(panelsSvg(c, name, city, quote, undefined, 'img'), W, H)), X, Y, CW, CH);
  const [lx, ly, ls] = logoPos(c);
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
      const phase = (y * .05 + x * .04) * Math.PI;         // which facets face the light (slow, so grains glint rather than flicker)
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

/**
 * The card. `live` = 3D: it follows the finger, with rainbow shine, glitter and depth.
 * Not live = a still, premium print (no shine, nothing to touch), which is what the Feed shows until
 * someone taps "View card". `showcase` = sway gently on its own while live, so the shine is seen without touching.
 * `scrollable` = vertical swipes still scroll the page (only sideways drags tilt it), for cards inside a list.
 */
export function Card3D({ c, name, city, quote, hint = false, live = true, showcase = false, scrollable = false }: {
  c: CardData; name: string; city: string | null; quote: number; hint?: boolean; live?: boolean; showcase?: boolean; scrollable?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [t, setT] = useState({ x: 0, y: 0, on: false });
  const drag = useRef(false);
  const [showHint, setShowHint] = useState(() => { try { return live && hint && !localStorage.getItem(HINT); } catch { return live && hint; } });
  const used = () => { if (showHint) { setShowHint(false); try { localStorage.setItem(HINT, '1'); } catch { /* ignore */ } } };
  // Glitter stays a moment after going still, so it fades out instead of vanishing.
  const [glit, setGlit] = useState(live);
  useEffect(() => {
    if (live) { setGlit(true); return; }
    setT({ x: 0, y: 0, on: false });
    const id = setTimeout(() => setGlit(false), 480);
    return () => clearTimeout(id);
  }, [live]);
  // Showcase: a slow figure-of-eight sway while nobody is touching it.
  useEffect(() => {
    if (!live || !showcase || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0; const t0 = performance.now();
    const step = (now: number) => {
      raf = requestAnimationFrame(step);
      if (drag.current) return;
      const s = (now - t0) / 1000, k = Math.min(1, s / .8);   // ease in over the first moment
      setT({ x: Math.sin(s * 1.1) * 6 * k, y: Math.sin(s * .8 + .6) * 9 * k, on: false });
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [live, showcase]);
  const move = (x: number, y: number) => {
    const r = ref.current!.getBoundingClientRect();
    setT({ x: Math.max(-22, Math.min(22, ((y - r.top) / r.height - .5) * -36)), y: Math.max(-22, Math.min(22, ((x - r.left) / r.width - .5) * 40)), on: true });
  };
  const release = () => { drag.current = false; if (!showcase) setT({ x: 0, y: 0, on: false }); };
  const o = { x: t.y * .9, y: -t.x * .9 }; // layer offsets in card units
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const parts = useMemo(() => artParts(c, uid), [c, uid]);
  // The words and panels move as one layer; their own per-group offsets are for the saved image only.
  const panels = useMemo(() => (panelsSvg(c, name, city, quote, undefined, uid) + logoTag(c)).replace(/ style="transform: translate\(calc\(var\(--ox[^"]*"/g, ''), [c, name, city, quote, uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const fx = live || glit;   // shine layers exist only while the card is (or is just leaving) 3D
  const mx = 50 + Math.max(-24, Math.min(24, t.y)) * 1.4, my = 50 - Math.max(-24, Math.min(24, t.x)) * 1.4;
  const handlers = live ? {
    onPointerDown: (e: React.PointerEvent) => { used(); drag.current = true; if (!scrollable) (e.currentTarget as Element).setPointerCapture?.(e.pointerId); move(e.clientX, e.clientY); },
    onPointerMove: (e: React.PointerEvent) => { if (drag.current || e.pointerType === 'mouse') move(e.clientX, e.clientY); },
    onPointerUp: release, onPointerCancel: release,
    onPointerLeave: () => { if (!drag.current && !showcase) setT({ x: 0, y: 0, on: false }); },
  } : {};

  return (
    <div className="v-tcg-wrap">
      <div ref={ref} className={`v-holo${t.on ? ' on' : ''}${showHint ? ' wobble' : ''}${live ? '' : ' flat'}${scrollable ? ' scrolly' : ''}${live && showcase ? ' sway' : ''}`} role="img"
        aria-label={`${name}'s card: ${c.multi ? `${c.multi.length} challenges` : c.title}, ${Math.floor(c.pct)}% done. “${QUOTES[quote]}”`}
        style={{ ['--rx' as string]: `${t.x}deg`, ['--ry' as string]: `${t.y}deg`, ['--mx' as string]: `${mx}%`, ['--my' as string]: `${my}%`, ['--hyp' as string]: `${Math.min(1, Math.hypot(t.x, t.y) / 16)}`, ['--ox' as string]: o.x, ['--oy' as string]: o.y }}
        {...handlers}>
        <div className="clip">
          <svg viewBox={`0 0 ${W} ${H}`} className="layer" aria-hidden="true" dangerouslySetInnerHTML={{ __html: parts.frame }} />
          <div className="win">
            <svg viewBox={`0 0 ${W} ${H}`} className="layer d-sky" aria-hidden="true" dangerouslySetInnerHTML={{ __html: parts.sky }} />
            <svg viewBox={`0 0 ${W} ${H}`} className="layer d-pat" aria-hidden="true" dangerouslySetInnerHTML={{ __html: parts.pattern }} />
            {parts.hero ? <svg viewBox={`0 0 ${W} ${H}`} className="layer d-hero" aria-hidden="true" dangerouslySetInnerHTML={{ __html: parts.hero }} /> : null}
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="layer" aria-hidden="true" dangerouslySetInnerHTML={{ __html: parts.keyline }} />
          {fx ? <div className="foil" aria-hidden="true" /> : null}
          <svg viewBox={`0 0 ${W} ${H}`} className="layer front d-front" aria-hidden="true" dangerouslySetInnerHTML={{ __html: panels }} />
          {glit ? <Glitter x={t.x} y={t.y} seed={uid.length * 97 + c.title.length * 31} photo={false} /> : null}
          {fx ? <><div className="sheen" aria-hidden="true" /><div className="gloss" aria-hidden="true" /><div className="glare" aria-hidden="true" /></> : null}
          <div className="satin" aria-hidden="true" />
        </div>
      </div>
      {showHint ? <div className="v-tcg-hint" aria-hidden="true"><span className="hand">👆</span>Drag the card to see it shine</div> : null}
    </div>
  );
}
