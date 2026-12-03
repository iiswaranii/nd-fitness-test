/**
 * Sample data, for trying the dashboards with lots of members without touching the database.
 * Switched on from Profile (admins). Everything lives in this phone's storage: sample challenges have ids
 * starting "sample-", other members are made up, and saving a day in a sample challenge never leaves the phone.
 */
import { auth } from '../lib/auth';
import type { DataApi, Overview } from '../lib/data';
import type { Activity, Challenge, HabitLog, Participant } from '../lib/types';

const ON = 'ndf-samples';
const KEY = 'ndf-samples-mine-v2';
/** The app owner's account sees sample challenges until he switches them off. */
const OWNER = ['swaran2596@gmail.com'];
let ownerSignedIn = false;
/** Sample data is only ever for the owner's account; everyone else always sees the real app. */
export const samplesOn = () => { if (!ownerSignedIn) return false; try { return localStorage.getItem(ON) !== '0'; } catch { return false; } };
export const isOwner = () => ownerSignedIn;
export function setSamples(on: boolean) {
  try { localStorage.setItem(ON, on ? '1' : '0'); if (!on) localStorage.removeItem(KEY); } catch { /* ignore */ }
}
async function checkOwner() { const u = await auth.currentUser(); ownerSignedIn = !!u?.email && OWNER.includes(u.email.toLowerCase()); }
const isSample = (id: string) => id.startsWith('sample-');

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const span = (a: string, b: string) => { const out: string[] = []; for (let d = new Date(a + 'T00:00'); ymd(d) <= b; d.setDate(d.getDate() + 1)) out.push(ymd(d)); return out; };

type SampleDef = Omit<Challenge, 'member_count' | 'joined' | 'my_daily_target' | 'my_reminder' | 'eligible'> & { n: number; join: boolean; skill: number };
const base = {
  description: null, unit: null, daily_min: null, min_km: null, daily_target: null, start_time: null, end_time: null,
  aud_min_age: null, aud_max_age: null, aud_countries: null, aud_states: null, cancelled: false, created_by: null, reg_opens_at: null, join_by_at: null,
};
function defs(): SampleDef[] {
  const c = (id: string, start: number, len: number, rest: Partial<SampleDef>): SampleDef => ({
    ...base, id: `sample-${id}`, created_at: new Date().toISOString(), start_date: day(start), end_date: day(start + len - 1),
    reg_opens: day(start - 10), join_by: day(start + 2), title: '', category: 'habit', sport: null, metric: null, habit_key: null, target: len, n: 60, join: true, skill: .75, ...rest,
  } as SampleDef);
  return [
    c('water', -12, 21, { title: '21 Day Hydration', habit_key: 'water', daily_target: 3000, n: 1240, skill: .8, description: 'Three litres a day for 21 days. Sangat-wide!' }),
    c('amrit', -12, 21, { title: 'Amrit Vela Challenge', habit_key: 'amrit-vela', n: 860, skill: .65 }),
    c('junk', -5, 30, { title: 'No Junk Food Month', habit_key: 'no-junk', n: 540, skill: .7 }),
    c('walk', -12, 30, { title: '100 km in November', category: 'activity', sport: 'walk', metric: 'distance', unit: 'km', target: 100, n: 1480, skill: .7 }),
    c('ride', 4, 21, { title: 'Ride 300 km', category: 'activity', sport: 'ride', metric: 'distance', unit: 'km', target: 300, n: 210, join: false, skill: .6 }),
    c('run', -8, 21, { title: 'Run 60 km in 3 weeks', category: 'activity', sport: 'run', metric: 'distance', unit: 'km', target: 60, n: 420, skill: .6 }),
    c('cycle', -10, 30, { title: 'Cycle 400 km', category: 'activity', sport: 'ride', metric: 'distance', unit: 'km', target: 400, n: 260, skill: .65 }),
    c('steps10k', -9, 21, { title: '10,000 Steps a Day', habit_key: 'steps', daily_target: 10000, n: 1100, skill: .7 }),
    c('sleepnow', -7, 21, { title: 'Early to Bed', habit_key: 'sleep-early', n: 520, skill: .6 }),
    c('yoga', -11, 21, { title: 'Morning Yoga', habit_key: 'yoga', daily_target: 20, n: 380, skill: .7 }),
    c('prayer', -6, 21, { title: 'Daily Morning Prayer', habit_key: 'morning-prayer', n: 990, skill: .8 }),
    c('screen', -4, 14, { title: 'Less Screen Time', habit_key: 'screen-time', daily_target: 120, n: 310, skill: .55 }),
    c('steps', -60, 21, { title: 'October Steps', habit_key: 'steps', daily_target: 8000, n: 930, skill: .75 }),
    c('diwali', -45, 14, { title: 'Diwali 50 km Walk', category: 'activity', sport: 'walk', metric: 'distance', unit: 'km', target: 50, n: 1120, skill: .7 }),
    c('sleep', -100, 21, { title: 'Sleep by 10:30', habit_key: 'sleep-early', daily_target: 630, n: 640, skill: .7 }),
  ];
}

// Deterministic "random" so the same sample looks the same every time.
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const FIRST = ['Harjit', 'Gurpreet', 'Simran', 'Jaswant', 'Navneet', 'Baljit', 'Manpreet', 'Amar', 'Kuldeep', 'Rajinder', 'Satnam', 'Inderjit', 'Paramjit', 'Sukhwinder', 'Harpreet', 'Jagdeep', 'Ravinder', 'Davinder', 'Kamaljit', 'Gurmeet'];
const CITIES: [string, string][] = [['Ludhiana', 'India'], ['Jalandhar', 'India'], ['Amritsar', 'India'], ['Delhi', 'India'], ['Sirsa', 'India'], ['Birmingham', 'United Kingdom'], ['Toronto', 'Canada'], ['Melbourne', 'Australia'], ['Nairobi', 'Kenya'], ['Bhaini Sahib', 'India']];

function others(d: SampleDef): Participant[] {
  const r = rng(d.id.length * 7919 + d.n);
  const shown = Math.min(d.n - 1, 59); // the leaderboard shows a sample of 60; totals use the full count
  const end = d.end_date < day(0) ? d.end_date : day(0);
  const days = d.start_date <= end ? span(d.start_date, end) : [];
  return Array.from({ length: shown }, (_, i) => {
    const keen = Math.min(.97, Math.max(.2, d.skill + (r() - .5) * .7));
    const [city, country] = CITIES[Math.floor(r() * CITIES.length)];
    const p: Participant = { user_id: `${d.id}-u${i}`, name: `${FIRST[i % FIRST.length]} ${i % 2 ? 'Kaur' : 'Singh'}`, city, country, tz: null, strava_connected: true, joined_at: '', activities: [], logs: [] };
    days.forEach((dd, k) => {
      if (r() > keen) return;
      if (d.category === 'activity') {
        const km = +(d.sport === 'ride' ? 8 + r() * 25 : 2 + r() * 6).toFixed(2);
        p.activities.push({ id: `${p.user_id}-${k}`, sport: d.sport!, name: '', date: dd, time: '06:30', km, moving_s: Math.round(km * (d.sport === 'ride' ? 180 : 660)), elapsed_s: 0, elev_m: null, source: 'link' });
      } else p.logs.push({ challenge_id: d.id, date: dd, value: goodValue(d, r() < .9), entries: [] });
    });
    return p;
  });
}
function goodValue(d: SampleDef, ok: boolean): number {
  switch (d.habit_key) {
    case 'water': return ok ? 3000 : 1750;
    case 'amrit-vela': return ok ? 260 : 330;
    case 'sleep-early': return ok ? 615 : 720;
    case 'yoga': return ok ? 20 + Math.round(Math.random() * 15) : 8;
    case 'screen-time': return ok ? 90 : 190;
    case 'steps': return ok ? 8000 + Math.round(Math.random() * 3000) : 5200;
    default: return ok ? 1 : 0;
  }
}

type Mine = { joined: Record<string, { target: number | null; reminder: string | null }>; logs: HabitLog[]; acts: Activity[] };
function mine(): Mine {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v?.joined) return v; } catch { /* ignore */ }
  // First time: the member has been keeping up with most sample challenges.
  const m: Mine = { joined: {}, logs: [], acts: [] };
  const r = rng(42);
  for (const d of defs()) {
    if (!d.join) continue;
    m.joined[d.id] = { target: d.category === 'activity' ? 4 : null, reminder: null };
    const end = d.end_date < day(0) ? d.end_date : day(-1);
    if (d.start_date > end) continue;
    span(d.start_date, end).forEach((dd, k) => {
      if (d.category === 'activity') { if (r() < .75) { const ride = d.sport === 'ride', run = d.sport === 'run'; const km = +(ride ? 10 + r() * 18 : run ? 2.5 + r() * 4 : 3 + r() * 4).toFixed(2); m.acts.push({ id: `${d.id}-me-${k}`, sport: d.sport!, name: ride ? 'Evening Ride' : run ? 'Morning Run' : 'Morning Walk', date: dd, time: '06:15', km, moving_s: Math.round(km * (ride ? 170 : run ? 360 : 640)), elapsed_s: 0, elev_m: null, source: 'link' }); } }
      else if (r() < .85) m.logs.push({ challenge_id: d.id, date: dd, value: goodValue(d, r() < .82), entries: [] });
    });
  }
  save(m);
  return m;
}
const save = (m: Mine) => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* ignore */ } };

async function meParticipant(d: SampleDef): Promise<Participant | null> {
  const m = mine();
  if (!m.joined[d.id]) return null;
  const u = await auth.currentUser();
  if (!u) return null;
  const p = await auth.getProfile(u.id);
  return {
    user_id: u.id, name: p?.full_name || 'You', city: p?.city ?? null, country: p?.country ?? null, tz: null, strava_connected: true, joined_at: '',
    activities: m.acts.filter((a) => a.sport === d.sport && a.date >= d.start_date && a.date <= d.end_date),
    logs: m.logs.filter((l) => l.challenge_id === d.id),
  };
}

const boards = new Map<string, Participant[]>();
async function board(id: string): Promise<Participant[]> {
  const d = defs().find((x) => x.id === id);
  if (!d) return [];
  if (!boards.has(id)) boards.set(id, others(d));
  const me = await meParticipant(d);
  return me ? [me, ...boards.get(id)!] : boards.get(id)!;
}

export function withSamples(api: DataApi): DataApi {
  const w: DataApi = Object.create(api);
  w.listChallenges = async () => {
    await checkOwner();
    const real = await api.listChallenges();
    if (!samplesOn()) return real;
    const m = mine();
    return [...defs().map(({ n, join: _j, skill: _s, ...c }) => ({ ...c, member_count: n + (m.joined[c.id] && !_j ? 1 : 0), joined: !!m.joined[c.id], my_daily_target: m.joined[c.id]?.target ?? null, my_reminder: m.joined[c.id]?.reminder ?? null, eligible: true } as Challenge)), ...real];
  };
  w.myLogs = async () => { await checkOwner(); return [...(await api.myLogs()), ...(samplesOn() ? mine().logs : [])]; };
  w.myActivities = async () => { await checkOwner(); const real = await api.myActivities(); return [...(samplesOn() ? mine().acts : []), ...real]; };
  w.saveLog = async (cid, date, value, entries) => {
    if (!isSample(cid)) return api.saveLog(cid, date, value, entries);
    const m = mine();
    m.logs = m.logs.filter((l) => !(l.challenge_id === cid && l.date === date));
    if (value !== null) m.logs.push({ challenge_id: cid, date, value, entries });
    save(m);
  };
  w.saveLogs = async (items) => {
    const real = items.filter((x) => !isSample(x.challenge_id));
    if (real.length) await api.saveLogs(real);
    for (const x of items.filter((y) => isSample(y.challenge_id))) await w.saveLog(x.challenge_id, x.date, x.value, x.entries);
  };
  w.join = async (id, t, rem, terms) => {
    if (!isSample(id)) return api.join(id, t, rem, terms);
    const m = mine(); m.joined[id] = { target: t, reminder: rem }; save(m);
  };
  w.leave = async (id) => {
    if (!isSample(id)) return api.leave(id);
    const m = mine(); delete m.joined[id]; m.logs = m.logs.filter((l) => l.challenge_id !== id); save(m);
  };
  w.setReminder = async (id, v) => { if (!isSample(id)) return api.setReminder(id, v); const m = mine(); if (m.joined[id]) m.joined[id].reminder = v; save(m); };
  w.setMyDailyTarget = async (id, v) => { if (!isSample(id)) return api.setMyDailyTarget(id, v); const m = mine(); if (m.joined[id]) m.joined[id].target = v; save(m); };
  // The Everyone tab and the leaderboard both need the same list: fetch it once and share it for a minute.
  const cache = new Map<string, { at: number; p: Promise<Participant[]> }>();
  w.board = (id) => {
    const hit = cache.get(id);
    if (hit && Date.now() - hit.at < 60_000) return hit.p;
    const p = (isSample(id) ? board(id) : api.board(id)).catch((e) => { cache.delete(id); throw e; });
    cache.set(id, { at: Date.now(), p });
    return p;
  };
  w.participants = (id) => (isSample(id) ? board(id) : api.participants(id));
  w.overview = async (id): Promise<Overview | null> => {
    if (!isSample(id)) return api.overview(id);
    const d = defs().find((x) => x.id === id);
    if (!d) return null;
    const n = d.n, r = rng(n);
    const f = Math.round(n * (.42 + r() * .1));
    return {
      members: n,
      places: [['Punjab', .46], ['Haryana', .12], ['Delhi', .08], ['United Kingdom', .1], ['Canada', .09], ['Kenya', .05]].map(([name, k]) => ({ name: name as string, n: Math.round(n * (k as number)) })),
      gender: { male: n - f - Math.round(n * .03), female: f, other: Math.round(n * .03) },
      ages: { 'Under 18': Math.round(n * .07), '18–29': Math.round(n * .24), '30–44': Math.round(n * .31), '45–59': Math.round(n * .23), '60+': Math.round(n * .12), 'Not given': Math.round(n * .03) },
    };
  };
  return w;
}

/** Sample challenges keep their activities on this phone too. */
export function addSampleActivity(a: Activity) { const m = mine(); m.acts.push(a); save(m); }
export function removeSampleActivity(id: string) { const m = mine(); m.acts = m.acts.filter((a) => a.id !== id); save(m); }
