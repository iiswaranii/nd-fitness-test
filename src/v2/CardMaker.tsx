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
import { feedApi, forgetCardPhoto, myCardPhoto, QUOTES, uploadCardPhoto, type CardData, type CardLayout } from './feedData';
import { Card3D, canShareFiles, downloadCardImage, LAYOUTS, overlaySvg, shareCardImage } from './ShareCard';
import { cropPhoto, FIT0, loadPhoto, PhotoCrop, type Fit } from './PhotoCrop';

const LAY_KEY = 'ndf-card-layout';
const savedLayout = (): number => { try { const i = LAYOUTS.findIndex((l) => l.id === localStorage.getItem(LAY_KEY)); return i < 0 ? 0 : i; } catch { return 0; } };

// The last photo picked (uncropped), so it can be adjusted again without picking it again.
let original: string | null = null;
let lastFit: Fit = FIT0; // and how it was placed, so "Adjust photo" opens where you left it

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
    today: Math.round(todayPct(c, logs, acts, upto)), streak: streak >= 2 ? streak : undefined, done: p.done,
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
  const [photo, setPhoto] = useState<string | null>(() => myCardPhoto());
  const [upl, setUpl] = useState(false);
  const [busy, setBusy] = useState(false);
  const [posted, setPosted] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [crop, setCrop] = useState<string | null>(null);
  const [li, setLi] = useState(savedLayout);           // which layout
  const [dir, setDir] = useState<1 | -1>(1);            // which way the last change went (for the slide)
  const flick = useRef<{ x: number; y: number; t: number } | null>(null);
  const layout: CardLayout = LAYOUTS[li].id;
  const go = (d: 1 | -1) => {
    setDir(d);
    setLi((i) => { const n = (i + d + LAYOUTS.length) % LAYOUTS.length; try { localStorage.setItem(LAY_KEY, LAYOUTS[n].id); } catch { /* ignore */ } return n; });
  };

  const all = cid === 'all' && items.length > 1 && on === today();
  const c = items.find((x) => x.id === cid) ?? items[0];
  useEffect(() => { setCid(start); setQuote(lineFor(items.find((x) => x.id === start) ?? items[0], on)); }, [start]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { feedApi.list().then((r) => setPosted(r.posts.some((p) => p.mine && p.day === today() && p.kind !== 'announcement'))).catch(() => {}); }, []);

  const card = useMemo<CardData | null>(() => {
    if (!c) return null;
    const extra = { layout, ...(photo ? { photo } : {}) };
    if (all) {
      const parts = items.map((x) => cardFor(x, allActivities, logs, on));
      return {
        title: 'My challenges', tone: 'violet', icon: 'trophy', day: Math.max(...parts.map((q) => q.day)), days: Math.max(...parts.map((q) => q.days)),
        value: parts.length, target: parts.length, unit: parts.length === 1 ? 'challenge' : 'challenges', pct: parts.reduce((s, q) => s + q.pct, 0) / parts.length, done: false,
        multi: parts.map((q) => ({ title: q.title, tone: q.tone, icon: q.icon, pct: q.pct, value: q.value, target: q.target, unit: q.unit })), ...extra,
      };
    }
    return { ...cardFor(c, allActivities, logs, on), ...extra };
  }, [c, all, items, allActivities, logs, photo, on, layout]);
  if (!c || !card) return null;

  /** Show the photo on the card at once, then swap in the uploaded copy. */
  async function applyPhoto(f: File) {
    const local = URL.createObjectURL(f);
    setPhoto(local);
    const url = await uploadCardPhoto(f);
    setPhoto(url); setTimeout(() => URL.revokeObjectURL(local), 3000);
  }

  return (
    <FullPage title="Your card" eyebrow={on === today() ? 'Today' : parse(on).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })} onClose={onClose}>
      <div className="stack">

        {items.length > 1 ? (
          <div className="v-opts">
            {on === today() ? <button className="v-opt" aria-pressed={all} onClick={() => setCid('all')}>✨ All</button> : null}
            {items.map((x) => <button key={x.id} className="v-opt" aria-pressed={!all && x.id === c.id} onClick={() => setCid(x.id)}>{x.title}</button>)}
          </div>
        ) : null}

        {/* Layouts: the arrows on either side, or a quick sideways flick on the card. (A slow drag still tilts it.) */}
        <div className="v-lay"
          onPointerDown={(e) => { flick.current = { x: e.clientX, y: e.clientY, t: performance.now() }; }}
          onPointerUp={(e) => {
            const f = flick.current; flick.current = null; if (!f) return;
            const dx = e.clientX - f.x, dy = e.clientY - f.y;
            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && performance.now() - f.t < 350) go(dx < 0 ? 1 : -1);
          }}>
          <div key={layout} className={`v-lay-card ${dir > 0 ? 'from-r' : 'from-l'}`}><Card3D c={card} name={name} city={city} quote={quote} hint /></div>
          <button className="v-lay-btn prev" aria-label="Previous layout" onPointerDown={(e) => e.stopPropagation()} onClick={() => go(-1)}><Icon name="back" /></button>
          <button className="v-lay-btn next" aria-label="Next layout" onPointerDown={(e) => e.stopPropagation()} onClick={() => go(1)}><Icon name="chev" /></button>
        </div>
        <div className="v-lay-dots" role="tablist" aria-label="Card layout">
          {LAYOUTS.map((l, i) => <button key={l.id} role="tab" aria-selected={i === li} aria-label={l.name} onClick={() => { setDir(i > li ? 1 : -1); setLi(i); try { localStorage.setItem(LAY_KEY, l.id); } catch { /* ignore */ } }} />)}
          <span>{LAYOUTS[li].name}</span>
        </div>

        <div className="v-cm-tools">
          <button className="v-cm-tool" onClick={() => fileRef.current?.click()} disabled={upl}>
            <span className="v-bub"><Icon name="camera" /></span>
            <span><b>{upl ? 'Adding…' : photo ? 'New photo' : 'Add your photo'}</b><small>{photo ? 'Pick another one' : 'Make it yours'}</small></span>
          </button>
          <button className="v-cm-tool" onClick={() => setQuote((q) => (q + 1) % QUOTES.length)}>
            <span className="v-bub"><Icon name="sync" /></span>
            <span><b>New line</b><small>“{QUOTES[quote]}”</small></span>
          </button>
        </div>
        {photo ? (
          <div className="row" style={{ justifyContent: 'center', gap: 18 }}>
            <button className="link-btn" onClick={() => setCrop(original ?? photo)}>✂️ Adjust photo</button>
            <button className="link-btn" onClick={() => { setPhoto(null); forgetCardPhoto(); }}>Remove photo</button>
          </div>
        ) : null}
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = '';
          if (!f) return;
          if (original?.startsWith('blob:')) URL.revokeObjectURL(original);
          original = URL.createObjectURL(f); lastFit = FIT0;
          // Straight onto the card (filling it); "Adjust photo" then fine-tunes it with the card on top.
          setUpl(true);
          try { await applyPhoto(await cropPhoto(await loadPhoto(original), FIT0)); toast('Photo added. Tap “Adjust photo” to move or zoom it.'); }
          catch (er) { toast(friendlyError(er)); } finally { setUpl(false); }
        }} />
        <PhotoCrop src={crop} open={!!crop} initial={original ? lastFit : FIT0} overlay={overlaySvg(card, name, city, quote)}
          onCancel={() => setCrop(null)} onDone={async (f, fit) => {
            setCrop(null); setUpl(true);
            if (original) lastFit = fit;
            try { await applyPhoto(f); } catch (er) { toast(friendlyError(er)); } finally { setUpl(false); }
          }} />

        <Button loading={busy} disabled={posted} onClick={async () => {
          setBusy(true);
          try { await feedApi.post({ challenge_id: all ? null : c.id, kind: card.done ? 'finished' : 'progress', quote, card }); setPosted(true); toast('Posted! Your card is in the Feed.'); onPosted?.(); onClose(); }
          catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
        }}><Icon name={posted ? 'check' : 'sparkle'} />{posted ? 'Posted today · next post tomorrow' : 'Post to Feed'}</Button>
        <div className="add-row">
          <Button variant="secondary" onClick={() => downloadCardImage(card, name, city, quote).catch(() => toast('Couldn’t make the image. Please try again.'))}><Icon name="download" />Download</Button>
          {canShareFiles() ? <Button variant="secondary" onClick={() => shareCardImage(card, name, city, quote).catch(() => toast('Couldn’t share the image. Please try again.'))}><Icon name="share" />Share</Button> : null}
        </div>
        <p className="small muted" style={{ margin: 0, textAlign: 'center' }}>One post a day · download or share as many as you like</p>
      </div>
    </FullPage>
  );
}
