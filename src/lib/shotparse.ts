import type { Sport } from './types';
import { addDays, today } from './dates';

/**
 * Picks steps, distance, time and the day out of the text of a fitness-app screenshot.
 *
 * Apps lay their numbers out in a handful of ways, all handled here:
 *  - value with its unit ............ "8,432 steps" · "5.2 km" · "1h 6m" · "23m 3s" · "0:42:34"   (any app)
 *  - label beside the value ......... "Distance  2.33 km"                                         (Samsung Health, Adidas)
 *  - label above the value .......... "Distance\n2.33 km"                                          (Strava, Garmin, Apple)
 *  - label under the value .......... "4.52\nkm" · "5.6 mi.\nWalking" · "30 Min.\nExercise"         (Google Fit, Nike Run Club, dashboards)
 *  - a row of labels over a row of values, in columns
 *        "Distance   Steps   Time\n2.04 km   2,692   23m 3s"                                       (Strava share images and feed)
 *  - a big number on a steps screen ("7,596" in a ring)                                            (Google Fit, Samsung, Mi Fitness…)
 * With the recogniser's word positions (in the browser), columns are matched by where they sit on the screen;
 * with plain text (tests), by their order.
 */
export type ShotGuess = {
  steps: number | null; km: number | null;
  /** Whole minutes (rounded) and the exact seconds, when the screen shows them. */
  minutes: number | null; seconds: number | null;
  sport: Sport | null; date: string | null; app: string | null; text: string;
  /** Why nothing useful was found, when we can tell (e.g. a Strava splits picture). */
  hint?: string | null;
  /** Text height (px) of each number as read, used to pick the better of two readings. */
  h?: { steps?: number; km?: number; seconds?: number };
  /** The cells as read, one line per row (for checking what the reader saw). */
  rows?: string[];
};

type Kind = 'steps' | 'km' | 'time' | 'other';
type Box = { x0: number; y0: number; x1: number; y1: number };
/** A run of words standing together on one line (columns are split apart by wide gaps). */
export type Cell = { text: string; box?: Box; line: number };

/** What one number on the screen is. `t` = what its own unit says it is; 'num' = a bare number. */
type Val = { t: 'km' | 'steps' | 'time' | 'mmss' | 'metres' | 'num' | 'other'; n: number; raw: string; dec: boolean };

// ---------- labels ----------
const LABELS: [RegExp, Kind, number][] = [
  // [pattern, kind, priority (higher wins when several are found)]
  [/^(moving time|moving)$/, 'time', 6],
  [/^(time|duration|workout time|total time|activity time|walking time|running time|riding time|exercise duration|duration time|समय)$/, 'time', 5],
  [/^(elapsed time|elapsed)$/, 'time', 4],
  [/^(active time|active minutes|active mins?|exercise time|move min(?:ute)?s?|exercise minutes|min|mins|minutes)$/, 'time', 2],
  [/^(exercise)$/, 'time', 1],
  [/^(distance|dist|total distance|walking ?\+ ?running distance|walking running distance|walk distance|run distance|kilomet(?:er|re)s|km|kms|miles|mi|दूरी)$/, 'km', 5],
  [/^(walking|running|cycling|riding)$/, 'km', 1],      // "5.6 mi / Walking" on dashboard tiles
  [/^(steps?|step count|total steps|steps today|daily steps|कदम)$/, 'steps', 5],
  [/^(calories|cal|kcal|active calories|total calories|energy|active energy|active kilocalories|kilocalories|move|pace|avg pace|average pace|avg\.? pace|speed|avg speed|average speed|max speed|elevation|elev gain|elevation gain|elev|heart rate|avg heart rate|avg hr|max hr|max heart rate|bpm|cadence|power|avg power|weighted avg power|energy output|total work|max speed|moving pace|avg elapsed pace|floors|floors climbed|stand|heart pts|heart points|relative effort|achievements|kudos|goal|remaining|this week|activities|sleep|weight|spo2|stress|bmi)$/, 'other', 0],
];
const norm = (s: string) => s.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[.:·•|]/g, ' ').replace(/\s+/g, ' ').trim();
function labelOf(s: string): { kind: Kind; pri: number } | null {
  const t = norm(s);
  for (const [re, kind, pri] of LABELS) if (re.test(t)) return { kind, pri };
  return null;
}

// ---------- values ----------
const P = {
  hms: /^(\d{1,2}):([0-5]\d):([0-5]\d)(?!\d)/,
  mmss: /^(\d{1,3}):([0-5]\d)(?![\d:])(\s*(?:\/\s*(?:km|mi)|min\s*\/\s*(?:km|mi)|[ap]\.?m\b))?/i,
  pace: /^(\d{1,2})\s*['’′](\d{2})\s*["”″]?/,
  hm: /^(\d{1,2})\s*h(?:rs?|ours?)?\.?\s*(?:(\d{1,2})\s*m(?:in(?:ute)?s?)?\.?(?![a-z]))?\s*(?:(\d{1,2})\s*s(?:ec(?:ond)?s?)?\.?)?(?![a-z\d])/i,
  ms: /^(\d{1,3})\s*m(?:in(?:ute)?s?)?\.?\s*(\d{1,2})\s*s(?:ec(?:ond)?s?)?\.?(?![a-z])/i,
  min: /^(\d{1,4})\s*(?:min(?:ute)?s?|mins?)\.?(?![a-z])/i,
  km: /^(\d{1,3}(?:[.,]\d{1,3})?)\s*(km|kms|kilomet(?:er|re)s?|mi|miles?)\.?(?![a-z/])(?!\s*\/\s*h)/i,
  steps: /^(\d{1,3}(?:[,.\s]\d{3})+|\d{1,6})\s*(?:steps?|stp|कदम)(?![a-z])/i,
  other: /^(\d[\d,.]*)\s*(kcal|cal(?:ories)?|bpm|%|km\s*\/\s*h|kph|mph|spm|ft|floors?|kg|lbs?|\/\s*km|\/\s*mi)(?![a-z])/i,
  metres: /^(\d{1,5}(?:[.,]\d+)?)\s*m(?:etres|eters)?(?![a-z\d])/i,
  num: /^(\d{1,3}(?:,\d{3})+(?!\d)|\d{1,3}(?:\.\d{3})+(?![\d.,])|\d+(?:[.,]\d+)?)/,
};
const intOf = (raw: string) => Number(raw.replace(/[^\d]/g, ''));
const decOf = (raw: string) => {
  let r = raw.trim();
  if (/^\d+,\d{1,2}$/.test(r)) r = r.replace(',', '.');    // decimal comma: "5,61 km"
  return Number(r.replace(/,/g, ''));
};

/** Every number in a piece of text, read with its unit. */
export function valuesIn(text: string): Val[] {
  const out: Val[] = [];
  let i = 0;
  while (i < text.length) {
    const prev = i ? text[i - 1] : ' ';
    if (!/\d/.test(text[i]) || /[\d.,:]/.test(prev) || (/[a-z]/i.test(prev) && !/[x×]/i.test(prev))) { i++; continue; }
    const s = text.slice(i);
    let m: RegExpMatchArray | null, v: Val | null = null;
    // "7,596 /6,000": the number after a slash is a goal, not a reading
    if (/\/\s*$/.test(text.slice(Math.max(0, i - 3), i)) && (m = s.match(P.num))) { out.push({ t: 'other', n: 0, raw: m[1], dec: false }); i += m[1].length; continue; }
    if ((m = s.match(P.hms))) v = { t: 'time', n: +m[1] * 3600 + +m[2] * 60 + +m[3], raw: m[0], dec: false };
    else if ((m = s.match(P.pace))) v = { t: 'other', n: 0, raw: m[0], dec: false };
    else if ((m = s.match(P.mmss))) v = m[3] ? { t: 'other', n: 0, raw: m[0], dec: false } : { t: 'mmss', n: +m[1] * 60 + +m[2], raw: m[0], dec: false };
    else if ((m = s.match(P.hm))) v = { t: 'time', n: +m[1] * 3600 + (m[2] ? +m[2] * 60 : 0) + (m[3] ? +m[3] : 0), raw: m[0], dec: false };
    else if ((m = s.match(P.ms))) v = { t: 'time', n: +m[1] * 60 + +m[2], raw: m[0], dec: false };
    else if ((m = s.match(P.min))) v = { t: 'time', n: +m[1] * 60, raw: m[0], dec: false };
    else if ((m = s.match(P.km))) { const n = decOf(m[1]) * (/^mi/i.test(m[2]) ? 1.609344 : 1); v = { t: 'km', n, raw: m[0], dec: /[.,]/.test(m[1]) }; }
    else if ((m = s.match(P.steps))) v = { t: 'steps', n: intOf(m[1]), raw: m[0], dec: false };
    else if ((m = s.match(P.other))) v = { t: 'other', n: decOf(m[1]), raw: m[0], dec: false };
    else if ((m = s.match(P.metres))) v = { t: 'metres', n: decOf(m[1]), raw: m[0], dec: false };
    else if ((m = s.match(P.num))) {
      const r = m[1];
      const thousands = /^\d{1,3}(?:[,.]\d{3})+$/.test(r) && !/^\d\.\d{3}$/.test(r) ? true : /^\d{1,3}(?:,\d{3})+$/.test(r);
      v = { t: 'num', n: thousands ? intOf(r) : decOf(r), raw: r, dec: !thousands && /[.,]/.test(r) };
      // "2.692" alone is far more often 2,692 steps (dot as thousands separator) than 2.692 of something
      if (/^\d\.\d{3}$/.test(r)) v = { t: 'num', n: intOf(r), raw: r, dec: false };
    }
    if (v) { out.push(v); i += v.raw.length; } else i++;
  }
  return out;
}

// ---------- OCR clean-up ----------
export function cleanOcr(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/(?<=\d)[Oo](?=\d)/g, '0').replace(/(?<![A-Za-z])[Oo](?=[.,]\d)/g, '0')        // "O.1km" → "0.1km"
    .replace(/(?<=\d)[lI|](?=\d)/g, '1')
    .replace(/(?<=\b\d{1,3})\/(?=\d{1,2}\s*(?:km|mi)\b)/gi, '.')                                 // "2/04 km" → "2.04 km"
    .replace(/(?<=\b\d{1,3}),\s+(?=\d{3}\b)/g, ',')                                               // "7, 596" → "7,596"
    .replace(/(?<=(?:^|[^\d.,:])\d{1,3})\s*[’'‘`]\s*(?=\d{3}(?!\d))/g, ',')                   // "7 ’ 596" → "7,596"
    .replace(/(?<=\d)\s+1(?=\d{1,3}(?:,\d{3})+\b)/g, ' /')                                       // "7,596 16,000" → "7,596 /6,000" (goal)
    .replace(/(?<=\d\s?h\s?)[éèbG](?=\s?m)/g, '6').replace(/(?<=\d\s?h\s?)[S§](?=\s?m)/g, '5')   // "1hém" → "1h6m"
    .replace(/(?<=\d[.,]\d)%(?=\s*km)/g, '4')                                                // "2.0% km" → "2.04 km"
    .replace(/\b(time|duration)\s*[Il|](?=\s*h\s*\d)/gi, '$1 1')                                  // "TIMEIH3M" → "TIME 1H3M"
    .replace(/\b(TIME|DISTANCE|DIST|STEPS|CAL|CALORIES|ELEV|ELEV GAIN|PACE|SPEED|AVG SPEED|DURATION)(?=\d)/gi, '$1 ')  // "DISTANCE5.01 KM" (Strava pills)
    .replace(/(?<=\d)\s*Kms?\b/g, (x) => x.toLowerCase());
}

// ---------- reading the cells ----------
type Found = { kind: Kind; v: Val; pri: number; line: number; h?: number };

/** Words on one line → cells (split where the gap is wide, i.e. between columns). */
export function cellsFromWords(words: { text: string; bbox: Box }[], line: number): Cell[] {
  const ws = words.filter((w) => w.text.trim()).sort((a, b) => a.bbox.x0 - b.bbox.x0);
  if (!ws.length) return [];
  const h = Math.max(...ws.map((w) => w.bbox.y1 - w.bbox.y0), 8);
  const cells: Cell[] = [];
  let cur = { text: ws[0].text, box: { ...ws[0].bbox } };
  for (let i = 1; i < ws.length; i++) {
    const w = ws[i];
    if (w.bbox.x0 - cur.box.x1 > h * 1.15) { cells.push({ ...cur, line }); cur = { text: w.text, box: { ...w.bbox } }; }
    else { cur.text += ' ' + w.text; cur.box.x1 = Math.max(cur.box.x1, w.bbox.x1); cur.box.y0 = Math.min(cur.box.y0, w.bbox.y0); cur.box.y1 = Math.max(cur.box.y1, w.bbox.y1); }
  }
  cells.push({ ...cur, line });
  return cells.map((c) => ({ ...c, text: cleanOcr(c.text) }));
}

/** Plain text (no positions) → one list of cells per line, split into label and value pieces. */
function cellsFromText(t: string): Cell[][] {
  return t.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l, line) => splitCells(l).map((text) => ({ text, line })));
}
/** "Distance Steps Time" → three label cells; "2.04 km 2,692 23m 3s" → three value cells. */
function splitCells(l: string): string[] {
  const parts = l.split(/\s{2,}|\s*[|·•]\s*/).map((x) => x.trim()).filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    // a run of labels: split at each known label word
    const ws = p.split(/\s+/);
    if (ws.length > 1 && !/\d/.test(p)) {
      let i = 0;
      while (i < ws.length) {
        let took = 0;
        for (let k = Math.min(4, ws.length - i); k >= 1; k--) if (labelOf(ws.slice(i, i + k).join(' '))) { out.push(ws.slice(i, i + k).join(' ')); took = k; break; }
        if (!took) { out.push(ws[i]); took = 1; }
        i += took;
      }
      continue;
    }
    // values (and any label in front of them)
    const vals = valuesIn(p);
    if (vals.length <= 1) { out.push(p); continue; }
    let rest = p;
    for (const v of vals) {
      const at = rest.indexOf(v.raw);
      if (at > 0 && rest.slice(0, at).trim()) out.push(rest.slice(0, at).trim());
      out.push(v.raw.trim());
      rest = rest.slice(at + v.raw.length);
    }
    if (rest.trim()) out.push(rest.trim());
  }
  return out;
}

const cx = (b: Box) => (b.x0 + b.x1) / 2;
const overlapX = (a: Box, b: Box) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);

/** A cell of words with no digits that is really several labels ("Heart Pts Steps") → one cell per label. */
function splitLabelRun(c: Cell): Cell[] {
  if (/\d/.test(c.text) || labelOf(c.text)) return [c];
  const ws = c.text.split(/\s+/);
  const parts: string[] = [];
  let i = 0;
  while (i < ws.length) {
    let took = 0;
    for (let k = Math.min(4, ws.length - i); k >= 1; k--) if (labelOf(ws.slice(i, i + k).join(' '))) { parts.push(ws.slice(i, i + k).join(' ')); took = k; break; }
    if (!took) return [c];               // not made only of labels: leave it alone
    i += took;
  }
  if (parts.length < 2 || !c.box) return parts.length < 2 ? [c] : parts.map((text) => ({ text, line: c.line }));
  const total = parts.reduce((n, p) => n + p.length, 0) + parts.length - 1, w = c.box.x1 - c.box.x0;
  let x = c.box.x0;
  return parts.map((text) => { const x1 = x + (w * text.length) / total; const cell = { text, line: c.line, box: { ...c.box!, x0: x, x1 } }; x = x1 + (w / total); return cell; });
}

/** How well a value suits a label: high = clearly belongs, negative = clearly not. */
function compat(kind: Kind, v: Val): number {
  switch (kind) {
    case 'km': return v.t === 'km' ? 3 : v.t === 'num' && v.dec ? 2 : v.t === 'metres' ? 1 : v.t === 'num' ? 0 : -5;
    case 'steps': return v.t === 'steps' ? 3 : v.t === 'num' && !v.dec ? 2 : -5;
    case 'time': return v.t === 'time' || v.t === 'mmss' ? 3 : v.t === 'num' && !v.dec && v.n <= 600 ? 1 : -5;
    default: return v.t === 'other' ? 2 : v.t === 'num' ? 1 : -2;
  }
}

function readCells(lines0: Cell[][]): { found: Found[]; used: Set<Cell> } {
  const lines = lines0.map((r) => r.flatMap(splitLabelRun));
  const found: Found[] = [];
  const used = new Set<Cell>();
  let cur: Cell | null = null;   // the cell the next add() reads from (for its text height)
  const add = (kind: Kind, v: Val, pri: number, line: number) => found.push({ kind, v, pri, line, h: cur?.box ? cur.box.y1 - cur.box.y0 : undefined });
  const firstVal = (c: Cell) => valuesIn(c.text)[0] ?? null;
  const isLabel = (c: Cell) => !!labelOf(c.text) && !/\d/.test(c.text);
  const valueCells = (r: Cell[] | undefined) => (r ?? []).filter((c) => !used.has(c) && !isLabel(c) && firstVal(c));
  const gap = (a: Cell, b: Cell) => (a.box && b.box ? Math.abs((a.box.y0 + a.box.y1) / 2 - (b.box.y0 + b.box.y1) / 2) : Math.abs(a.line - b.line) * 40);

  // 1. label and value in one cell: "Steps 7,596" · "Distance: 2.33 km" · "52 mins Active time"
  for (let li = 0; li < lines.length; li++) for (const c of lines[li]) {
    const lm = c.text.match(/^([^\d]{2,30}?)[:\s]+(\d.*)$/);
    const lab = lm ? labelOf(lm[1]) : null;
    cur = c;
    if (lab && lm) { const v = valuesIn(lm[2])[0]; if (v) { add(lab.kind, v, lab.pri + 1, li); used.add(c); continue; } }
    const lm2 = c.text.match(/^(\d[^a-z]*?(?:\s*(?:km|kms|mi|min|mins|h|m|s|kcal|cal|steps?))*)\.?\s+([a-z][a-z +]{2,30})$/i);
    const lab2 = lm2 ? labelOf(lm2[2]) : null;
    if (lab2 && lm2) { const v = valuesIn(lm2[1])[0]; if (v) { add(lab2.kind, v, lab2.pri, li); used.add(c); } }
  }

  // 2. a row of labels over or under a row of values with the same count: pair them in order.
  //    When values sit both above and below, the side whose numbers suit the labels wins.
  const rowDone = new Set<number>();
  for (let li = 0; li < lines.length; li++) {
    const row = lines[li];
    const labels = row.filter(isLabel);
    if (labels.length < 2 || labels.length !== row.length) continue;
    const opts = [li + 1, li - 1].map((r) => ({ r, vs: valueCells(lines[r]) })).filter((o) => o.vs.length === labels.length);
    const score = (vs: Cell[]) => labels.reduce((n, l, j) => n + compat(labelOf(l.text)!.kind, firstVal(vs[j])!), 0);
    const pick = opts.sort((a, b) => score(b.vs) - score(a.vs) || gap(a.vs[0], labels[0]) - gap(b.vs[0], labels[0]))[0];
    if (!pick || score(pick.vs) < 0) continue;
    labels.forEach((l, j) => { const lab = labelOf(l.text)!; cur = pick.vs[j]; add(lab.kind, firstVal(pick.vs[j])!, lab.pri, li); used.add(pick.vs[j]); used.add(l); });
    rowDone.add(li);
  }

  // 3. every other label: the value beside it, or the best-suited value just over or under it
  // (steps, distance and time labels choose first, so "Calories" or "Heart Pts" can't take their numbers)
  const singles = lines.flatMap((row, li) => (rowDone.has(li) ? [] : row.filter((c) => isLabel(c) && !used.has(c)).map((l) => ({ l, li, row }))))
    .sort((a, b) => Number(labelOf(a.l.text)!.kind === 'other') - Number(labelOf(b.l.text)!.kind === 'other'));
  for (const { l, li, row } of singles) {
    {
      const lab = labelOf(l.text)!;
      const next = row[row.indexOf(l) + 1];
      if (next && !used.has(next) && !isLabel(next) && firstVal(next) && compat(lab.kind, firstVal(next)!) >= 0
        && (!l.box || !next.box || next.box.x0 - l.box.x1 < (l.box.x1 - l.box.x0) * 4)) {
        cur = next; add(lab.kind, firstVal(next)!, lab.pri, li); used.add(next); continue;
      }
      let best: { c: Cell; s: number } | null = null;
      for (const r of [li + 1, li - 1, li + 2, li - 2]) {
        const vs = valueCells(lines[r]);
        if (!vs.length) continue;
        let cands = vs;
        if (l.box && vs[0].box) cands = vs.filter((c) => overlapX(c.box!, l.box!) > 0);
        else if (!(vs.length === 1 && (lines[r]?.length ?? 0) <= 2)) cands = [];
        for (const c of cands) {
          const s = compat(lab.kind, firstVal(c)!) * 1000 - gap(c, l) - (l.box && c.box ? Math.abs(cx(c.box) - cx(l.box)) : 0);
          if (compat(lab.kind, firstVal(c)!) >= 0 && (!best || s > best.s)) best = { c, s };
        }
      }
      if (best) { cur = best.c; add(lab.kind, firstVal(best.c)!, lab.pri, li); used.add(best.c); }
    }
  }

  // 4. anything with its own unit, wherever it is
  for (let li = 0; li < lines.length; li++) for (const c of lines[li]) {
    if (used.has(c)) continue;
    cur = c;
    for (const v of valuesIn(c.text)) {
      if (v.t === 'km') add('km', v, 0, li);
      else if (v.t === 'steps') add('steps', v, 0, li);
      else if (v.t === 'time') add('time', v, 0, li);
    }
  }
  return { found, used };
}

// ---------- turning found numbers into steps / km / seconds ----------
function asSteps(v: Val): number | null {
  if (v.t !== 'steps' && v.t !== 'num') return null;
  if (v.dec) return null;
  return v.n >= 10 && v.n <= 100000 ? Math.round(v.n) : null;
}
function asKm(v: Val, steps: number | null): number | null {
  let n: number;
  if (v.t === 'km') n = v.n;
  else if (v.t === 'metres') n = v.n / 1000;
  else if (v.t === 'num') {
    n = v.n;
    // OCR sometimes drops the decimal point ("5.91" → "591"). Put it back where it makes sense.
    if (!v.dec && n >= 100) {
      const cands = [n / 100, n / 10];
      const fromSteps = steps ? steps / 1300 : null;
      n = fromSteps ? cands.reduce((a, b) => (Math.abs(b - fromSteps) < Math.abs(a - fromSteps) ? b : a)) : cands[0];
    }
  } else return null;
  if (v.t === 'km' && !v.dec && n >= 100) n = asKm({ ...v, t: 'num' }, steps) ?? n;
  return n > 0 && n < 400 ? n : null;
}
function asSeconds(v: Val): number | null {
  if (v.t === 'time' || v.t === 'mmss') return v.n > 0 && v.n <= 86400 ? v.n : null;
  if (v.t === 'num' && !v.dec && v.n > 0 && v.n <= 600) return v.n * 60;   // "45" under "Move Min"
  return null;
}

function dateOf(t: string): string | null {
  const td = today();
  if (/\btoday\b/i.test(t)) return td;
  if (/\byesterday\b/i.test(t)) return addDays(td, -1);
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const year = Number(td.slice(0, 4));
  const fit = (mo: number, d: number, y0?: number) => {
    if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
    let y = y0 ?? year; let s = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (!y0 && s > td) { y -= 1; s = `${y}-${s.slice(5)}`; }
    return s <= td && s >= addDays(td, -60) ? s : null;
  };
  let m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?(?:\s+(20\d\d))?/i);
  if (m) return fit(MON.indexOf(m[2].toLowerCase()) + 1, +m[1], m[3] ? +m[3] : undefined);
  m = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b,?(?:\s+(20\d\d))?/i);
  if (m) return fit(MON.indexOf(m[1].toLowerCase()) + 1, +m[2], m[3] ? +m[3] : undefined);
  m = t.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d|\d\d)\b/);
  if (m) return fit(+m[2], +m[1], m[3].length === 2 ? 2000 + +m[3] : +m[3]);   // dd/mm/yyyy, as phones in India show it
  return null;
}

const APPS: [RegExp, string][] = [
  [/strava/i, 'Strava'], [/google fit|heart pts|move min/i, 'Google Fit'], [/samsung health/i, 'Samsung Health'],
  [/apple watch|fitness\+|move\s+exercise\s+stand/i, 'Apple'], [/mi fitness|zepp|amazfit/i, 'Zepp / Mi Fitness'], [/fitbit/i, 'Fitbit'],
  [/garmin/i, 'Garmin'], [/nike run club|\bnrc\b/i, 'Nike Run Club'], [/huawei/i, 'Huawei Health'], [/noise ?fit/i, 'NoiseFit'], [/boat|crest/i, 'boAt'],
  [/pacer/i, 'Pacer'], [/adidas running|runtastic/i, 'adidas Running'], [/map ?my ?(walk|run|ride)/i, 'MapMy'],
];

const sportHint = (t: string) => (/\b(cycl|bike|biking|ride|riding)/i.test(t) ? 'ride' : null);

/** The main entry: read cells (with positions when the recogniser gives them) and the full text. */
export function parseShot(lines: Cell[][], fullText: string): ShotGuess {
  const t = cleanOcr(fullText);
  const { found, used } = readCells(lines);
  const best = (k: Kind) => found.filter((f) => f.kind === k).sort((a, b) => b.pri - a.pri || a.line - b.line);

  const h: NonNullable<ShotGuess['h']> = {};
  let steps: number | null = null;
  for (const f of best('steps')) { const s = asSteps(f.v); if (s !== null) { steps = s; h.steps = f.h; break; } }
  let km: number | null = null, kmLine = -1;
  for (const f of best('km')) { const k = asKm(f.v, steps); if (k !== null) { km = k; kmLine = f.line; h.km = f.h; break; } }
  let seconds: number | null = null;
  for (const f of best('time')) { const s = asSeconds(f.v); if (s !== null) { seconds = s; h.seconds = f.h; break; } }

  // A row like "2.04 km   2,692   23m 3s" with no labels read: the plain whole number in it is the steps.
  if (steps === null && kmLine >= 0) {
    for (const li of [kmLine, kmLine + 1, kmLine - 1]) {
      const vs = (lines[li] ?? []).filter((c) => !used.has(c) || valuesIn(c.text).some((v) => v.t === 'km')).flatMap((c) => valuesIn(c.text));
      if (!vs.some((v) => v.t === 'km')) continue;
      const n = vs.find((v) => v.t === 'num' && !v.dec && v.n >= 100 && v.n <= 100000);
      if (n) { steps = n.n; break; }
    }
  }
  // A big number on a screen about steps (e.g. "7,596" inside a ring)
  if (steps === null && /\bsteps?\b|कदम/i.test(t)) {
    const nums = lines.flat().filter((c) => !used.has(c)).flatMap((c) => valuesIn(c.text)).filter((v) => v.t === 'num' && !v.dec && v.n >= 100 && v.n <= 100000 && !(v.n >= 1990 && v.n <= 2100));
    if (nums.length) steps = Math.max(...nums.map((v) => v.n));
  }
  // A lone "28:41" on a workout screen with a distance is its duration (not the clock, not a pace).
  if (seconds === null && km !== null) {
    const mm = lines.slice(1).flat().flatMap((c) => valuesIn(c.text)).find((v) => v.t === 'mmss');
    if (mm) seconds = mm.n;
  }
  if (seconds !== null && (seconds < 30 || seconds > 86400)) seconds = null;

  // Strava stacks (Distance / Steps / Time with the small labels lost): a plain whole number next to the
  // distance, at a believable steps-per-km, is the steps.
  if (steps === null && km !== null && kmLine >= 0) {
    const near = lines.slice(Math.max(0, kmLine - 3), kmLine + 4).flat().filter((c) => !used.has(c) || c.line === kmLine);
    const n = near.flatMap((c) => valuesIn(c.text)).filter((v) => v.t === 'num' && !v.dec && v.n >= 100 && v.n <= 100000 && v.n / km > 400 && v.n / km < 3500);
    if (n.length === 1) steps = n[0].n;
  }

  // A steps count that can't go with the distance (e.g. "76" for 5 km) is a misreading: keep the distance.
  if (steps !== null && km !== null && sportHint(t) !== 'ride' && (steps / km < 300 || steps / km > 4000)) steps = null;

  // A Strava "Splits" picture has paces per km, not the walk's distance or time.
  let hint: string | null = null;
  if (/\bsplits\b/i.test(t) && km === null) {
    seconds = null; steps = null;
    hint = 'This Strava picture shows splits only. Please use the one with Distance and Time, or type them below.';
  }

  const sport: Sport | null = /\b(cycl|bike|biking|ride|riding)/i.test(t) ? 'ride' : /\b(run|running|jog)/i.test(t) ? 'run' : /\b(walk|walking|steps|hike|hiking)/i.test(t) ? 'walk' : null;
  return {
    steps, km: km === null ? null : Math.round(km * 100) / 100,
    seconds: seconds === null ? null : Math.round(seconds), minutes: seconds === null ? null : Math.round(seconds / 60),
    sport, date: dateOf(t), app: APPS.find(([re]) => re.test(t))?.[1] ?? null, text: t,
    hint, h, rows: lines.map((r) => r.map((c) => c.text).join(' ║ ')),
  };
}

/** Plain text only (no word positions). */
export function parseFitnessText(raw: string): ShotGuess {
  const t = cleanOcr(raw);
  return parseShot(cellsFromText(t), t);
}

/**
 * Two readings of the same screenshot (one large for small labels, one smaller for big bold numbers) → one.
 * Per number: the readings agree → that; only one has it → that one; they differ → the one that fits the other
 * numbers (a walk is roughly 900–2,000 steps a km), else the one read at the text size the recogniser likes best.
 */
export function mergeGuesses(a: ShotGuess, b: ShotGuess, scaleB: number): ShotGuess {
  const ideal = 34;
  const fits = (steps: number | null, km: number | null) => !steps || !km || (steps / km > 400 && steps / km < 3500);
  const pick = <K extends 'steps' | 'km' | 'seconds'>(k: K, ok: (v: number) => boolean): number | null => {
    const x = a[k] as number | null, y = b[k] as number | null;
    if (x === y) return x;
    if (x === null || y === null) { const only = (x ?? y)!; return ok(only) ? only : null; }   // one reading only, and it doesn't fit: leave it empty
    if (ok(x) !== ok(y)) return ok(x) ? x : y;
    if (k === 'seconds') {     // "1h 6m" read once as "1h": keep the more detailed time
      const detail = (v: number) => Number(v % 60 !== 0) + Number(Math.floor(v / 60) % 60 !== 0);
      if (detail(x) !== detail(y)) return detail(x) > detail(y) ? x : y;
    }
    const hx = a.h?.[k], hy = b.h?.[k];
    if (hx && hy) return Math.abs(hx - ideal) <= Math.abs(hy * scaleB - ideal * scaleB) ? x : y;
    return x;
  };
  const km = pick('km', (v) => fits(a.steps ?? b.steps, v));
  const steps = pick('steps', (v) => fits(v, km));
  const seconds = pick('seconds', () => true);
  return { ...a, km, steps, seconds, minutes: seconds === null ? null : Math.round(seconds / 60), sport: a.sport ?? b.sport, date: a.date ?? b.date, app: a.app ?? b.app, hint: km === null && steps === null ? (a.hint ?? b.hint ?? null) : null, text: a.text + '\n' + b.text };
}
