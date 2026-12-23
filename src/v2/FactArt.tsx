import type { ReactNode } from 'react';
import type { Fact } from './facts';
import { useInView } from './viz';

/** A drawing for each fun fact, showing its real count (up to about 36): samosas, buckets, laps, flowers, a road stone. */
const W = 360, H = 170;
const rows = (n: number, per: number, max: number) => { const k = Math.min(n, max), r = Math.ceil(k / per); return Array.from({ length: k }, (_, i) => { const row = Math.floor(i / per), inRow = Math.min(per, k - row * per); return { x: W / 2 + (i % per - (inRow - 1) / 2) * (W - 40) / per, row, r, i }; }); };

export function FactArt({ f }: { f: Fact }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const pop = (i: number) => ({ className: 'pop', style: { animationDelay: `${Math.min(i, 40) * 28}ms` } });
  let bg = '#F3AE2A', art: ReactNode;
  const n = f.n ?? 1;
  if (f.icon === 'pin') {
    bg = '#BFE0D6'; const [place, km] = f.sign ?? ['', 0];
    art = <>
      <circle cx="286" cy="54" r="24" fill="#FFF3D0" /><path d="M0 104C60 84 120 98 180 90S300 76 360 92V170H0Z" fill="#8DBB8A" /><path d="M0 118C70 104 150 116 220 108S330 104 360 112V170H0Z" fill="#E8B83A" />
      {Array.from({ length: 26 }, (_, i) => <path key={i} d={`M${i * 14 + 4} ${132 - (i % 3) * 6}v-9`} stroke="#B8821A" strokeWidth="2" strokeLinecap="round" />)}
      <path d="M150 170L196 108H206L330 170Z" fill="#5B5550" /><path d="M202 112L204 118M206 126L210 136M214 146L221 162" stroke="#FFF7E6" strokeWidth="3" />
      <g className="rise"><path d="M44 160V82C44 54 62 40 86 40S128 54 128 82V160Z" fill="#FFFDF6" /><path d="M44 88V82C44 54 62 40 86 40S128 54 128 82V88Z" fill="#F2B01E" /><path d="M116 50C124 58 128 68 128 82V160H119V82C119 68 119 58 116 50Z" fill="#000" opacity=".1" />
        <text x="84" y="112" textAnchor="middle" fontSize={Math.min(19, 130 / Math.max(5, place.length))} fontWeight="700" fill="#2A1A0C">{place}</text><text x="84" y="143" textAnchor="middle" fontSize={km >= 1000 ? 19 : 27} fontWeight="800" fill="#2A1A0C">{km ? km.toLocaleString('en-IN') : 'Here'}<tspan fontSize="14" dx="3">{km ? 'km' : ''}</tspan></text></g>
    </>;
  } else if (f.icon === 'sparkle') {
    bg = '#2C6A4C'; const per = n > 24 ? 12 : n > 10 ? 8 : 6, k = rows(n, per, 36), R = k[0]?.r ?? 1, s = R > 2 ? .62 : R > 1 ? .84 : 1.15;
    art = <><ellipse cx="180" cy="132" rx="166" ry="28" fill="#F3E9D2" /><ellipse cx="180" cy="128" rx="150" ry="22" fill="#FFFAEE" />
      {[...k].reverse().map((q) => <g key={q.i} transform={`translate(${(q.x - 180) * (.86 - q.row * .07) + 180} ${(R > 1 ? 138 : 131) - q.row * 34 * s}) scale(${s})`}><g {...pop(q.i)}><path d="M0 -44C5 -44 30 -6 32 2C33 8 26 11 0 11S-33 8 -32 2C-30 -6 -5 -44 0 -44Z" fill="#DE9434" /><path d="M0 -44C5 -44 30 -6 32 2C33 8 26 11 6 11C14 -4 10 -28 0 -44Z" fill="#B96F1E" /><path d="M-30 4C-20 8 20 8 30 4" stroke="#F6C06A" strokeWidth="3" fill="none" strokeLinecap="round" /><circle cx="-10" cy="-12" r="1.8" fill="#F6C06A" /><circle cx="-3" cy="-24" r="1.6" fill="#F6C06A" /></g></g>)}</>;
  } else if (f.icon === 'walk' || f.icon === 'trophy') {
    bg = '#5F9B57'; const d = 'M110 40H250A45 45 0 0 1 250 130H110A45 45 0 0 1 110 40Z';
    art = <><path d={d} fill="none" stroke="#C4553A" strokeWidth="52" />{[-24, -12, 0, 12, 24].map((o) => <path key={o} d={`M110 ${40 - o}H250A${45 + o} ${45 + o} 0 0 1 250 ${130 + o}H110A${45 + o} ${45 + o} 0 0 1 110 ${40 - o}Z`} fill="none" stroke="#FFF1E4" strokeWidth="1.6" opacity=".85" />)}
      <path d="M180 105V157" stroke="#FFF1E4" strokeWidth="3" />{[0, .34, .67].map((o, i) => <circle key={i} r="6" fill={['#FFD255', '#FFFFFF', '#2B2F66'][i]} stroke="#3A160C" strokeWidth="1.6"><animateMotion dur={`${9 + i}s`} begin={`${-o * 9}s`} repeatCount="indefinite" path={`M180 ${130 + [18, 6, -6][i]}H250A${45 + [18, 6, -6][i]} ${45 + [18, 6, -6][i]} 0 0 0 250 ${40 - [18, 6, -6][i]}H110A${45 + [18, 6, -6][i]} ${45 + [18, 6, -6][i]} 0 0 0 110 ${130 + [18, 6, -6][i]}Z`} /></circle>)}
      <text x="180" y="92" textAnchor="middle" fontSize="30" fontWeight="800" fill="#FFF8E8">{n.toLocaleString('en-IN')}</text></>;
  } else if (f.icon === 'drop') {
    bg = '#BFE6E0'; const per = n > 12 ? 10 : 6, k = rows(n, per, 30), R = k[0]?.r ?? 1, s = R > 2 ? .6 : R > 1 ? .75 : 1.2;
    art = <><path d="M0 138H360V170H0Z" fill="#8CC9BE" />{k.map((q) => <g key={q.i} transform={`translate(${q.x} ${148 - (R - 1 - q.row) * 44}) scale(${s})`}><g {...pop(q.i)}><path d="M-22 -44C-20 -72 20 -72 22 -44" fill="none" stroke="#6E6A66" strokeWidth="3" /><path d="M-25 -44H25L18 6H-18Z" fill="#E2543A" /><path d="M8 -44H25L18 6H6Z" fill="#B53C28" /><ellipse cy="-44" rx="25" ry="7" fill="#2FA9A2" /><ellipse cx="-6" cy="-46" rx="12" ry="2.4" fill="#A5EDE4" /></g></g>)}</>;
  } else if (f.icon === 'moon' || f.icon === 'clock') {
    bg = '#33245C';
    art = <>{Array.from({ length: 34 }, (_, i) => <circle key={i} cx={(i * 97) % 360} cy={8 + (i * 53) % 118} r={.8 + (i % 3) * .5} fill="#FFE9BF" opacity={.4 + (i % 4) * .15} />)}<circle cx="180" cy="76" r="44" fill="#FFEFC8" /><circle cx="166" cy="66" r="8" fill="#EBD5A4" /><circle cx="194" cy="90" r="11" fill="#EBD5A4" /><circle cx="198" cy="60" r="5" fill="#EBD5A4" /><path d="M0 140H40V126H78V140H120V118H160V140H214V130H250V140H300V120H336V140H360V170H0Z" fill="#1A1034" /></>;
  } else {
    bg = '#1F5B49'; const per = n > 24 ? 12 : n > 10 ? 9 : 6, k = rows(n, per, 36), R = k[0]?.r ?? 1, s = R > 2 ? .5 : R > 1 ? .72 : 1.05, petal = 'M0 -24C8 -24 9 -13 0 -9C-9 -13 -8 -24 0 -24Z';
    art = <>{k.map((q) => <g key={q.i} transform={`translate(${q.x} ${85 + (q.row - (R - 1) / 2) * (R > 2 ? 44 : 62)}) scale(${s})`}><g {...pop(q.i)}>{[24, 34].map((rot) => <path key={rot} d="M20 0Q32 -9 42 0Q32 9 20 0Z" fill="#6FAE5C" transform={`rotate(${rot * (q.i % 5) + 40})`} />)}
      {Array.from({ length: 12 }, (_, a) => <path key={a} d={petal} transform={`rotate(${a * 30}) scale(1.12)`} fill={q.i % 2 ? '#F6B52E' : '#EB7A22'} />)}{Array.from({ length: 9 }, (_, a) => <path key={a} d={petal} transform={`rotate(${a * 40 + 14}) scale(.78)`} fill={q.i % 2 ? '#FFD56B' : '#F79A3C'} />)}<circle r="7" fill={q.i % 2 ? '#EB9A1E' : '#C95A14'} /></g></g>)}</>;
  }
  return <div ref={ref} className={`art${seen ? ' in' : ''}`} style={{ background: bg }}><svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">{art}</svg></div>;
}
