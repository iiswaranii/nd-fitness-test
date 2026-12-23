import { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { useStore } from '../lib/store';
import { friendlyError } from '../lib/errors';
import { dayMet, fmtAmount, fmtClock, habitByKey } from '../lib/habits';
import { addDays, diffDays, fmtDur, parse, today } from '../lib/dates';
import { status, totalDays, unitOf, type Progress } from '../lib/progress';
import { fmtNum } from '../lib/units';
import type { Challenge } from '../lib/types';
import { quoteFor } from './quotes';
import { quickable, tapValue, targetOf } from './quick';
import { useDaily } from './Journey';
import { Num, useInView } from './viz';
import { todayPct } from './Rings';
import { useLeaveGuard } from './guard';
import { CardMaker } from './CardMaker';

const WEEKDAY = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

function streaks(met: (boolean | null)[]) {
  let best = 0, run = 0;
  met.forEach((m) => { run = m ? run + 1 : 0; best = Math.max(best, run); });
  // Current streak counts back from yesterday if today isn't logged yet.
  let cur = 0, i = met.length - 1;
  if (i >= 0 && met[i] === null) i--;
  for (; i >= 0 && met[i]; i--) cur++;
  return { best, cur };
}

const shortDay = (d: string) => parse(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Every day of the challenge as one bar. Slide a finger along it to read a day. */
function DayBars({ c }: { c: Challenge }) {
  const { logs, allActivities } = useStore();
  const { days, per, met } = useDaily(c);
  const [ref, seen] = useInView<HTMLDivElement>();
  const [sel, setSel] = useState<number | null>(null);
  const N = totalDays(c), act = c.category === 'activity', h = habitByKey(c.habit_key);
  const g = Math.ceil(N / 92);   // very long challenges: a few days per bar
  const bars = useMemo(() => {
    const day = days.map((d, i) => (act ? per[i] : met[i] === null ? 0 : Math.max(todayPct(c, logs, allActivities, d) / 100, met[i] ? 1 : .08)));
    const top = act ? Math.max(...per, .001) : 1;
    return Array.from({ length: Math.ceil(N / g) }, (_, k) => {
      const part = day.slice(k * g, k * g + g); if (!part.length) return { k: 'next', v: 0 };
      const v = part.reduce((q, x) => q + x, 0) / part.length / top, m = met.slice(k * g, k * g + g);
      return { k: v > 0 ? (m.some(Boolean) ? 'yes' : 'no') : 'none', v };
    });
  }, [c, days, per, met, logs, allActivities, N, g, act]);
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); setSel(Math.max(0, Math.min(Math.ceil(days.length / g) - 1, Math.floor(((e.clientX - r.left) / r.width) * bars.length)))); };
  const say = () => {
    if (sel === null) return null; const i = Math.min(days.length - 1, sel * g), d = days[i], when = d === today() ? 'Today' : parse(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    const l = logs.find((x) => x.challenge_id === c.id && x.date === d);
    return `${when}: ${act ? (per[i] ? `${fmtNum(+per[i].toFixed(1))} ${unitOf(c)}` : 'rest day') : met[i] === null ? 'not logged' : h?.kind === 'amount' && l ? fmtAmount(l.value, h.unit) : h?.kind === 'time' && l ? fmtClock(l.value) : met[i] ? 'done' : 'missed'}`;
  };
  return (
    <div ref={ref} className={`v-days${seen ? ' in' : ''}`}>
      <div className="bars" style={{ gap: N > 45 ? 1.5 : 3 }} role="img" aria-label={`${met.filter(Boolean).length} of ${days.length} days so far`}
        onPointerDown={at} onPointerMove={(e) => { if (sel !== null || e.pointerType === 'mouse') at(e); }} onPointerUp={() => setSel(null)} onPointerCancel={() => setSel(null)} onPointerLeave={() => setSel(null)}>
        {bars.map((b, i) => <i key={i} className={`${b.k}${sel === i ? ' on' : ''}`} style={{ ['--h' as string]: Math.max(b.v, .0), transitionDelay: seen ? `${i * (420 / bars.length)}ms` : undefined }} />)}
      </div>
      <div className="ends">{sel === null ? <><span>{shortDay(c.start_date)}</span><span>{shortDay(c.end_date)}</span></> : <b>{say()}</b>}</div>
    </div>
  );
}

/**
 * The first thing a member sees in a challenge: how far they have come, every day of it, and what to do next.
 * Written from their own days, so it's different for everyone and changes every day.
 */
export function Summary({ c, p }: { c: Challenge; p: Progress }) {
  const { days, met } = useDaily(c);
  const N = totalDays(c);
  const left = Math.max(0, diffDays(today(), c.end_date) + 1); // days left including today
  const st = status(c);
  let head: string, more = '';

  if (c.category === 'habit') {
    const need = Math.max(0, c.target - p.metDays.length);
    const room = left - (met[met.length - 1] === true ? 1 : 0); // days still to come where a good day can be added
    const notLogged = met.slice(0, -1).filter((m) => m === null).length;
    if (p.done) head = 'Goal reached! Every day from here is a bonus.';
    else if (need <= room && p.onTrack) head = `You’re on track. ${need} more good ${need === 1 ? 'day' : 'days'} to finish.`;
    else if (need <= room) head = `You can still make it: ${need} good days in the ${room} days left.`;
    else head = 'The full goal is out of reach now, but every good day still counts.';
    // Hardest weekday, when there's enough to go on.
    const miss: number[] = [0, 0, 0, 0, 0, 0, 0];
    days.forEach((d, i) => { if (met[i] === false || (met[i] === null && i < days.length - 1)) miss[parse(d).getDay()]++; });
    const worst = miss.indexOf(Math.max(...miss));
    if (notLogged) more = `${notLogged} ${notLogged === 1 ? 'day isn’t' : 'days aren’t'} logged yet. You can fill ${notLogged === 1 ? 'it' : 'them'} in below.`;
    else if (days.length >= 10 && miss[worst] >= 2) more = `${WEEKDAY[worst]} are your toughest days. Plan ahead for the next one.`;
  } else {
    const need = Math.max(0, c.target - p.value), u = unitOf(c), avg = days.length ? p.value / days.length : 0, perDay = left ? need / left : 0;
    if (p.done) head = 'Goal reached! Every extra kilometre is a bonus.';
    else if (avg >= perDay) head = `You’re on track. ${fmtNum(+perDay.toFixed(1))} ${u} a day gets you to the finish.`;
    else head = `Pick up the pace: ${fmtNum(+perDay.toFixed(1))} ${u} a day from now on.`;
    if (days.length && !p.done) more = `You average ${fmtNum(+avg.toFixed(1))} ${u} a day so far.`;
  }
  if (st !== 'active') { head = p.done ? 'You finished this one. Well done!' : 'This challenge is over. Thank you for taking part!'; more = ''; }

  return (
    <section className="v-sum v-rise">
      <div className="top">
        <b className="big"><Num value={p.value} decimals={p.value % 1 && p.value < 1000 ? 1 : 0} /></b>
        <span className="of">{unitOf(c)}<br />of {fmtNum(c.target)}</span>
        <span className="meta">{p.done ? 'Goal reached' : `${Math.floor(p.pct)}% done`}<br />Day {Math.min(N, Math.max(1, days.length))} of {N}</span>
      </div>
      <DayBars c={c} />
      <p className="head">{head}</p>
      {more ? <p className="more">{more}</p> : null}
      <p className="why">{quoteFor(c)}</p>
    </section>
  );
}

/** Your chain: the last two weeks as linked beads, and the figures behind them. */
export function StatsRow({ c, p }: { c: Challenge; p: Progress }) {
  const { allActivities } = useStore();
  const { days, met, per } = useDaily(c);
  const [ref, seen] = useInView<HTMLElement>();
  const { best, cur } = streaks(met);
  const from = Math.max(0, met.length - 14), last = met.slice(from);
  let facts: [string, React.ReactNode][];
  if (c.category === 'habit') {
    facts = [['Success rate', <><Num value={met.length ? Math.round((p.metDays.length / met.length) * 100) : 0} />%</>], ['Best streak', <><Num value={best} /> {best === 1 ? 'day' : 'days'}</>], ['Still to do', <><Num value={Math.max(0, c.target - p.metDays.length)} /> {c.target - p.metDays.length === 1 ? 'day' : 'days'}</>]];
  } else {
    const acts = allActivities.filter((a) => a.sport === c.sport && a.date >= c.start_date && a.date <= c.end_date && !a.removed_at);
    const longest = acts.reduce((m, a) => Math.max(m, a.km), 0), moving = acts.reduce((s, a) => s + a.moving_s, 0);
    facts = [['Days out', <Num value={per.filter((v) => v > 0).length} />], ['Longest', <><Num value={longest} decimals={longest % 1 ? 1 : 0} /> km</>], moving ? ['Time moving', <>{fmtDur(moving)}</>] : ['Best streak', <Num value={best} />]];
  }
  const line = cur >= 2 ? (cur >= best ? 'Your longest streak so far. Keep it going.' : `Your best is ${best}. Keep it going.`) : best >= 2 ? `Your best so far is ${best} days in a row.` : 'Two good days in a row and it begins.';
  return (
    <section ref={ref} className={`v-panel v-beads v-rise${seen ? ' in' : ''}`}>
      <h3 className="v-h">{cur >= 2 ? <><Num value={cur} /> days in a row</> : cur === 1 ? 'One day done. Tomorrow makes it a streak' : 'Start a new streak today'}</h3>
      <p className="v-p">{line}</p>
      <ol aria-label="Last two weeks">
        {last.map((m, i) => (
          <li key={days[from + i]} className={`${m ? 'yes' : m === false ? 'no' : 'none'}${m && last[i + 1] ? ' link' : ''}`} style={{ ['--i' as string]: i }} aria-label={`${parse(days[from + i]).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}: ${m ? 'done' : 'not done'}`}>
            <i /><span>{parse(days[from + i]).toLocaleDateString('en-GB', { weekday: 'narrow' })}</span>
          </li>
        ))}
      </ol>
      <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </section>
  );
}

type Draft = Record<string, number | null>;

/**
 * Your days: a calendar of just this challenge (first day to last). Tap a day, mark it, change as many as
 * you like, then save them all at once.
 */
export function DayLog({ c }: { c: Challenge }) {
  const { logs, saveLogs } = useStore();
  const toast = useToast();
  const h = habitByKey(c.habit_key)!;
  const t = targetOf(c, h);
  const N = totalDays(c);
  const all = useMemo(() => Array.from({ length: N }, (_, i) => addDays(c.start_date, i)), [c.start_date, N]);
  const last = today() < c.end_date ? today() : c.end_date;
  const [sel, setSel] = useState(last);
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const [cardDay, setCardDay] = useState<string | null>(null);

  const saved = (d: string) => logs.find((l) => l.challenge_id === c.id && l.date === d)?.value ?? null;
  const val = (d: string) => (d in draft ? draft[d] : saved(d));
  const stOf = (v: number | null) => (v === null ? null : dayMet(h, t, v) ? 'yes' : 'no');
  const changed = Object.keys(draft).filter((d) => draft[d] !== saved(d));
  const guard = useLeaveGuard(changed.length > 0, () => setDraft({}));
  const set = (d: string, v: number | null) => setDraft((x) => ({ ...x, [d]: v }));
  const tap = (yes: boolean) => { const cur = stOf(val(sel)); set(sel, cur === (yes ? 'yes' : 'no') ? null : tapValue(c, yes)); };
  const amount = h.kind === 'amount';
  const v = val(sel), st = stOf(v);
  const wd = (i: number) => parse(all[i]).toLocaleDateString('en-GB', { weekday: 'narrow' });

  async function save() {
    setBusy(true);
    try {
      await saveLogs(changed.map((d) => ({ challenge_id: c.id, date: d, value: draft[d], entries: draft[d] === null ? [] : [draft[d] as number], ...(draft[d] === null ? {} : { met: dayMet(h, t, draft[d]) }) })));
      setDraft({});
      toast(changed.length === 1 ? 'Saved' : `${changed.length} days saved`);
    } catch (e) { toast(friendlyError(e)); }
    finally { setBusy(false); }
  }

  return (
    <section className="v-panel v-rise">
      <h3>Your days</h3>
      <p className="sub">Tap any day to mark it. Change as many as you like, then save.</p>
      <div className="v-cal">
        {Array.from({ length: Math.min(7, N) }, (_, i) => <span key={`h${i}`} className="wd">{wd(i)}</span>)}
        {all.map((d, i) => {
          const fut = d > last;
          const s = stOf(val(d));
          return (
            <button key={d} disabled={fut} className={`${s ?? (fut ? 'fut' : 'gap')}${d === sel ? ' sel' : ''}${d === today() ? ' now' : ''}${changed.includes(d) ? ' changed' : ''}`}
              style={{ animationDelay: `${i * 15}ms` }} onClick={() => setSel(d)}
              aria-label={`Day ${i + 1}, ${parse(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}: ${s === 'yes' ? 'done' : s === 'no' ? 'missed' : fut ? 'coming up' : 'not logged'}`}>
              <b>{parse(d).getDate()}</b>
              {i === 0 || parse(d).getDate() === 1 ? <small>{parse(d).toLocaleDateString('en-GB', { month: 'short' })}</small> : null}
            </button>
          );
        })}
      </div>
      <div className="v-cal-edit">
        <div className="when">
          <b>{sel === today() ? 'Today' : parse(sel).toLocaleDateString('en-GB', { weekday: 'long' })}</b>
          <span>{parse(sel).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · day {diffDays(c.start_date, sel) + 1}</span>
        </div>
        {amount ? (
          <input type="number" inputMode="decimal" min={0} step="any" placeholder={h.unit ?? ''} value={v ?? ''} aria-label={`${h.name} (${h.unit ?? ''})`}
            onChange={(e) => set(sel, e.target.value === '' ? null : Math.max(0, Number(e.target.value)))} />
        ) : h.kind === 'time' && v !== null ? <span className="tv">{fmtClock(v)}</span> : null}
        {quickable(c) ? (
          <div className={`v-yn${st ? ' dim' : ''}`}>
            <button className="no" aria-pressed={st === 'no'} onClick={() => tap(false)} aria-label="Not done"><Icon name="x" /></button>
            <button className="yes" aria-pressed={st === 'yes'} onClick={() => tap(true)} aria-label="Done"><Icon name="check" /></button>
          </div>
        ) : null}
      </div>
      {stOf(saved(sel)) === 'yes' && !(sel in draft && draft[sel] !== saved(sel)) ? (
        <button className="v-card-cta sm" onClick={() => setCardDay(sel)}>
          <span className="v-bub"><Icon name="sparkle" /></span>
          <span className="grow" style={{ minWidth: 0 }}><b>Make a card for {sel === today() ? 'today' : 'this day'}</b></span>
          <Icon name="chev" />
        </button>
      ) : null}
      {amount && v !== null ? <p className="small muted" style={{ margin: '8px 0 0' }}>{fmtAmount(v, h.unit)} · goal {fmtAmount(t, h.unit)}{h.dir === 'atMost' ? ' or less' : ''}</p> : null}
      <div className="v-chain-key"><span><i className="ok" />Done</span><span><i className="no" />Missed</span><span><i className="gap" />Not logged</span></div>
      {changed.length ? (
        <div className="v-save" role="status">
          <span>{changed.length} {changed.length === 1 ? 'change' : 'changes'}</span>
          <button className="undo" onClick={() => setDraft({})} disabled={busy}>Undo</button>
          <button className="go" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save all'}</button>
        </div>
      ) : null}
      {guard}
      <CardMaker open={!!cardDay} onClose={() => setCardDay(null)} items={[c]} start={c.id} on={cardDay ?? today()} />
    </section>
  );
}
