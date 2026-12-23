import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cameBack } from './navdir';

/* Tiny custom tags for the rolling numbers, so page styles for span, b or i never touch them. */
type Tag = React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement>;
declare module 'react' { namespace JSX { interface IntrinsicElements { 'n-r': Tag; 'n-v': Tag; 'n-d': Tag; 'n-g': Tag; 'n-s': Tag; 'n-c': Tag } } }

/** Animates a number from 0 (or its last value) to `to` when it first shows and whenever it changes. */
export function useCountUp(to: number, ms = 900): number {
  const [v, setV] = useState(() => (cameBack() ? to : 0));
  const from = useRef(cameBack() ? to : 0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || from.current === to) { setV(to); from.current = to; return; }
    const a = from.current, t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      setV(a + (to - a) * e);
      if (k < 1) raf = requestAnimationFrame(step); else from.current = to;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

/**
 * A number on little drums, like an odometer: each figure rolls to its place, the last one settling last.
 * Only whole strips slide (nothing is re-rendered), and screen readers get the plain number.
 */
const STRIP = '0\n1\n2\n3\n4\n5\n6\n7\n8\n9';
export function Num({ value, decimals = 0, suffix = '' }: { value: number; decimals?: number; suffix?: string }) {
  const text = value.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;
  const [on, setOn] = useState(() => cameBack());
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (on || !ref.current) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } });
    io.observe(ref.current); return () => io.disconnect();
  }, [on]);
  const n = text.length;
  return (
    <span ref={ref} className="v-num">
      <n-r>{text}</n-r>
      <n-v aria-hidden="true">
        {[...text].map((ch, i) => /\d/.test(ch)
          ? <n-d key={n - i}><n-g>{ch}</n-g><n-s style={{ transform: `translate(-50%, ${on ? -10 * +ch : 0}%)`, transitionDuration: `${.75 + Math.min(i, 5) * .16}s` }}>{STRIP}</n-s></n-d>
          : <n-c key={n - i}>{ch}</n-c>)}
      </n-v>
    </span>
  );
}

/** Becomes true once the element scrolls into view, so charts animate when you reach them. */
export function useInView<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(() => cameBack());
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen];
}

/** Ring gauge with a soft track. Draws itself in. */
export function Donut({ pct, size = 120, stroke = 14, children, color = 'var(--acc)', track = 'var(--track)' }: {
  pct: number; size?: number; stroke?: number; children?: ReactNode; color?: string; track?: string;
}) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const r = (size - stroke) / 2, L = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  return (
    <div ref={ref} className="v-donut" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={L} strokeDashoffset={seen ? L * (1 - p / 100) : L} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 1.5s var(--spring)' }} />
      </svg>
      <div className="v-donut-c">{children}</div>
    </div>
  );
}

/** Pie of parts (e.g. men / women), each part drawn in turn. */
export function PieRing({ parts, size = 132, stroke = 18, children }: { parts: { value: number; color: string }[]; size?: number; stroke?: number; children?: ReactNode }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const r = (size - stroke) / 2, L = 2 * Math.PI * r;
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  let acc = 0;
  const gap = parts.filter((p) => p.value > 0).length > 1 ? 3 : 0;
  return (
    <div ref={ref} className="v-donut" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        {parts.map((p, i) => {
          const len = (p.value / total) * L, off = acc; acc += len;
          if (len <= 0) return null;
          return <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth={stroke}
            strokeDasharray={`${seen ? Math.max(0, len - gap) : 0} ${L}`} strokeDashoffset={-off}
            transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: `stroke-dasharray 1.2s var(--spring) ${i * .15}s` }} />;
        })}
      </svg>
      <div className="v-donut-c">{children}</div>
    </div>
  );
}

/** Vertical bars that grow in. Optional goal line. */
export function Columns({ rows, max, goal, height = 140, color = 'var(--acc)', highlight }: {
  rows: { label: string; value: number; title?: string; dim?: boolean }[]; max?: number; goal?: number; height?: number; color?: string; highlight?: number;
}) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const m = Math.max(max ?? 0, goal ?? 0, ...rows.map((r) => r.value), 1);
  return (
    <div ref={ref} className="v-cols" style={{ height }} role="img" aria-label={rows.map((r) => `${r.label}: ${r.title ?? r.value}`).join(', ')}>
      {goal ? <span className="v-goal" style={{ bottom: `calc(${(goal / m) * 100}% * (1 - 22 / ${height}) + 22px)` }} /> : null}
      {rows.map((r, i) => (
        <div key={i} className={`v-col${highlight === i ? ' hi' : ''}${r.dim ? ' dim' : ''}`} title={r.title}>
          <div className="v-col-track"><i style={{ height: seen ? `${(r.value / m) * 100}%` : 0, background: color, transitionDelay: `${i * 35}ms` }} /></div>
          <span>{r.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Smooth area line (daily participation). */
export function Area({ values, labels, height = 120, color = 'var(--acc)' }: { values: number[]; labels?: [string, string]; height?: number; color?: string }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const W = 300, H = height, n = values.length;
  const m = Math.max(...values, 1);
  const pts = values.map((v, i) => [n === 1 ? W / 2 : (i / (n - 1)) * W, H - 8 - (v / m) * (H - 20)] as const);
  const d = pts.reduce((s, [x, y], i) => {
    if (!i) return `M${x},${y}`;
    const [px, py] = pts[i - 1], cx = (px + x) / 2;
    return `${s} C${cx},${py} ${cx},${y} ${x},${y}`;
  }, '');
  const id = useRef(`a${Math.random().toString(36).slice(2, 8)}`).current;
  return (
    <div ref={ref} className="v-area">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: H }} aria-hidden="true">
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        {n > 1 ? <path d={`${d} L${W},${H} L0,${H} Z`} fill={`url(#${id})`} style={{ opacity: seen ? 1 : 0, transition: 'opacity .8s .3s' }} /> : null}
        <path d={d} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" pathLength={1}
          strokeDasharray={1} strokeDashoffset={seen ? 0 : 1} style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1)' }} vectorEffect="non-scaling-stroke" />
      </svg>
      {labels ? <div className="v-area-x"><span>{labels[0]}</span><span>{labels[1]}</span></div> : null}
    </div>
  );
}

/** Horizontal bars with labels (age groups, countries). */
export function Bars({ rows, color = 'var(--acc)' }: { rows: { label: string; value: number; sub?: string }[]; color?: string }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const m = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div ref={ref} className="v-bars">
      {rows.map((r, i) => (
        <div key={r.label} className="v-bar">
          <span className="l">{r.label}</span>
          <span className="t"><i style={{ width: seen ? `${Math.max(2, (r.value / m) * 100)}%` : 0, background: color, transitionDelay: `${i * 60}ms` }} /></span>
          <b>{r.sub ?? r.value.toLocaleString('en-IN')}</b>
        </div>
      ))}
    </div>
  );
}
