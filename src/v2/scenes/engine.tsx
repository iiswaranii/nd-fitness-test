import { useEffect, useRef } from 'react';
import { cameBack } from '../navdir';

/**
 * Small painting engine for the group-goal scenes. Each scene is painted on a canvas in a 360-wide space.
 * `p` runs from 0 to the real progress when the scene is first seen, so the picture grows into place;
 * after that only the gentle life in it (wind, water, birds) keeps moving. It stops completely off screen.
 */
export type Frame = { w: number; h: number; t: number; dt: number; p: number; goal: number; dark: boolean };
export type Painter = {
  paint: (g: CanvasRenderingContext2D, f: Frame) => void;
  /** Finger on the scene, in scene units. */
  touch?: (kind: 'down' | 'move' | 'up', x: number, y: number) => void;
};
export type MakePainter = (w: number, h: number, scale: number) => Painter;

const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
};
const ease = (k: number) => (k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

export function SceneCanvas({ make, pct, height = 300, label, intro = 2600 }: { make: MakePainter; pct: number; height?: number; label: string; intro?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const goal = Math.max(0, Math.min(1, pct / 100));
  const shown = useRef(cameBack() ? goal : 0);
  useEffect(() => {
    const cv = ref.current; const g = cv?.getContext('2d'); if (!cv || !g) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const W = 360, H = height;
    let painter: Painter | null = null, k = 1, raf = 0, last = 0, t = 0, start = 0, visible = false;
    const from = shown.current;
    const size = () => {
      const cw = cv.clientWidth; if (!cw) return;
      const dpr = Math.min(2.5, devicePixelRatio || 1);
      cv.width = Math.round(cw * dpr); cv.height = Math.round((cw * H / W) * dpr);
      k = cv.width / W; painter = make(W, H, k);
    };
    const draw = (now: number) => {
      if (!painter) return;
      const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now; t += dt;
      if (!start) start = now;
      const q = still || from === goal ? 1 : Math.min(1, (now - start) / intro);
      shown.current = from + (goal - from) * ease(q);
      g.setTransform(k, 0, 0, k, 0, 0);
      painter.paint(g, { w: W, h: H, t: still ? 3 : t, dt, p: shown.current, goal, dark: isDark() });
    };
    const loop = (now: number) => { draw(now); if (visible && !still) raf = requestAnimationFrame(loop); };
    const wake = () => { cancelAnimationFrame(raf); last = 0; if (visible && !document.hidden) raf = requestAnimationFrame(loop); };
    size();
    const ro = new ResizeObserver(() => { const w = cv.clientWidth; if (w && Math.abs(cv.width / cv.height - W / H) > .01 || Math.round(w * Math.min(2.5, devicePixelRatio || 1)) !== cv.width) { size(); wake(); } });
    ro.observe(cv);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting && e.intersectionRatio > .15; wake(); }, { threshold: [0, .15, .3] });
    io.observe(cv);
    document.addEventListener('visibilitychange', wake);
    const at = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H] as const; };
    let held = false;
    const down = (e: PointerEvent) => { held = true; painter?.touch?.('down', ...at(e)); };
    const move = (e: PointerEvent) => { if (held) painter?.touch?.('move', ...at(e)); };
    const up = (e: PointerEvent) => { if (held) painter?.touch?.('up', ...at(e)); held = false; };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', up);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', wake);
      cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); cv.removeEventListener('pointerleave', up);
    };
  }, [make, goal, height, intro]);
  return <canvas ref={ref} className="v-scene" style={{ aspectRatio: `360 / ${height}` }} role="img" aria-label={label} />;
}

// ---------- painting helpers ----------
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x); };
export const TAU = Math.PI * 2;
/** Repeatable random numbers. */
export const seeded = (s: number) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

type RGB = [number, number, number];
const cache = new Map<string, RGB>();
export const rgb = (hex: string): RGB => {
  let c = cache.get(hex);
  if (!c) { const n = parseInt(hex.slice(1), 16); c = [n >> 16, (n >> 8) & 255, n & 255]; cache.set(hex, c); }
  return c;
};
export const mix = (a: string, b: string, t: number, alpha = 1) => {
  const x = rgb(a), y = rgb(b), k = clamp(t);
  return `rgba(${Math.round(lerp(x[0], y[0], k))},${Math.round(lerp(x[1], y[1], k))},${Math.round(lerp(x[2], y[2], k))},${alpha})`;
};
/** Colour along a list of stops: [[0, '#…'], [.5, '#…'], …]. */
export const ramp = (stops: [number, string][], t: number, alpha = 1) => {
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]), alpha);
  return mix(stops[stops.length - 1][1], stops[stops.length - 1][1], 0, alpha);
};
export const vertical = (g: CanvasRenderingContext2D, y0: number, y1: number, ...c: string[]) => {
  const q = g.createLinearGradient(0, y0, 0, y1); c.forEach((x, i) => q.addColorStop(i / (c.length - 1), x)); return q;
};
export const glow = (g: CanvasRenderingContext2D, x: number, y: number, r: number, inner: string, outer: string) => {
  const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, inner); q.addColorStop(1, outer);
  g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
};
/** A hill line made of a few waves, as heights above `base`. */
export function ridge(seed: number, amp: number, freq: number, rough = .5) {
  const r = seeded(seed), ph = [r() * TAU, r() * TAU, r() * TAU, r() * TAU];
  return (x: number) => amp * (Math.sin(x * freq + ph[0]) + rough * Math.sin(x * freq * 2.3 + ph[1]) + rough * .5 * Math.sin(x * freq * 5.1 + ph[2]) + rough * .22 * Math.sin(x * freq * 11.7 + ph[3])) / (1 + rough * 1.7);
}
export function fillRidge(g: CanvasRenderingContext2D, f: (x: number) => number, base: number, w: number, h: number, fill: string | CanvasGradient, dx = 0, step = 4) {
  g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w + step; x += step) g.lineTo(x, base - f(x + dx));
  g.lineTo(w, h); g.closePath(); g.fillStyle = fill; g.fill();
}
/** Paint once into a picture and reuse it (for detailed, unmoving layers). */
export function layer(w: number, h: number, scale: number, paint: (g: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
  const g = cv.getContext('2d')!; g.scale(scale, scale); paint(g); return cv;
}
/** A small bird, wings by `flap` (−1…1). */
export function bird(g: CanvasRenderingContext2D, x: number, y: number, s: number, flap: number, color: string) {
  g.strokeStyle = color; g.lineWidth = s * .16; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x - s, y - flap * s * .45); g.quadraticCurveTo(x - s * .45, y - s * .28 - flap * s * .2, x, y);
  g.quadraticCurveTo(x + s * .45, y - s * .28 - flap * s * .2, x + s, y - flap * s * .45); g.stroke();
}

/** A picture that is only repainted when its key changes (once the scene has settled, not at all). */
export function keep(w: number, h: number, scale: number) {
  const cv = document.createElement('canvas'); let had = ''; let c: CanvasRenderingContext2D | null = null;
  return (key: string, paint: (g: CanvasRenderingContext2D) => void) => {
    if (key === had) return cv; had = key;
    if (!c) { cv.width = Math.round(w * scale); cv.height = Math.round(h * scale); c = cv.getContext('2d')!; }
    c.setTransform(scale, 0, 0, scale, 0, 0); c.clearRect(0, 0, w, h); c.save(); paint(c); c.restore(); return cv;
  };
}
