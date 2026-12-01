import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { useStore } from '../lib/store';
import { useSession } from '../lib/session';
import { data, type Overview as OverviewData } from '../lib/data';
import { friendlyError } from '../lib/errors';
import { dayMet, fmtAmount, fmtClock, habitByKey } from '../lib/habits';
import { addDays, diffDays, fmtDur, parse, today } from '../lib/dates';
import { dayOf, fmtValue, progress, status, totalDays, unitOf, type Progress } from '../lib/progress';
import { amountOf, fmtNum } from '../lib/units';
import type { Challenge, HabitLog, Participant } from '../lib/types';
import { quoteFor } from './quotes';
import { EDIT_DAYS, quickable, tapValue, targetOf } from './quick';
import { factsFor, homeOf } from './facts';
import { Area, Bars, Columns, Donut, Num, PieRing } from './viz';

const WD1 = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const short = (d: string) => parse(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function QuoteBanner({ c }: { c: Challenge }) {
  return (
    <div className="v-quote v-rise">
      <div className="w">Why it matters</div>
      <p className="q">{quoteFor(c)}</p>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  const i = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div className="v-seg" role="tablist">
      <span className="thumb" style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${i * 100}%)` }} />
      {options.map((o) => <button key={o.id} role="tab" aria-selected={o.id === value} onClick={() => onChange(o.id)}>{o.label}</button>)}
    </div>
  );
}

/** Big progress card for one member. */
export function MyHero({ c, p }: { c: Challenge; p: Progress }) {
  const st = status(c);
  return (
    <div className="v-hero v-rise">
      <Donut pct={p.pct} size={112} stroke={13} color="var(--tc)" track="var(--tw)">
        <b><Num value={Math.floor(p.pct)} />%</b><span>complete</span>
      </Donut>
      <div className="grow">
        <div className="big"><Num value={p.value} decimals={c.category === 'activity' && c.metric === 'distance' && p.value % 1 ? 1 : 0} /><small>/ {fmtNum(c.target)} {unitOf(c)}</small></div>
        <div className="s">{p.done ? 'Goal complete. Brilliant!' : `${fmtValue(c, p.remaining)} ${unitOf(c)} to go`}</div>
        {st === 'active' ? (
          <span className="pill"><span className="v-pulse" />Day {dayOf(c)} of {totalDays(c)} · {p.done ? 'done' : p.onTrack ? 'on track' : 'catch up'}</span>
        ) : null}
      </div>
    </div>
  );
}

type Draft = Record<string, number | null>;

/** Recent days of a habit challenge. Change as many as you like, then save them all together. */
export function DayEditor({ c }: { c: Challenge }) {
  const { logs, saveLogs } = useStore();
  const toast = useToast();
  const h = habitByKey(c.habit_key)!;
  const t = targetOf(c, h);
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const days = useMemo(() => {
    const out: string[] = [];
    const end = c.end_date < today() ? c.end_date : today();
    const from = addDays(today(), -(EDIT_DAYS - 1));
    for (let d = end; d >= c.start_date && d >= from; d = addDays(d, -1)) out.push(d);
    return out;
  }, [c.start_date, c.end_date]);

  const saved = (d: string) => logs.find((l) => l.challenge_id === c.id && l.date === d);
  const valueOn = (d: string): number | null => (d in draft ? draft[d] : saved(d)?.value ?? null);
  const changed = Object.keys(draft).filter((d) => draft[d] !== (saved(d)?.value ?? null));
  const amount = h.kind === 'amount' && h.key !== 'weigh-in' ? true : h.key === 'weigh-in';

  const set = (d: string, v: number | null) => setDraft((x) => ({ ...x, [d]: v }));
  const tap = (d: string, yes: boolean) => {
    const v = valueOn(d);
    const cur = v === null ? null : dayMet(h, t, v) ? 'yes' : 'no';
    set(d, cur === (yes ? 'yes' : 'no') ? null : tapValue(c, yes));
  };

  async function save() {
    setBusy(true);
    try {
      await saveLogs(changed.map((d) => ({ challenge_id: c.id, date: d, value: draft[d], entries: draft[d] === null ? [] : [draft[d] as number] })));
      setDraft({});
      toast(changed.length === 1 ? 'Saved' : `${changed.length} days saved`);
    } catch (e) { toast(friendlyError(e)); }
    finally { setBusy(false); }
  }

  if (!days.length) return null;
  return (
    <section className="v-rise">
      <div className="v-sec-h"><h2>Your days</h2><span>Change any of the last {EDIT_DAYS}</span></div>
      <div className="v-days">
        {days.map((d) => {
          const v = valueOn(d);
          const st = v === null ? null : dayMet(h, t, v) ? 'yes' : 'no';
          const text = v === null ? 'Not logged' : h.kind === 'amount' ? fmtAmount(v, h.unit) : h.kind === 'time' ? fmtClock(v) : v ? 'Done' : 'Not done';
          return (
            <div key={d} className={`v-day${changed.includes(d) ? ' changed' : ''}`}>
              <div className="d"><b>{parse(d).getDate()}</b><span>{d === today() ? 'Today' : parse(d).toLocaleDateString('en-GB', { weekday: 'short' })}</span></div>
              <div className="m"><b style={{ color: st === 'yes' ? 'var(--ok)' : st === 'no' ? 'var(--no)' : undefined }}>{text}</b>{d === today() ? 'today' : short(d)}</div>
              {amount ? (
                <div className="amt">
                  <input type="number" inputMode="decimal" min={0} step="any" aria-label={`${h.name} on ${short(d)} (${h.unit ?? ''})`}
                    placeholder={h.unit ?? ''} value={v ?? ''} onChange={(e) => set(d, e.target.value === '' ? null : Math.max(0, Number(e.target.value)))} />
                </div>
              ) : null}
              {quickable(c) ? (
                <div className={`v-yn${st ? ' dim' : ''}`}>
                  <button className="no" aria-pressed={st === 'no'} onClick={() => tap(d, false)} aria-label={`${short(d)}: not done`}><Icon name="x" /></button>
                  <button className="yes" aria-pressed={st === 'yes'} onClick={() => tap(d, true)} aria-label={`${short(d)}: done`}><Icon name="check" /></button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {changed.length ? (
        <div className="v-save" role="status">
          <span>{changed.length} {changed.length === 1 ? 'change' : 'changes'}</span>
          <button className="undo" onClick={() => setDraft({})} disabled={busy}>Undo</button>
          <button className="go" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save all'}</button>
        </div>
      ) : null}
    </section>
  );
}

function bestStreak(days: string[]): number {
  const s = [...days].sort();
  let best = 0, run = 0;
  s.forEach((d, i) => { run = i && diffDays(s[i - 1], d) === 1 ? run + 1 : 1; best = Math.max(best, run); });
  return best;
}

/** Personal charts for one challenge. */
export function MyStats({ c, p }: { c: Challenge; p: Progress }) {
  const { logs, allActivities } = useStore();
  const end = c.end_date < today() ? c.end_date : today();
  const all: string[] = [];
  for (let d = c.start_date; d <= c.end_date; d = addDays(d, 1)) all.push(d);
  const past = all.filter((d) => d <= end);
  const last = past.slice(-14);

  if (c.category === 'habit') {
    const h = habitByKey(c.habit_key)!;
    const t = targetOf(c, h);
    const mine = logs.filter((l) => l.challenge_id === c.id);
    const v = (d: string) => mine.find((l) => l.date === d)?.value ?? null;
    const rate = past.length ? Math.round((p.metDays.length / past.length) * 100) : 0;
    const showCols = h.kind === 'amount' && h.key !== 'weigh-in';
    const firstWd = parse(c.start_date).getDay();
    return (
      <section className="stack tight v-rise">
        <div className="v-sec-h"><h2>Your stats</h2><span>{past.length} of {all.length} days so far</span></div>
        <div className="v-stats3">
          <div><div className="k">Good days</div><div className="v"><Num value={p.metDays.length} /></div></div>
          <div><div className="k">Success</div><div className="v"><Num value={rate} />%</div></div>
          <div><div className="k">Best streak</div><div className="v"><Num value={bestStreak(p.metDays)} /><small>days</small></div></div>
        </div>
        {showCols ? (
          <div className="v-panel">
            <h3>Last {last.length} days</h3>
            <p className="sub">{h.dir === 'atMost' ? 'Lower is better' : 'The dashed line is your daily goal'} · {h.unit}</p>
            <Columns rows={last.map((d) => ({ label: WD1[parse(d).getDay()], value: v(d) ?? 0, title: `${short(d)}: ${v(d) === null ? 'not logged' : fmtAmount(v(d)!, h.unit)}`, dim: v(d) === null || !dayMet(h, t, v(d)) }))} goal={t} highlight={last.length - 1} color="var(--tc)" />
          </div>
        ) : null}
        <div className="v-panel">
          <h3>Challenge calendar</h3>
          <p className="sub">Green = goal met · red = missed · grey = not logged</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
            {WD1.map((w, i) => <span key={i} style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: 'var(--muted)' }}>{w}</span>)}
            {Array.from({ length: firstWd }, (_, i) => <span key={`x${i}`} />)}
            {all.map((d, i) => {
              const x = v(d), ok = dayMet(h, t, x), fut = d > end;
              return <span key={d} title={short(d)} style={{
                aspectRatio: '1', borderRadius: 10, display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 800,
                background: fut ? 'transparent' : ok ? 'var(--ok)' : x !== null ? 'var(--no)' : 'var(--track)',
                color: !fut && (ok || x !== null) ? '#fff' : 'var(--muted)', border: fut ? '1.5px dashed var(--line-strong)' : 0,
                animation: `v-rise .4s var(--ease) ${i * 18}ms both`,
              }}>{parse(d).getDate()}</span>;
            })}
          </div>
        </div>
      </section>
    );
  }

  const acts = allActivities.filter((a) => a.sport === c.sport && a.date >= c.start_date && a.date <= end);
  const per = (d: string) => acts.filter((a) => a.date === d).reduce((s, a) => s + amountOf(c, a), 0);
  const movingS = acts.reduce((s, a) => s + a.moving_s, 0);
  const activeDays = new Set(acts.map((a) => a.date)).size;
  const kmPerHour = movingS ? p.km / (movingS / 3600) : 0;
  const unit = unitOf(c);
  return (
    <section className="stack tight v-rise">
      <div className="v-sec-h"><h2>Your stats</h2><span>{activeDays} active {activeDays === 1 ? 'day' : 'days'}</span></div>
      <div className="v-stats3">
        <div><div className="k">Distance</div><div className="v"><Num value={p.km} decimals={1} /><small>km</small></div></div>
        <div><div className="k">Moving time</div><div className="v" style={{ fontSize: 17 }}>{movingS ? fmtDur(movingS) : '—'}</div></div>
        <div><div className="k">Avg speed</div><div className="v"><Num value={kmPerHour} decimals={1} /><small>km/h</small></div></div>
      </div>
      <div className="v-panel">
        <h3>Last {last.length} days</h3>
        <p className="sub">{unit} per day{c.my_daily_target ? ' · dashed line is your daily target' : ''}</p>
        <Columns rows={last.map((d) => ({ label: WD1[parse(d).getDay()], value: per(d), title: `${short(d)}: ${fmtValue(c, per(d))} ${unit}` }))} goal={c.my_daily_target ?? undefined} highlight={last.length - 1} color="var(--tc)" />
      </div>
    </section>
  );
}

export function FunFacts({ c, p }: { c: Challenge; p: Progress }) {
  const { logs } = useStore();
  const { profile } = useSession();
  const facts = factsFor(c, p, logs as HabitLog[], homeOf(profile?.city, profile?.state, profile?.country));
  if (!facts.length) return null;
  return (
    <section className="v-rise">
      <div className="v-sec-h"><h2>Fun facts</h2><span>Swipe →</span></div>
      <div className="v-facts">
        {facts.map((f, i) => (
          <div key={i} className="v-fact">
            <span className="ic"><Icon name={f.icon} /></span>
            <b>{f.title}</b>
            <p>{f.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The whole challenge at a glance: totals only, never one person's details. */
export function Overview({ c, refreshKey }: { c: Challenge; refreshKey: number }) {
  const [ps, setPs] = useState<Participant[] | null>(null);
  const [ov, setOv] = useState<OverviewData | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let alive = true;
    data.board(c.id).then((r) => alive && setPs(r)).catch(() => alive && setErr(true));
    data.overview(c.id).then((r) => alive && setOv(r)).catch(() => {});
    return () => { alive = false; };
  }, [c.id, refreshKey]);

  const stats = useMemo(() => {
    if (!ps) return null;
    const end = c.end_date < today() ? c.end_date : today();
    const days: string[] = [];
    for (let d = c.start_date; d <= end; d = addDays(d, 1)) days.push(d);
    const h = habitByKey(c.habit_key);
    const t = h ? targetOf(c, h) : 0;
    const activeOn = (p: Participant, d: string) => c.category === 'activity'
      ? p.activities.some((a) => a.date === d && a.sport === c.sport)
      : p.logs.some((l) => l.date === d && (!h || dayMet(h, t, l.value)));
    const daily = days.map((d) => ps.filter((p) => activeOn(p, d)).length);
    const prog = ps.map((p) => progress({ ...c, my_daily_target: null }, p.activities, p.logs.map((l) => ({ ...l, challenge_id: c.id }))));
    const buckets = [0, 0, 0, 0, 0];
    prog.forEach((x) => { buckets[x.done ? 4 : Math.min(3, Math.floor(x.pct / 25))]++; });
    const total = prog.reduce((s, x) => s + (c.category === 'activity' ? x.km : x.value), 0);
    const finished = prog.filter((x) => x.done).length;
    return { days, daily, buckets, total, finished, todayN: days.length && days[days.length - 1] === today() ? daily[daily.length - 1] : 0 };
  }, [ps, c]);

  if (err) return null;
  if (!ps || !stats) return <div className="v-panel" aria-busy="true"><p className="sub" style={{ margin: 0 }}>Loading everyone’s progress…</p></div>;
  const n = ov?.members ?? ps.length;
  const partToday = n ? Math.round((stats.todayN / n) * 100) : 0;
  const g = ov?.gender;
  const ages = ov?.ages ? Object.entries(ov.ages).filter(([, v]) => v > 0) : [];

  return (
    <div className="stack tight">
      <div className="v-bento">
        <div className="v-tile tone">
          <span className="ic"><Icon name="users" /></span>
          <span className="k">Members</span>
          <span className="big"><Num value={n} /></span>
          <span className="s">{stats.finished ? `${stats.finished} finished the goal` : 'taking part'}</span>
        </div>
        <div className="v-tile" style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Donut pct={partToday} size={100} stroke={12}>
            <b><Num value={partToday} />%</b><span>active today</span>
          </Donut>
        </div>
        <div className="v-tile wide tone" style={{ minHeight: 0 }}>
          <span className="ic"><Icon name={c.category === 'activity' ? (c.sport ?? 'walk') : 'check'} /></span>
          <span className="k">Together so far</span>
          <span className="big" style={{ marginTop: 6 }}><Num value={stats.total} decimals={c.category === 'activity' ? 1 : 0} /><small>{c.category === 'activity' ? 'km' : 'good days'}</small></span>
          <span className="s">Day {dayOf(c)} of {totalDays(c)}</span>
        </div>
      </div>

      {stats.days.length > 1 ? (
        <div className="v-panel">
          <h3>Daily participation</h3>
          <p className="sub">Members who {c.category === 'activity' ? 'logged an activity' : 'met the goal'} each day</p>
          <Area values={stats.daily} labels={[short(stats.days[0]), short(stats.days[stats.days.length - 1])]} color="var(--tc)" />
        </div>
      ) : null}

      <div className="v-panel">
        <h3>How far everyone is</h3>
        <p className="sub">Number of members at each stage of the goal</p>
        <Columns height={130} color="var(--tc)" rows={['0–25%', '25–50%', '50–75%', '75–99%', 'Done'].map((l, i) => ({ label: l, value: stats.buckets[i], title: `${l}: ${stats.buckets[i]}` }))} />
        <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 4, fontFamily: 'var(--font-d)', fontWeight: 700 }}>
          {stats.buckets.map((b, i) => <span key={i} style={{ flex: 1, textAlign: 'center' }}>{b}</span>)}
        </div>
      </div>

      {g ? (
        <div className="v-panel">
          <h3>Men and women</h3>
          <p className="sub">Everyone who joined</p>
          <div className="v-split">
            <PieRing parts={[{ value: g.male, color: '#4D8DF7' }, { value: g.female, color: '#F0679A' }, { value: g.other, color: 'var(--muted)' }]} size={120}>
              <b><Num value={n} /></b><span>members</span>
            </PieRing>
            <div className="v-legend">
              <div><i style={{ background: '#4D8DF7' }} />Men<b>{Math.round((g.male / Math.max(1, n)) * 100)}%</b></div>
              <div><i style={{ background: '#F0679A' }} />Women<b>{Math.round((g.female / Math.max(1, n)) * 100)}%</b></div>
              {g.other ? <div><i style={{ background: 'var(--muted)' }} />Not said<b>{Math.round((g.other / Math.max(1, n)) * 100)}%</b></div> : null}
            </div>
          </div>
        </div>
      ) : null}

      {ages.length ? (
        <div className="v-panel">
          <h3>Age groups</h3>
          <p className="sub">Members by age</p>
          <Bars color="var(--tc)" rows={ages.map(([l, v]) => ({ label: l, value: v }))} />
        </div>
      ) : null}

      {ov?.places?.length ? (
        <div className="v-panel">
          <h3>Where everyone is</h3>
          <p className="sub">Top places</p>
          <Bars color="var(--tc)" rows={ov.places.map((x) => ({ label: x.name, value: x.n }))} />
        </div>
      ) : null}

      {!g && ov ? <p className="small muted" style={{ textAlign: 'center' }}>Men/women and age split show once 5 or more people join.</p> : null}
    </div>
  );
}

