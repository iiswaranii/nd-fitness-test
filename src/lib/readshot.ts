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
type TWorker = { recognize: (img: HTMLCanvasElement | File) => Promise<{ data: { text: string; lines?: TLine[] } }>; terminate: () => Promise<unknown> };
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
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) { const y = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0; d[i] = y; hist[y]++; }
  // stretch the middle 98% of the brightness range to full black…white
  const total = d.length / 4; let lo = 0, hi = 255, acc = 0;
  for (; lo < 255; lo++) { acc += hist[lo]; if (acc > total * .01) break; }
  acc = 0; for (; hi > 0; hi--) { acc += hist[hi]; if (acc > total * .01) break; }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) { const y = Math.max(0, Math.min(255, ((d[i] - lo) * 255) / span)); d[i] = d[i + 1] = d[i + 2] = y; }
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
    // Two readings: large (small grey labels come out) and smaller (big bold numbers come out right).
    const read = async (w: number) => {
      const { data } = await worker.recognize(await prepare(file, w));
      return parseShot(linesToCells(data.lines), data.text || '');
    };
    let big: ShotGuess | null = null, small: ShotGuess | null = null;
    try { big = await read(1800); } catch { /* phone short of memory: the smaller reading alone */ }
    pass = 1;
    try { small = await read(1000); } catch (e) { if (!big) throw e; }
    let guess = big && small ? mergeGuesses(big, small, 1800 / 1000) : (big ?? small)!;
    // Nothing found in the cleaned-up picture: try the original once (some colourful screens read better as they are).
    if (guess.km === null && guess.steps === null) {
      try {
        const { data } = await worker.recognize(file);
        const g2 = parseShot(linesToCells(data.lines), data.text || '');
        if (g2.km !== null || g2.steps !== null) guess = g2;
      } catch { /* keep the first reading */ }
    }
    return guess;
  } finally {
    await worker.terminate().catch(() => {});
  }
}
