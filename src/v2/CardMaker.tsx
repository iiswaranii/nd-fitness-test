import { useEffect, useMemo, useRef, useState } from 'react';
import { FullPage } from '../components/FullPage';
import { Button } from '../components/Form';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { useStore } from '../lib/store';
import { useSession } from '../lib/session';
import { friendlyError } from '../lib/errors';
import { addDays, diffDays, parse, today } from '../lib/dates';
import { progress, status, totalDays, unitOf } from '../lib/progress';
import { lookOf } from '../lib/look';
import type { Activity, Challenge, HabitLog } from '../lib/types';
import { toneOf } from './palette';
import { todayPct } from './Rings';
import { feedApi, QUOTES, type CardData, type CardLayout } from './feedData';
import { Card3D } from './cards/Card3D';
import { designOf, DESIGNS } from './cards/designs';
import { canShareFiles, downloadCardImage, shareCardImage } from './cards/image';
import { PALETTES, paletteOf } from './cards/kit';
import { sceneOf } from './Together';

const LAY_KEY = 'ndf-card-layout';
// The member's last colour and background, remembered for next time.
const pref = (k: string, ok: (v: string) => boolean) => { try { const v = localStorage.getItem(k); return v && ok(v) ? v : 'auto'; } catch { return 'auto'; } };
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

/** One character per day of the challenge: 0–9 for how full the day was, '-' for days still to come. */
function dayLog(c: Challenge, acts: Activity[], logs: HabitLog[], upto: string) {
  const n = totalDays(c), vals: number[] = [];
  for (let i = 0; i < n; i++) {
    const d = addDays(c.start_date, i); if (d > upto) { vals.push(-1); continue; }
    vals.push(c.category === 'habit' ? Math.min(100, todayPct(c, logs, acts, d)) / 100
      : acts.filter((a) => a.date === d && (!c.sport || a.sport === c.sport) && !a.removed_at).reduce((s, a) => s + (c.metric === 'distance' ? a.km : a.moving_s / 60), 0));
  }
  // Very long challenges: one mark for several days, so it still fits a card.
  const g = Math.ceil(n / 98), out: number[] = []; for (let i = 0; i < n; i += g) { const q = vals.slice(i, i + g).filter((v) => v >= 0); out.push(q.length ? q.reduce((s, v) => s + v, 0) / q.length : -1); }
  const top = c.category === 'habit' ? 1 : Math.max(...out, .001);
  return out.map((v) => (v < 0 ? '-' : v === 0 ? '0' : String(Math.max(1, Math.min(9, Math.round((v / top) * 9)))))).join('');
}

/** The card for one challenge as it stood at the end of `on` (default today). */
export function cardFor(c: Challenge, acts: Activity[], logs: HabitLog[], on = today()): CardData {
  const upto = on < c.end_date ? on : c.end_date;
  const a = acts.filter((x) => x.date <= upto), l = logs.filter((x) => x.date <= upto);
  const p = progress(c, a, l);
  let streak = 0;
  if (c.category === 'habit') { const set = new Set(p.metDays); let d = set.has(upto) ? upto : addDays(upto, -1); while (set.has(d)) { streak++; d = addDays(d, -1); } }
  const day = Math.max(1, Math.min(totalDays(c), diffDays(c.start_date, upto) + 1));
  return {
    title: c.title, tone: toneOf(c), icon: lookOf(c).icon, day, days: totalDays(c),
    value: +p.value.toFixed(1), target: c.target, unit: unitOf(c), pct: p.pct,
    today: Math.round(todayPct(c, logs, acts, upto)), streak: streak >= 2 ? streak : undefined, done: p.done, scene: c.category === 'habit' ? sceneOf(c) : undefined, log: dayLog(c, a, l, upto),
  };
}

/** Challenges a member can make a card for: joined, started, and with something done already. */
export function cardable(cs: Challenge[], acts: Activity[], logs: HabitLog[]) {
  return cs.filter((c) => c.joined && (status(c) === 'active' || status(c) === 'finished') && progress(c, acts, logs).value > 0);
}

// A line that suits the challenge, the same all day; "New line" moves to the next one.
const lineFor = (c: Challenge | undefined, on: string) => ((c?.title.length ?? 3) + parse(on).getDate()) % QUOTES.length;

/**
 * Make a card: preview, your photo, one line, then post it or save the picture.
 * `items` are the challenges to choose from (only ones with progress); `start` picks one; `on` is the day.
 */
export function CardMaker(props: { open: boolean; onClose: () => void; items: Challenge[]; start?: string; on?: string; onPosted?: () => void }) {
  // A full-screen page, built fresh every time it opens; closing it refreshes the page underneath.
  const { reload } = useStore();
  if (!props.open) return null;
  return <CardMakerPage {...props} onClose={() => { props.onClose(); reload().catch(() => {}); }} />;
}

function CardMakerPage({ onClose, items, start, on = today(), onPosted }: {
  open: boolean; onClose: () => void; items: Challenge[]; start?: string; on?: string; onPosted?: () => void;
}) {
  const toast = useToast();
  const { user, profile } = useSession();
  const { allActivities, logs } = useStore();
  const name = (profile?.full_name || user?.name || 'Me').split(' ')[0];
  const city = profile?.city ?? null;
  const [cid, setCid] = useState<string | undefined>(start);
  const [quote, setQuote] = useState(0);
  const [theme, setTheme] = useState(() => pref('ndf-card-theme', (v) => PALETTES.some((t) => t.id === v)));
  const [busy, setBusy] = useState(false);
  const [posted, setPosted] = useState(false);
  const [layout, setLayout] = useState<CardLayout>(() => pref(LAY_KEY, (v) => DESIGNS.some((d) => d.id === v)) as CardLayout);
  const [dir, setDir] = useState<1 | -1>(1);            // which way the last change went (for the slide)
  const flick = useRef<{ x: number; y: number; t: number } | null>(null);
  const minis = useRef<HTMLDivElement>(null);

  const all = cid === 'all' && items.length > 1 && on === today();
  const c = items.find((x) => x.id === cid) ?? items[0];
  useEffect(() => { setCid(start); setQuote(lineFor(items.find((x) => x.id === start) ?? items[0], on)); }, [start]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { feedApi.list().then((r) => setPosted(r.posts.some((p) => p.mine && p.day === today() && p.kind !== 'announcement'))).catch(() => {}); }, []);

  const card = useMemo<CardData | null>(() => {
    if (!c) return null;
    const extra = { layout: (layout as string) === 'auto' ? 'scene' as const : layout, theme };
    if (all) {
      const parts = items.map((x) => cardFor(x, allActivities, logs, on));
      return {
        title: 'My challenges', tone: 'violet', icon: 'trophy', day: Math.max(...parts.map((q) => q.day)), days: Math.max(...parts.map((q) => q.days)),
        value: parts.length, target: parts.length, unit: parts.length === 1 ? 'challenge' : 'challenges', pct: parts.reduce((s, q) => s + q.pct, 0) / parts.length, done: false,
        multi: parts.map((q) => ({ title: q.title, tone: q.tone, icon: q.icon, pct: q.pct, value: q.value, target: q.target, unit: q.unit })), ...extra,
      };
    }
    return { ...cardFor(c, allActivities, logs, on), ...extra };
  }, [c, all, items, allActivities, logs, on, layout, theme]);
  if (!c || !card) return null;
  const choices = DESIGNS.filter((d) => !card.multi || d.multi), now = Math.max(0, choices.findIndex((d) => d.id === designOf(card)));
  const pick = (n: number, d: 1 | -1) => {
    const i = (n + choices.length) % choices.length; setDir(d); setLayout(choices[i].id); keep(LAY_KEY, choices[i].id);
    const row = minis.current, el = row?.children[i] as HTMLElement | undefined; if (row && el) row.scrollTo({ left: el.offsetLeft - row.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  };
  const go = (d: 1 | -1) => pick(now + d, d);

  return (
    <FullPage title="Your card" eyebrow={on === today() ? 'Today' : parse(on).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })} onClose={onClose}>
      <div className="stack">

        {items.length > 1 ? (
          <div className="v-opts">
            {on === today() ? <button className="v-opt" aria-pressed={all} onClick={() => setCid('all')}>All together</button> : null}
            {items.map((x) => <button key={x.id} className="v-opt" aria-pressed={!all && x.id === c.id} onClick={() => setCid(x.id)}>{x.title}</button>)}
          </div>
        ) : null}

        {/* Designs: the arrows on either side, or a quick sideways flick on the card. (A slow drag still tilts it.) */}
        <div className="v-lay"
          onPointerDown={(e) => { flick.current = { x: e.clientX, y: e.clientY, t: performance.now() }; }}
          onPointerUp={(e) => {
            const f = flick.current; flick.current = null; if (!f) return;
            const dx = e.clientX - f.x, dy = e.clientY - f.y;
            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && performance.now() - f.t < 350) go(dx < 0 ? 1 : -1);
          }}>
          <div key={designOf(card)} className={`v-lay-card ${dir > 0 ? 'from-r' : 'from-l'}`}><Card3D c={card} name={name} city={city} quote={quote} hint /></div>
          <button className="v-lay-btn prev" aria-label="Previous design" onPointerDown={(e) => e.stopPropagation()} onClick={() => go(-1)}><Icon name="back" /></button>
          <button className="v-lay-btn next" aria-label="Next design" onPointerDown={(e) => e.stopPropagation()} onClick={() => go(1)}><Icon name="chev" /></button>
        </div>
        <div className="v-minis" ref={minis} role="group" aria-label="Card design">
          {choices.map((d, i) => (
            <button key={d.id} className="v-mini" aria-pressed={i === now} onClick={() => pick(i, i > now ? 1 : -1)}>
              <span className="fr" aria-hidden="true"><Card3D c={{ ...card, layout: d.id }} name={name} city={city} quote={quote} live={false} /></span>{d.name}
            </button>
          ))}
        </div>

        <div className="v-swatches" role="group" aria-label="Card colours">
          {[{ id: 'auto', name: 'This challenge’s colours' }, ...PALETTES].map((t) => {
            const P = paletteOf({ tone: card.tone, theme: t.id });
            return <button key={t.id} className="v-swatch" aria-pressed={theme === t.id} aria-label={t.name} title={t.name} onClick={() => { setTheme(t.id); keep('ndf-card-theme', t.id); }}>{[P.bg, P.hot, P.cool, P.bg2].map((x, i) => <i key={i} style={{ background: x }} />)}</button>;
          }).filter((_, i) => i === 0 || PALETTES[i - 1].id !== paletteOf({ tone: card.tone }).id)}
        </div>
        <button className="v-line" onClick={() => setQuote((q) => (q + 1) % QUOTES.length)}><b>{QUOTES[quote]}</b><span>Change line</span></button>

        <Button loading={busy} disabled={posted} onClick={async () => {
          setBusy(true);
          try { await feedApi.post({ challenge_id: all ? null : c.id, kind: card.done ? 'finished' : 'progress', quote, card }); setPosted(true); toast('Posted! Your card is in the Feed.'); onPosted?.(); onClose(); }
          catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
        }}><Icon name={posted ? 'check' : 'share'} />{posted ? 'Posted today. You can post again tomorrow' : 'Post to Feed'}</Button>
        <div className="add-row">
          <Button variant="secondary" onClick={() => downloadCardImage(card, name, city, quote).catch(() => toast('Couldn’t make the image. Please try again.'))}><Icon name="download" />Download</Button>
          {canShareFiles() ? <Button variant="secondary" onClick={() => shareCardImage(card, name, city, quote).catch(() => toast('Couldn’t share the image. Please try again.'))}><Icon name="share" />Share</Button> : null}
        </div>
        <p className="small muted" style={{ margin: 0, textAlign: 'center' }}>One post a day. Download or share as many as you like.</p>
      </div>
    </FullPage>
  );
}
