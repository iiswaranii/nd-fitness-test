import { cellsFromWords, mergeGuesses, parseShot, type Cell, type ShotGuess } from './shotparse';

export type { ShotGuess } from './shotparse';
export { parseFitnessText } from './shotparse';

/**
 * Reads a screenshot of any fitness app (Strava, Google Fit, Samsung Health, Apple Health / Fitness, Mi Fitness,
 * Zepp / Amazfit, Fitbit, Garmin, Nike Run Club, Noise, boAt, Huawei Health, Pacer…) on the phone itself and
 * picks out steps, distance, time and the day. Nothing is uploaded: the text recogniser runs in the browser.
 * The member always checks the numbers before saving.
 */
type TWord = { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } };
type TLine = { text: string; words: TWord[] };
type TWorker = { setParameters: (p: Record<string, string>) => Promise<unknown>; recognize: (img: HTMLCanvasElement | File) => Promise<{ data: { text: string; lines?: TLine[] } }>; terminate: () => Promise<unknown> };
type TesseractGlobal = { createWorker: (lang: string, oem: number, opts: Record<string, unknown>) => Promise<TWorker> };

const dir = () => new URL(`${import.meta.env.BASE_URL}ocr/`, location.href).href;

/**
 * The recogniser is loaded from a fixed address in the app (public/ocr), not from a bundled chunk: a bundled
 * chunk's name changes with every update, and a phone still running the previous version would fail to load it.
 */
let lib: Promise<TesseractGlobal> | null = null;
function loadLib(): Promise<TesseractGlobal> {
  const w = window as unknown as { Tesseract?: TesseractGlobal };
  if (w.Tesseract) return Promise.resolve(w.Tesseract);
  lib ??= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = dir() + 'tesseract.min.js';
    s.onload = () => (w.Tesseract ? res(w.Tesseract) : rej(new Error('Text reader did not start')));
    s.onerror = () => { lib = null; rej(new Error('Could not load the text reader (check the internet connection)')); };
    document.head.appendChild(s);
  });
  return lib;
}

/**
 * Screenshots read far better as large, high-contrast greyscale: small grey labels on a map or a dark gradient
 * ("Distance  Steps  Time" on a Strava share image) are lost otherwise. `width` is the working width in pixels.
 */
async function prepare(file: File, width: number): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const k = width / bmp.width;
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.min(Math.round(bmp.height * k), 6000);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, c.width, Math.round(bmp.height * k));
  bmp.close?.();
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  // Strava "stickers" (and other overlays) are transparent pictures with white text: put the text on a
  // background of the opposite brightness, or it disappears.
  let seeThrough = 0, inkSum = 0, inkN = 0;
  for (let i = 0; i < d.length; i += 16) {
    if (d[i + 3] < 250) seeThrough++;
    if (d[i + 3] > 200) { inkSum += (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000; inkN++; }
  }
  const flatten = seeThrough > d.length / 16 * .05;
  const bg = inkN && inkSum / inkN > 128 ? 0 : 255;
  const W = c.width, H = c.height, n = W * H;
  const y = new Uint8ClampedArray(n);
  for (let i = 0, j = 0; j < n; i += 4, j++) {
    let v = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
    if (flatten) v = (v * d[i + 3] + bg * (255 - d[i + 3])) / 255;
    y[j] = v;
  }
  // Local contrast: each pixel against the average of its surroundings. Text then comes out dark on white
  // whatever is behind it (a map, a photo, a dark gradient, dark mode) and whether it is light or dark itself.
  const r = Math.max(8, Math.round(W / 22));
  const S = new Uint32Array((W + 1) * (H + 1));            // summed-area table for fast box averages
  for (let yy = 0; yy < H; yy++) {
    let row = 0;
    for (let x = 0; x < W; x++) { row += y[yy * W + x]; S[(yy + 1) * (W + 1) + x + 1] = S[yy * (W + 1) + x + 1] + row; }
  }
  const dev = new Uint8ClampedArray(n);
  const hist = new Uint32Array(256);
  for (let yy = 0; yy < H; yy++) {
    const y0 = Math.max(0, yy - r), y1 = Math.min(H, yy + r + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
      const mean = (S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0]) / ((y1 - y0) * (x1 - x0));
      const v = Math.abs(y[yy * W + x] - mean) * 2;
      dev[yy * W + x] = v; hist[Math.min(255, v | 0)]++;
    }
  }
  // scale so the strongest 0.5% (the text) is fully black; faint background texture stays white
  let hi = 255, acc = 0;
  for (; hi > 8; hi--) { acc += hist[hi]; if (acc > n * .005) break; }
  const top = Math.max(24, hi), floor = top * .18, gain = 255 / (top - floor);
  for (let i = 0, j = 0; j < n; i += 4, j++) { const v = 255 - Math.min(255, Math.max(0, dev[j] - floor) * gain); d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  return c;
}

function linesToCells(lines: TLine[] | undefined): Cell[][] {
  return (lines ?? []).map((l, i) => cellsFromWords(l.words ?? [], i)).filter((r) => r.length);
}

/** Recognise the text in an image file (in the browser). Loads the recogniser the first time (~7 MB, then cached). */
export async function readScreenshot(file: File, onProgress?: (p: number) => void): Promise<ShotGuess> {
  const T = await loadLib();
  let pass = 0;
  const base = dir();
  const worker = await T.createWorker('eng', 1, {
    workerPath: base + 'worker.min.js', corePath: base, langPath: base, gzip: true, workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => { if (m.status === 'recognizing text') onProgress?.(Math.min(1, (pass + m.progress) / 2)); },
  });
  try {
    // Automatic page layout (columns, tiles, pills). tesseract.js otherwise reads the page as one block of text,
    // which loses outlined or scattered numbers.
    // [working width, page layout mode]: large + automatic layout (small labels, columns, outlined pills),
    // then smaller + one block (big bold numbers, simple lists).
    const plan: [number, string][] = [[1800, '3'], [1000, '6']];
    // Two readings: large (small grey labels come out) and smaller (big bold numbers come out right).
    const read = async (w: number) => {
      const { data } = await worker.recognize(await prepare(file, w));
      return parseShot(linesToCells(data.lines), data.text || '');
    };
    let big: ShotGuess | null = null, small: ShotGuess | null = null;
    try { await worker.setParameters({ tessedit_pageseg_mode: plan[0][1] }); big = await read(plan[0][0]); } catch { /* phone short of memory: the smaller reading alone */ }
    pass = 1;
    try { await worker.setParameters({ tessedit_pageseg_mode: plan[1][1] }); small = await read(plan[1][0]); } catch (e) { if (!big) throw e; }
    let guess = big && small ? mergeGuesses(big, small, plan[0][0] / plan[1][0]) : (big ?? small)!;
    // Nothing found: look for scattered text anywhere (numbers inside outlined "pills" or rings are otherwise
    // skipped as pictures), then try the original picture as it is.
    const empty = (g: ShotGuess) => g.km === null && g.steps === null && g.seconds === null;
    for (const psm of ['11', '6']) {
      if (!empty(guess)) break;
      try {
        await worker.setParameters({ tessedit_pageseg_mode: psm });
        const g2 = await read(1400);
        if (!empty(g2)) guess = g2;
      } catch { /* keep the first reading */ }
    }
    await worker.setParameters({ tessedit_pageseg_mode: '3' }).catch(() => {});
    if (empty(guess) && !guess.hint) {
      try {
        const { data } = await worker.recognize(file);
        const g2 = parseShot(linesToCells(data.lines), data.text || '');
        if (!empty(g2)) guess = g2;
      } catch { /* keep the first reading */ }
    }
    return guess;
  } finally {
    await worker.terminate().catch(() => {});
  }
}
