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
import { Donut, Num } from './viz';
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

/**
 * The first thing a member sees in a challenge: how it's going, what to work on, and a nudge.
 * Written from their own days, so it's different for everyone and changes every day.
 */
export function Summary({ c, p }: { c: Challenge; p: Progress }) {
  const { allActivities } = useStore();
  const { days, per, met } = useDaily(c);
  const N = totalDays(c);
  const left = Math.max(0, diffDays(today(), c.end_date) + 1); // days left including today
  const st = status(c);
  const lines: { icon: string; text: string }[] = [];
  let head: string;
  let mood: 'good' | 'push' | 'done' = 'good';

  if (c.category === 'habit') {
    const good = p.metDays.length;
    const need = Math.max(0, c.target - good);
    const todayDone = met[met.length - 1] === true;
    const room = left - (todayDone ? 1 : 0); // days still to come where a good day can be added
    const { best, cur } = streaks(met);
    const last7 = met.slice(-7);
    const notLogged = met.slice(0, -1).filter((m) => m === null).length;
    if (p.done) { head = 'Goal reached! Every day from here is a bonus.'; mood = 'done'; }
    else if (need <= room && p.onTrack) head = `You’re on track: ${need} more good ${need === 1 ? 'day' : 'days'} to finish.`;
    else if (need <= room) { head = `You can still make it: ${need} good days needed in the ${room} days left.`; mood = 'push'; }
    else { head = `Finish strong: the full goal is out of reach, but every good day still counts.`; mood = 'push'; }
    lines.push({ icon: 'check', text: `${last7.filter(Boolean).length} of your last ${last7.length} days were good days.` });
    if (cur >= 2) lines.push({ icon: 'sparkle', text: `You’re on a ${cur}-day streak${best > cur ? ` (best ${best})` : ''}. Don’t break the chain!` });
    else if (best >= 2) lines.push({ icon: 'sparkle', text: `Your best streak is ${best} days. Start a new one today.` });
    if (notLogged) lines.push({ icon: 'edit', text: `${notLogged} ${notLogged === 1 ? 'day isn’t' : 'days aren’t'} logged yet. Fill ${notLogged === 1 ? 'it' : 'them'} in below.` });
    // Hardest weekday, when there's enough to go on.
    const miss: number[] = [0, 0, 0, 0, 0, 0, 0];
    days.forEach((d, i) => { if (met[i] === false || (met[i] === null && i < days.length - 1)) miss[parse(d).getDay()]++; });
    const worst = miss.indexOf(Math.max(...miss));
    if (days.length >= 10 && miss[worst] >= 2) lines.push({ icon: 'info', text: `${WEEKDAY[worst]} are your toughest days. Plan ahead for the next one.` });
  } else {
    const done = p.value, need = Math.max(0, c.target - done);
    const u = unitOf(c);
    const elapsed = days.length;
    const avg = elapsed ? done / elapsed : 0;
    const perDay = left ? need / left : 0;
    const act7 = per.slice(-7).filter((v) => v > 0).length;
    const acts = allActivities.filter((a) => a.sport === c.sport && a.date >= c.start_date && a.date <= c.end_date && !a.removed_at);
    const longest = acts.reduce((m, a) => Math.max(m, a.km), 0);
    const moving = acts.reduce((s, a) => s + a.moving_s, 0);
    if (p.done) { head = 'Goal reached! Every extra kilometre is a bonus.'; mood = 'done'; }
    else if (avg >= perDay) head = `On track: ${fmtNum(+perDay.toFixed(1))} ${u} a day gets you to the finish.`;
    else { head = `Pick up the pace: ${fmtNum(+perDay.toFixed(1))} ${u} a day from now on to finish.`; mood = 'push'; }
    if (elapsed) lines.push({ icon: 'pulse', text: `You average ${fmtNum(+avg.toFixed(1))} ${u} a day so far.` });
    lines.push({ icon: 'check', text: `Active on ${act7} of the last ${Math.min(7, elapsed)} days.` });
    if (longest) lines.push({ icon: 'trophy', text: `Longest so far: ${longest.toFixed(1)} km${moving ? ` · ${fmtDur(moving)} moving in total` : ''}.` });
  }
  if (st !== 'active') head = p.done ? 'You finished this one. Well done!' : 'This challenge is over. Thank you for taking part!';

  return (
    <div className={`v-coach v-rise ${mood}`}>
      <div className="v-coach-h">
        <Donut pct={p.pct} size={78} stroke={9} color="#fff" track="rgba(255,255,255,.22)"><b style={{ fontSize: 18 }}><Num value={Math.floor(p.pct)} />%</b></Donut>
        <div>
          <span className="k">{mood === 'done' ? '🏆' : mood === 'push' ? '💪' : '✨'} Your summary · day {Math.min(N, days.length)} of {N}</span>
          <b>{head}</b>
        </div>
      </div>
      <ul>{lines.slice(0, 3).map((l, i) => <li key={i} style={{ animationDelay: `${.15 + i * .08}s` }}><span className="li"><Icon name={l.icon} /></span>{l.text}</li>)}</ul>
      <p className="why"><b>Why it matters:</b> {quoteFor(c)}</p>
    </div>
  );
}

/** Big numbers row for the top of "Me". */
export function StatsRow({ c, p }: { c: Challenge; p: Progress }) {
  const { met, per } = useDaily(c);
  const { best, cur } = streaks(met);
  if (c.category === 'habit') {
    const logged = met.filter((m) => m !== null).length;
    return (
      <div className="v-stats3 v-tiles">
        <div><span className="si g"><Icon name="check" /></span><div className="v"><Num value={p.metDays.length} /><small>/ {c.target}</small></div><div className="k">Good days</div></div>
        <div><span className="si o"><Icon name="sparkle" /></span><div className="v"><Num value={cur} /><small>best {best}</small></div><div className="k">Streak</div></div>
        <div><span className="si b"><Icon name="pulse" /></span><div className="v"><Num value={logged ? Math.round((p.metDays.length / met.length) * 100) : 0} />%</div><div className="k">Success</div></div>
      </div>
    );
  }
  const active = per.filter((v) => v > 0).length;
  return (
    <div className="v-stats3 v-tiles">
      <div><span className="si g"><Icon name={c.sport ?? 'walk'} /></span><div className="v"><Num value={p.value} decimals={p.value % 1 ? 1 : 0} /><small>{unitOf(c)}</small></div><div className="k">Done</div></div>
      <div><span className="si o"><Icon name="cal" /></span><div className="v"><Num value={active} /></div><div className="k">Active days</div></div>
      <div><span className="si b"><Icon name="trophy" /></span><div className="v"><Num value={Math.floor(p.pct)} />%</div><div className="k">Complete</div></div>
    </div>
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
