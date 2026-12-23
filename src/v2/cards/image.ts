import type { CardData } from '../feedData';
import { artOf } from './designs';
import { blend, H, LOGO, paletteOf, txt, W, MEDIUM, inkOn } from './kit';

const load = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
const svg = (inner: string, w: number, h: number, vw = W, vh = H) =>
  'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${vw} ${vh}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif">${inner}</svg>`);

/**
 * The card as a picture for a story, reel or WhatsApp status (1080 × 1920): the card, the app's name above it
 * and an invitation below, on a ground made from the card's own colours. The top and bottom 250 px stay empty,
 * because Instagram covers them.
 */
export async function cardImage(c: CardData, name: string, city: string | null, quote: number): Promise<File> {
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920;
  const g = cv.getContext('2d')!, P = paletteOf(c), ground = blend(P.cool, P.ink, .45), I = inkOn(ground, P);
  const q = g.createRadialGradient(540, 860, 100, 540, 960, 1250); q.addColorStop(0, blend(P.cool, P.bg2, .1)); q.addColorStop(1, blend(ground, P.ink, .35)); g.fillStyle = q; g.fillRect(0, 0, 1080, 1920);
  const CW = 860, S = CW / W, CH = H * S, X = (1080 - CW) / 2, Y = 336, art = artOf({ c, name, city, quote, u: 'img' });
  g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 80; g.shadowOffsetY = 34; g.fillStyle = P.ink; g.beginPath(); g.roundRect(X, Y, CW, CH, 34 * S); g.fill(); g.restore();
  // The card's layers, drawn at full size so they stay sharp.
  const face = document.createElement('canvas'); face.width = CW; face.height = Math.round(CH); const f = face.getContext('2d')!;
  if (art.paint) { f.save(); f.scale(S, S); art.paint(f); f.restore(); }
  const logo = await load(LOGO);
  for (const s of [art.back, art.mid, art.front]) if (s) {
    // Pictures inside a picture are not loaded, so the app icon is drawn separately.
    const icon = s.match(/<image href="[^"]*" x="([-\d.]+)" y="([-\d.]+)" width="([-\d.]+)"/);
    f.drawImage(await load(svg(s.replace(/<image [^>]*\/>/g, ''), CW, Math.round(CH))), 0, 0);
    if (icon) f.drawImage(logo, +icon[1] * S, +icon[2] * S, +icon[3] * S, +icon[3] * S);
  }
  g.save(); g.beginPath(); g.roundRect(X, Y, CW, CH, 34 * S); g.clip(); g.drawImage(face, X, Y); g.restore();
  g.drawImage(logo, 110, 212, 84, 84);
  g.drawImage(await load(svg(
    `${txt('Namdhari Fitness Connect', 216, 256, 60, { fill: I })}${txt('Fitness and healthy habit challenges', 217, 294, 34, { face: MEDIUM, fill: blend(I, ground, .25) })}
     ${txt('Join me in the next challenge', 540, Y + CH + 82, 66, { fill: I, anchor: 'middle' })}${txt('Walk, run, ride and build healthy habits together', 540, Y + CH + 128, 38, { face: MEDIUM, fill: blend(I, ground, .22), anchor: 'middle' })}`, 1080, 1920, 1080, 1920)), 0, 0);
  const blob: Blob = await new Promise((r) => cv.toBlob((b) => r(b!), 'image/png'));
  return new File([blob], `${(c.multi ? 'my-challenges' : c.title).replace(/[^\w]+/g, '-').toLowerCase()}-card.png`, { type: 'image/png' });
}

export const canShareFiles = () => {
  try { return !!(navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }).canShare?.({ files: [new File([''], 'x.png', { type: 'image/png' })] }); } catch { return false; }
};
function save(file: File) {
  const el = document.createElement('a'); el.href = URL.createObjectURL(file); el.download = file.name;
  document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(el.href), 4000);
}
/** Download the picture to the phone or computer. */
export async function downloadCardImage(c: CardData, name: string, city: string | null, quote: number) { save(await cardImage(c, name, city, quote)); }
/** Open the phone's share sheet, or download where sharing isn't available. */
export async function shareCardImage(c: CardData, name: string, city: string | null, quote: number) {
  const file = await cardImage(c, name, city, quote);
  if (canShareFiles()) {
    try { await navigator.share({ files: [file], text: 'My progress on Namdhari Fitness Connect' }); return; }
    catch (e) { if ((e as Error)?.name === 'AbortError') return; }
  }
  save(file);
}
