import { useMemo, useRef, useState } from 'react';
import { Sheet } from '../components/Sheet';
import { Button, ErrorText } from '../components/Form';
import { Icon } from '../components/Icon';
import { AddLinkSheet } from '../components/AddLinkSheet';
import { useToast } from '../components/Toast';
import { useStore } from '../lib/store';
import { data } from '../lib/data';
import { friendlyError } from '../lib/errors';
import { addDays, diffDays, fmtHms, parse, today } from '../lib/dates';
import { readScreenshot } from '../lib/readshot';
import { totalDays } from '../lib/progress';
import { amountOf, STEPS_PER_KM } from '../lib/units';
import type { Activity, Challenge } from '../lib/types';
import { addSampleActivity, removeSampleActivity } from './samples';
import { useLeaveGuard } from './guard';
import { CardMaker } from './CardMaker';

/** How far back an activity can be added by hand (the server allows the same). */
export const BACK_DAYS = 31;

export type ActDraft = { key: string; date: string; km: number | null; steps: number | null; moving_s: number | null; source: 'manual' | 'screenshot' };
export type ActEdits = { adds: ActDraft[]; removes: string[] };
export const noEdits: ActEdits = { adds: [], removes: [] };

const kmOf = (c: Challenge, d: ActDraft) => d.km ?? (d.steps ? d.steps / STEPS_PER_KM[c.sport ?? 'walk'] : 0);

/** Save every queued activity change for one challenge. */
export async function saveActEdits(c: Challenge, e: ActEdits) {
  const sample = c.id.startsWith('sample-');
  for (const id of e.removes) { if (sample && id.startsWith('sample-')) removeSampleActivity(id); else await data.removeActivity(id); }
  for (const d of e.adds) {
    if (sample) {
      addSampleActivity({ id: `sample-me-${d.key}`, sport: c.sport!, name: 'Added by hand', date: d.date, time: '12:00', km: +kmOf(c, d).toFixed(2), moving_s: d.moving_s ?? 0, elapsed_s: d.moving_s ?? 0, elev_m: null, source: d.source, steps: d.steps });
    } else {
      await data.addManualActivity({ sport: c.sport!, date: d.date, time: null, km: d.km, steps: c.sport === 'ride' ? null : d.steps, moving_s: d.moving_s, source: d.source });
    }
  }
}

/**
 * "Your days" for a walk / run / ride challenge: the challenge's own calendar with the distance on each day.
 * Tap a day to add (screenshot or by hand) or remove activities; changes are saved together.
 */
export function ActivityDays({ c }: { c: Challenge }) {
  const { allActivities, reload } = useStore();
  const toast = useToast();
  const N = totalDays(c);
  const all = useMemo(() => Array.from({ length: N }, (_, i) => addDays(c.start_date, i)), [c.start_date, N]);
  const last = today() < c.end_date ? today() : c.end_date;
  const [edits, setEdits] = useState<ActEdits>(noEdits);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cardDay, setCardDay] = useState<string | null>(null);
  const n = edits.adds.length + edits.removes.length;
  const guard = useLeaveGuard(n > 0, () => setEdits(noEdits));

  const acts = allActivities.filter((a) => a.sport === c.sport && a.date >= c.start_date && a.date <= c.end_date && !a.removed_at);
  const kmOn = (d: string) => acts.filter((a) => a.date === d && !edits.removes.includes(a.id)).reduce((s, a) => s + amountOf(c, a), 0)
    + edits.adds.filter((x) => x.date === d).reduce((s, x) => s + kmOf(c, x), 0);
  const changedOn = (d: string) => edits.adds.some((x) => x.date === d) || acts.some((a) => a.date === d && edits.removes.includes(a.id));
  const wd = (i: number) => parse(all[i]).toLocaleDateString('en-GB', { weekday: 'narrow' });

  async function save() {
    setBusy(true);
    try { await saveActEdits(c, edits); setEdits(noEdits); await reload(); toast(n === 1 ? 'Saved' : `${n} changes saved`); }
    catch (e) { toast(friendlyError(e)); await reload(); }
    finally { setBusy(false); }
  }

  return (
    <section className="v-panel v-rise">
      <h3>Your days</h3>
      <p className="sub">Tap a day to add a {c.sport === 'run' ? 'run' : c.sport === 'ride' ? 'ride' : 'walk'} from a screenshot or by hand, or to remove one.</p>
      <div className="v-cal">
        {Array.from({ length: Math.min(7, N) }, (_, i) => <span key={`h${i}`} className="wd">{wd(i)}</span>)}
        {all.map((d, i) => {
          const fut = d > last;
          const km = kmOn(d);
          return (
            <button key={d} disabled={fut} className={`${km > 0 ? 'yes' : fut ? 'fut' : 'gap'}${d === today() ? ' now' : ''}${changedOn(d) ? ' changed' : ''}`}
              style={{ animationDelay: `${i * 15}ms` }} onClick={() => setOpen(d)}
              aria-label={`Day ${i + 1}, ${parse(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}: ${km > 0 ? `${km.toFixed(1)} km` : fut ? 'coming up' : 'nothing yet'}`}>
              <b>{parse(d).getDate()}</b>
              <small>{km > 0 ? (km >= 10 ? km.toFixed(0) : km.toFixed(1)) : i === 0 || parse(d).getDate() === 1 ? parse(d).toLocaleDateString('en-GB', { month: 'short' }) : ''}</small>
            </button>
          );
        })}
      </div>
      <div className="v-chain-key"><span><i className="ok" />km that day</span><span><i className="gap" />Nothing yet</span></div>
      {n ? (
        <div className="v-save" role="status">
          <span>{n} {n === 1 ? 'change' : 'changes'}</span>
          <button className="undo" onClick={() => setEdits(noEdits)} disabled={busy}>Undo</button>
          <button className="go" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save all'}</button>
        </div>
      ) : null}
      <DaySheet c={c} date={open} onClose={() => setOpen(null)} acts={acts} edits={edits} setEdits={setEdits} onCard={(d) => setCardDay(d)} />
      <CardMaker open={!!cardDay} onClose={() => setCardDay(null)} items={[c]} start={c.id} on={cardDay ?? today()} />
      {guard}
    </section>
  );
}

/** One day of an activity challenge: what's there, and adding or removing. Nothing is saved until "Save all". */
export function DaySheet({ c, date, onClose, acts, edits, setEdits, onCard }: {
  c: Challenge; date: string | null; onClose: () => void; acts: Activity[]; edits: ActEdits; setEdits: (f: (e: ActEdits) => ActEdits) => void; onCard?: (d: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [km, setKm] = useState('');
  const [steps, setSteps] = useState('');
  const [hh, setHh] = useState('');
  const [mm, setMm] = useState('');
  const [src, setSrc] = useState<'manual' | 'screenshot'>('manual');
  const [reading, setReading] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState(false);
  const reset = () => { setKm(''); setSteps(''); setHh(''); setMm(''); setSrc('manual'); setErr(null); setReading(null); };
  if (!date) return null;
  const tooOld = date < addDays(today(), -BACK_DAYS);
  const ride = c.sport === 'ride';
  const there = acts.filter((a) => a.date === date);
  const queued = edits.adds.filter((x) => x.date === date);
  const verb = c.sport === 'run' ? 'run' : ride ? 'ride' : 'walk';

  const onFile = async (f?: File) => {
    if (!f) return;
    setErr(null); setReading(0); setSrc('screenshot');
    try {
      const g = await readScreenshot(f, (p) => setReading(p));
      if (g.km !== null) setKm(String(g.km));
      if (g.steps !== null && !ride) setSteps(String(g.steps));
      if (g.minutes !== null) { setHh(String(Math.floor(g.minutes / 60) || '')); setMm(String(g.minutes % 60)); }
      if (g.km === null && g.steps === null) setErr(g.hint ?? 'We couldn’t find the numbers. Please type them below.');
    } catch (e) { setErr(/load|internet/i.test(String((e as Error)?.message)) ? 'Couldn’t load the screenshot reader. Check your internet and try again.' : 'We couldn’t read this picture. Please type the numbers below.'); }
    setReading(null);
  };
  const add = () => {
    const k = km.trim() ? parseFloat(km.replace(',', '.')) : null;
    const st = steps.trim() ? parseInt(steps.replace(/\D/g, ''), 10) : null;
    const mins = (parseInt(hh || '0', 10) || 0) * 60 + (parseInt(mm || '0', 10) || 0);
    if (!k && !st) { setErr(ride ? 'Add the distance.' : 'Add the distance or the steps.'); return; }
    if (k !== null && !(k > 0 && k < 300)) { setErr('Check the distance.'); return; }
    if (st !== null && (st < 1 || st > 100000)) { setErr('Steps should be between 1 and 100,000.'); return; }
    setEdits((e) => ({ ...e, adds: [...e.adds, { key: `${Date.now()}`, date, km: k, steps: st, moving_s: mins ? mins * 60 : null, source: src }] }));
    reset();
  };

  return (
    <Sheet open={!!date} onClose={() => { reset(); onClose(); }} label="This day">
      <div className="stack">
        <div>
          <p className="eyebrow">Day {diffDays(c.start_date, date) + 1} of {totalDays(c)}</p>
          <h2 className="h1" style={{ fontSize: 24 }}>{date === today() ? 'Today' : parse(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        </div>

        {there.length || queued.length ? (
          <div className="list">
            {there.map((a) => {
              const gone = edits.removes.includes(a.id);
              return (
                <div key={a.id} className="list-row" style={{ opacity: gone ? .45 : 1 }}>
                  <span className="sp"><Icon name={c.sport ?? 'walk'} /></span>
                  <span className="grow"><span className="strong" style={{ display: 'block', textDecoration: gone ? 'line-through' : undefined }}>{a.km.toFixed(2)} km</span><span className="small muted">{a.source === 'link' || a.source === 'sync' ? 'From Strava' : a.source === 'screenshot' ? 'From a screenshot' : 'Added by hand'}{a.moving_s ? ` · ${fmtHms(a.moving_s)}` : ''}</span></span>
                  <button className="link-btn" onClick={() => setEdits((e) => ({ ...e, removes: gone ? e.removes.filter((x) => x !== a.id) : [...e.removes, a.id] }))}>{gone ? 'Keep' : 'Remove'}</button>
                </div>
              );
            })}
            {queued.map((x) => (
              <div key={x.key} className="list-row">
                <span className="sp" style={{ ['--c' as string]: 'var(--ok)' }}><Icon name="plus" /></span>
                <span className="grow"><span className="strong" style={{ display: 'block' }}>{x.km ? `${x.km} km` : `${x.steps?.toLocaleString('en-IN')} steps`}</span><span className="small muted">Not saved yet{x.moving_s ? ` · ${fmtHms(x.moving_s)}` : ''}</span></span>
                <button className="link-btn" onClick={() => setEdits((e) => ({ ...e, adds: e.adds.filter((y) => y.key !== x.key) }))}>Undo</button>
              </div>
            ))}
          </div>
        ) : <p className="small muted" style={{ margin: 0 }}>No {verb} on this day yet.</p>}

        {onCard && there.some((a) => !edits.removes.includes(a.id)) ? (
          <button className="v-card-cta sm" style={{ marginTop: 0 }} onClick={() => { const d = date; reset(); onClose(); onCard(d); }}>
            <span className="v-bub"><Icon name="sparkle" /></span>
            <span className="grow" style={{ minWidth: 0 }}><b>Make a card for {date === today() ? 'today' : 'this day'}</b></span>
            <Icon name="chev" />
          </button>
        ) : null}

        {tooOld ? <p className="notice">Days more than {BACK_DAYS} days ago can’t be changed.</p> : (
          <div className="card stack tight" style={{ background: 'var(--surface-2)', boxShadow: 'none' }}>
            <span className="strong">Add a {verb} for this day</span>
            <div className="add-row">
              <Button variant="secondary" onClick={() => fileRef.current?.click()} loading={reading !== null}><Icon name="camera" />{reading !== null ? `Reading ${Math.round(reading * 100)}%` : 'Screenshot'}</Button>
              <Button variant="strava" onClick={() => setLink(true)}><Icon name="link" />Strava link</Button>
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
            <div className="row" style={{ gap: 8 }}>
              <label className="grow stack tight"><span className="small muted strong">Distance (km)</span><input className="input" inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} placeholder="5.2" /></label>
              {ride ? null : <label className="grow stack tight"><span className="small muted strong">or steps</span><input className="input" inputMode="numeric" value={steps} onChange={(e) => setSteps(e.target.value)} placeholder="7500" /></label>}
            </div>
            <div className="row" style={{ gap: 8 }}>
              <label className="grow stack tight"><span className="small muted strong">Time · hours</span><input className="input" inputMode="numeric" value={hh} onChange={(e) => setHh(e.target.value)} placeholder="0" /></label>
              <label className="grow stack tight"><span className="small muted strong">minutes</span><input className="input" inputMode="numeric" value={mm} onChange={(e) => setMm(e.target.value)} placeholder="45" /></label>
            </div>
            <ErrorText>{err}</ErrorText>
            <Button onClick={add}><Icon name="plus" />Add to this day</Button>
          </div>
        )}
        <Button variant="ghost" onClick={() => { reset(); onClose(); }}>Done</Button>
        <p className="small muted" style={{ margin: 0, textAlign: 'center' }}>Changes are saved when you tap “Save all”.</p>
      </div>
      <AddLinkSheet open={link} forChallenge={c} onClose={() => setLink(false)} />
    </Sheet>
  );
}
