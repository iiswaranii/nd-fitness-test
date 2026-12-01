import { supabase } from './supabase';
import { withSamples } from '../v2/samples';
import { DEMO_AUTH } from './config';
import { auth, demoAllProfiles, demoLinkStrava, demoLinkStravaProfile } from './auth';
import { today } from './dates';
import { ageBand, ageOn, matches } from './audience';
import { SPORTS, type Activity, type Challenge, type HabitLog, type Health, type MemberStat, type NewChallenge, type Participant, type Sport } from './types';

export interface DataApi {
  listChallenges(): Promise<Challenge[]>;
  createChallenge(c: NewChallenge): Promise<string>;
  /** Any admin can edit any challenge. */
  updateChallenge(id: string, c: Partial<NewChallenge>): Promise<void>;
  /** Delete (cancel) — only the admin who created it. */
  cancelChallenge(id: string): Promise<void>;
  /** Join; terms = the version of the terms the member accepted (required). */
  join(id: string, myDailyTarget: number | null, reminder: string | null, terms: string): Promise<void>;
  setReminder(id: string, time: string | null): Promise<void>;
  /** Phone notifications: store or remove this device's push subscription. */
  savePushSubscription(sub: PushSubscriptionJSON, tz: string): Promise<void>;
  /** The app's public Web Push key (created by the server on first use). */
  pushPublicKey(): Promise<string>;
  removePushSubscription(endpoint: string): Promise<void>;
  /** Admin: tell members about a newly published challenge. */
  announceChallenge(id: string): Promise<{ sent: number }>;
  leave(id: string): Promise<void>;
  setMyDailyTarget(id: string, v: number | null): Promise<void>;
  myActivities(): Promise<Activity[]>;
  myLogs(): Promise<HabitLog[]>;
  saveLog(challengeId: string, date: string, value: number | null, entries: number[]): Promise<void>;
  /** Several days (and challenges) at once: one request to save, one to clear. */
  saveLogs(items: LogEdit[]): Promise<void>;
  /**
   * Reads a Strava activity from a pasted link and saves it. When Strava doesn't show the numbers publicly,
   * returns { needsStats } with what it could read; call again with `manual` (distance and time from Strava).
   */
  /** Link the member's Strava profile (its share link). Activities are then accepted only from this athlete. */
  linkStravaProfile(url: string): Promise<{ athleteId: string; athleteName: string | null }>;
  /** confirm=true saves Strava's own numbers (the server reads them again; the app sends none). */
  addActivityByLink(text: string, manual?: ManualStats, confirm?: boolean): Promise<LinkResult>;
  removeActivity(id: string): Promise<void>;
  /** An activity without Strava: typed in, or read from a screenshot of another fitness app. */
  addManualActivity(m: ManualActivity): Promise<Activity>;
  participants(challengeId: string): Promise<Participant[]>;
  /** Members of a challenge with the data needed to rank them. Members of the challenge and admins only. */
  board(challengeId: string): Promise<Participant[]>;
  /** Totals for a challenge's Everyone dashboard (counts only). null when the database doesn't have it yet. */
  overview(challengeId: string): Promise<Overview | null>;
  /** Admin: one row per member for the insights page. */
  memberStats(): Promise<MemberStat[]>;
  /** Test environment only: latest login codes (admins). */
  testInbox(): Promise<{ email: string; kind: string | null; code: string | null; created_at: string }[]>;
  /** Private body measurements — only ever read by the member themselves. */
  getHealth(): Promise<Health | null>;
  saveHealth(h: { dob?: string | null; mobile?: string | null; height_cm: number | null; weight_kg: number | null }): Promise<void>;
}

/**
 * Finds a Strava activity in what the member pasted: a strava.com/activities/… link, a strava.app.link
 * share link (resolved on the server), or the Share → Embed code (which also carries a token for
 * followers-only activities).
 */
/** The Strava web address inside shared text ("Check out Swaran Singh on Strava https://strava.app.link/…"). */
export type Overview = { members: number; places: { name: string; n: number }[]; daily?: number[]; total?: number; stages?: number[]; gender?: { male: number; female: number; other: number }; ages?: Record<string, number> };

export type LogEdit = { challenge_id: string; date: string; value: number | null; entries: number[]; met?: boolean };

export type ManualActivity = { sport: Sport; date: string; time: string | null; km: number | null; steps: number | null; moving_s: number | null; source: 'manual' | 'screenshot' };

export function stravaUrlIn(text: string): string | null {
  const urls = text.match(/https?:\/\/[^\s"'<>]+/gi) ?? [];
  return urls.find((u) => /strava(\.app\.link|\.com|\.va)\b|stra\.va\//i.test(u))?.replace(/[).,!?]+$/, '') ?? null;
}

export function parseStravaLink(text: string): { id?: string; shortUrl?: string; token?: string } | null {
  const e = text.match(/data-embed-id=["']?(\d{6,})/i);
  if (e) return { id: e[1], token: text.match(/data-token=["']?([\w-]+)/i)?.[1] };
  const m = text.match(/strava\.com\/activities\/(\d{6,})/i) ?? text.match(/strava-embeds\.com\/activity\/(\d{6,})/i);
  if (m) return { id: m[1], token: text.match(/[?&]token=([\w-]+)/i)?.[1] };
  const s = text.match(/https?:\/\/(?:strava\.app\.link|stra\.va)\/[\w-]+/i);
  if (s) return { shortUrl: s[0] };
  if (/^\s*\d{8,}\s*$/.test(text)) return { id: text.trim() };
  return null;
}

export type ManualStats = { km: number; seconds: number; sport?: Sport; date?: string; edited?: boolean };
export type LinkPreview = {
  id: string | null; title: string | null; sportType: string | null; sport: Sport | null; date: string | null; athleteName: string | null;
  time?: string | null;
  /** Suggested from the public GPS route; the member reviews before saving. */
  km?: number | null; seconds?: number | null; measured?: boolean;
  /** Numbers are Strava's own summary (not measured from the route). */
  official?: boolean;
  /** Part of the route is hidden by a Strava privacy zone, so the distance is likely too short. */
  partial?: boolean;
};
export type LinkResult =
  | { needsStats?: false; activity: Activity; athleteName: string; firstLink: boolean }
  | { needsStats: true; preview: LinkPreview };

/* ================================================================== */
/* Supabase                                                            */
/* ================================================================== */

function sb() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}
async function uid(): Promise<string> {
  const { data } = await sb().auth.getUser();
  if (!data.user) throw new Error('Please log in again.');
  return data.user.id;
}
type ActRow = { id: number | string; sport: Sport; name: string; local_date: string; local_time: string; distance_m: number; moving_s: number; elapsed_s: number; elev_m: number | null; source: Activity['source']; removed_at?: string | null; steps?: number | null };
const toAct = (r: ActRow): Activity => ({
  id: String(r.id), sport: r.sport, name: r.name, date: r.local_date, time: String(r.local_time).slice(0, 5),
  km: Number(r.distance_m) / 1000, moving_s: r.moving_s, elapsed_s: r.elapsed_s, elev_m: r.elev_m, source: r.source, removed_at: r.removed_at ?? null, steps: r.steps ?? null,
});
async function fnError(error: unknown): Promise<Error> {
  const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
  const e = new Error(body?.error || (error as Error).message);
  e.name = (error as Error).name;
  return e;
}
/** Calls a server function. If the phone couldn't reach it (bad signal, app paused), tries once more. */
async function invoke(fn: string, body: Record<string, unknown>) {
  let r = await sb().functions.invoke(fn, { body });
  const name = (r.error as Error | null)?.name ?? '';
  if (r.error && /FunctionsFetchError|FunctionsRelayError/.test(name)) {
    await new Promise((res) => setTimeout(res, 1200));
    r = await sb().functions.invoke(fn, { body });
  }
  return r;
}

/**
 * Until the newest database update is applied, PostgREST rejects columns it doesn't know yet
 * (age_targets, terms_version). Retry once without them so the app keeps working in the meantime.
 */
const NEW_COLS = ['terms_version', 'unit', 'age_targets'];
async function tolerant<T>(row: Record<string, unknown>, run: (r: Record<string, unknown>) => PromiseLike<{ data: T; error: { code?: string; message?: string } | null }>) {
  const first = await run(row);
  if (!first.error || !(first.error.code === 'PGRST204' || /column/i.test(first.error.message ?? ''))) return first;
  const missing = NEW_COLS.filter((c) => (first.error!.message ?? '').includes(c));
  if (!missing.length) return first;
  if (missing.includes('unit') && row.unit && row.unit !== 'km') return first; // nor a unit other than km
  const r2 = { ...row }; missing.forEach((c) => delete r2[c]);
  return run(r2);
}

/** Members see (and the database keeps) one year of data. */
const yearAgo = () => { const d = new Date(); d.setDate(d.getDate() - 365); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const addD = (s: string, n: number) => { const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

/** Finished challenges are packed into one row per member; unpack the member's own into days and activities. */
async function myArchive(): Promise<{ logs: HabitLog[]; acts: Activity[] }> {
  const { data, error } = await sb().rpc('my_archive');
  if (error || !data) return { logs: [], acts: [] };
  const logs: HabitLog[] = [], acts: Activity[] = [];
  for (const r of data as { challenge_id: string; category: string; sport: Sport | null; start_date: string; data: { v?: (number | null)[]; a?: [string, number, number, number | null, number | null][] } }[]) {
    (r.data.v ?? []).forEach((v, i) => { if (v !== null) logs.push({ challenge_id: r.challenge_id, date: addD(r.start_date, i), value: Number(v), entries: [] }); });
    (r.data.a ?? []).forEach(([id, i, km, mv, steps]) => acts.push({ id, sport: (r.sport ?? 'walk') as Sport, name: 'Activity', date: addD(r.start_date, i), time: '00:00', km: Number(km), moving_s: mv ?? 0, elapsed_s: mv ?? 0, elev_m: null, source: 'link', steps }));
  }
  return { logs, acts };
}

const supabaseData: DataApi = {
  async listChallenges() {
    const me = await uid();
    const [{ data: cs, error }, { data: counts }, { data: mine }] = await Promise.all([
      sb().from('challenges').select('*, eligible:member_can_see').order('start_date', { ascending: false }),
      sb().rpc('challenge_member_counts'),
      sb().from('challenge_members').select('challenge_id, daily_target, reminder_time, joined_at').eq('user_id', me),
    ]);
    if (error) throw error;
    const cnt = new Map((counts ?? []).map((r: { challenge_id: string; members: number }) => [r.challenge_id, r.members]));
    const my = new Map((mine ?? []).map((r: { challenge_id: string; daily_target: number | null; reminder_time: string | null; joined_at?: string | null }) => [r.challenge_id, r]));
    return (cs ?? []).map((c) => ({
      ...c,
      target: Number(c.target), daily_min: c.daily_min === null ? null : Number(c.daily_min), min_km: c.min_km === null ? null : Number(c.min_km),
      daily_target: c.daily_target === null ? null : Number(c.daily_target),
      eligible: c.eligible !== false,
      member_count: Number(cnt.get(c.id) ?? 0), joined: my.has(c.id), my_daily_target: my.get(c.id)?.daily_target ?? null, my_reminder: my.get(c.id)?.reminder_time?.slice(0, 5) ?? null, my_joined_at: my.get(c.id)?.joined_at ?? null,
    } as Challenge));
  },
  async createChallenge(c) {
    const me = await uid();
    const { data: row, error } = await tolerant({ ...c, created_by: me } as Record<string, unknown>, (r) => sb().from('challenges').insert(r).select('id').single());
    if (error) throw error;
    return (row as { id: string } | null)!.id;
  },
  async updateChallenge(id, c) {
    const { data: rows, error } = await tolerant({ ...c, age_targets: null } as Record<string, unknown>, (r) => sb().from('challenges').update(r).eq('id', id).select('id'));
    if (error) throw error;
    if (!rows?.length) throw new Error('Only admins can edit challenges.');
  },
  async cancelChallenge(id) {
    const { data: rows, error } = await sb().from('challenges').update({ cancelled: true }).eq('id', id).select('id');
    if (error) throw error;
    if (!rows?.length) throw new Error('Only the admin who created this challenge can delete it.');
  },
  async join(id, t, reminder, terms) {
    const me = await uid();
    const { error } = await tolerant({ challenge_id: id, user_id: me, daily_target: t, reminder_time: reminder, terms_version: terms }, (r) => sb().from('challenge_members').insert(r));
    if (error) throw error;
  },
  async setReminder(id, time) {
    const { error } = await sb().from('challenge_members').update({ reminder_time: time }).eq('challenge_id', id).eq('user_id', await uid());
    if (error) throw error;
  },
  async savePushSubscription(sub, tz) {
    const { error } = await sb().from('push_subscriptions').upsert({
      user_id: await uid(), endpoint: sub.endpoint, p256dh: sub.keys?.p256dh, auth: sub.keys?.auth, tz,
    }, { onConflict: 'endpoint' });
    if (error) throw error;
  },
  async pushPublicKey() {
    const { data, error } = await invoke('notify-new-challenge', { action: 'keys' });
    if (error) throw await fnError(error);
    return String(data?.publicKey ?? '');
  },
  async removePushSubscription(endpoint) {
    await sb().from('push_subscriptions').delete().eq('endpoint', endpoint);
  },
  async announceChallenge(id) {
    const { data, error } = await invoke('notify-new-challenge', { challenge_id: id });
    if (error) throw await fnError(error);
    return { sent: Number(data?.sent ?? 0) };
  },
  async leave(id) {
    const { error } = await sb().from('challenge_members').delete().eq('challenge_id', id).eq('user_id', await uid());
    if (error) throw error;
  },
  async setMyDailyTarget(id, v) {
    const { error } = await sb().from('challenge_members').update({ daily_target: v }).eq('challenge_id', id).eq('user_id', await uid());
    if (error) throw error;
  },
  async myActivities() {
    const { data, error } = await sb().from('activities').select('*').eq('user_id', await uid()).gte('local_date', yearAgo()).order('start_utc', { ascending: false }).limit(1000);
    if (error) throw error;
    const acts = (data as ActRow[]).map(toAct);
    const have = new Set(acts.map((a) => a.id));
    return [...acts, ...(await myArchive()).acts.filter((a) => !have.has(a.id))];
  },
  async myLogs() {
    const { data, error } = await sb().from('habit_logs').select('challenge_id, day, value, entries').eq('user_id', await uid()).gte('day', yearAgo());
    if (error) throw error;
    const logs = (data ?? []).map((r) => ({ challenge_id: r.challenge_id, date: r.day, value: Number(r.value), entries: (r.entries ?? []).map(Number) }));
    return [...logs, ...(await myArchive()).logs];
  },
  async saveLog(challengeId, date, value, entries) {
    const me = await uid();
    if (value === null) {
      const { error } = await sb().from('habit_logs').delete().eq('user_id', me).eq('challenge_id', challengeId).eq('day', date);
      if (error) throw error;
      return;
    }
    const { error } = await sb().from('habit_logs').upsert({ user_id: me, challenge_id: challengeId, day: date, value, entries });
    if (error) throw error;
  },
  async saveLogs(items) {
    const me = await uid();
    const ups = items.filter((x) => x.value !== null).map((x) => ({ user_id: me, challenge_id: x.challenge_id, day: x.date, value: x.value, entries: x.entries, ...(x.met === undefined ? {} : { met: x.met }) }));
    const dels = items.filter((x) => x.value === null);
    if (ups.length) {
      let { error } = await sb().from('habit_logs').upsert(ups);
      // Before the 2026-12-02 database update there is no "met" column: save without it.
      if (error && /\bmet\b/.test(error.message ?? '')) ({ error } = await sb().from('habit_logs').upsert(ups.map(({ met: _m, ...r }) => r)));
      // Before the 2026-12-01 database update only the last 4 days can be changed: save those, then say so.
      if (error && (error.code === '42501' || /row-level security/i.test(error.message ?? ''))) {
        const from = addD(yearAgo(), 365 - 4);
        const recent = ups.filter((r) => r.day > from).map(({ met: _m, ...r }) => r);
        if (recent.length) await sb().from('habit_logs').upsert(recent);
        throw new Error('OLD_DAYS_LOCKED');
      }
      if (error) throw error;
    }
    for (const cid of [...new Set(dels.map((d) => d.challenge_id))]) {
      const { error } = await sb().from('habit_logs').delete().eq('user_id', me).eq('challenge_id', cid).in('day', dels.filter((d) => d.challenge_id === cid).map((d) => d.date));
      if (error) throw error;
    }
  },
  async linkStravaProfile(url) {
    const { data, error } = await invoke('strava-activity', { action: 'link-profile', url: stravaUrlIn(url) ?? url });
    if (error) throw await fnError(error);
    return { athleteId: String(data.athleteId), athleteName: data.athleteName ?? null };
  },
  async addActivityByLink(text, manual, confirm) {
    const p = parseStravaLink(text);
    if (!p) throw new Error('That doesn’t look like a Strava activity link.');
    const { data, error } = await invoke('strava-activity', { ...p, today: today(), manual, confirm: confirm === true });
    if (error) throw await fnError(error);
    if (data.needsStats) return { needsStats: true, preview: data.preview as LinkPreview };
    return { activity: toAct(data.activity as ActRow), athleteName: String(data.athleteName ?? ''), firstLink: !!data.firstLink };
  },
  async removeActivity(id) {
    const { error } = await sb().rpc('remove_activity', { aid: Number(id) });
    if (error) throw error;
  },
  async addManualActivity(m) {
    const { data: row, error } = await sb().rpc('add_manual_activity', {
      p_sport: m.sport, p_date: m.date, p_time: m.time, p_km: m.km, p_steps: m.steps, p_moving_s: m.moving_s, p_source: m.source,
    });
    if (error) throw error;
    return toAct(row as ActRow);
  },
  async participants(challengeId) {
    const { data: members, error } = await sb()
      .from('challenge_members')
      .select('user_id, joined_at, profiles(full_name, city, country, strava_connected)')
      .eq('challenge_id', challengeId);
    if (error) throw error;
    const ids = (members ?? []).map((m) => m.user_id);
    if (!ids.length) return [];
    const [{ data: acts }, { data: logs }] = await Promise.all([
      sb().from('activities').select('*').in('user_id', ids),
      sb().from('habit_logs').select('user_id, challenge_id, day, value, entries').eq('challenge_id', challengeId)
    ]);
    return (members ?? []).map((m) => {
      const p = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as { full_name: string | null; city: string | null; country: string | null; strava_connected: boolean } | null;
      return {
        user_id: m.user_id,
        name: p?.full_name || 'Member',
        city: p?.city ?? null,
        country: p?.country ?? null,
        strava_connected: !!p?.strava_connected,
        joined_at: m.joined_at,
        activities: ((acts ?? []) as (ActRow & { user_id: string })[]).filter((a) => a.user_id === m.user_id).map(toAct),
        logs: (logs ?? []).filter((l) => l.user_id === m.user_id).map((l) => ({ challenge_id: l.challenge_id, date: l.day, value: Number(l.value), entries: (l.entries ?? []).map(Number) })),
      };
    });
  },
  async overview(challengeId) {
    const { data, error } = await sb().rpc('challenge_overview', { cid: challengeId });
    if (error) { if (/challenge_overview|PGRST202|schema cache/i.test(error.message + (error.code ?? ''))) return null; throw error; }
    return (data as Overview) ?? null;
  },
  async board(challengeId) {
    const { data, error } = await sb().rpc('challenge_board', { cid: challengeId });
    if (error) throw error;
    return (data ?? []).map((r: { user_id: string; name: string; city: string | null; country: string | null; tz?: string | null; activities: Activity[]; logs: HabitLog[] }) => ({
      user_id: r.user_id, name: r.name, city: r.city, country: r.country ?? null, tz: r.tz ?? null, strava_connected: true, joined_at: '',
      activities: (r.activities ?? []).map((a) => ({ ...a, km: Number(a.km) })),
      logs: (r.logs ?? []).map((l) => ({ ...l, value: Number(l.value) })),
    }));
  },
  async testInbox() {
    const { data, error } = await sb().rpc('admin_test_inbox');
    if (error) throw error;
    return data ?? [];
  },
  async memberStats() {
    const { data, error } = await sb().rpc('admin_member_stats');
    if (error) throw error;
    return (data ?? []) as MemberStat[];
  },
  async getHealth() {
    const { data, error } = await sb().from('profile_health').select('dob, mobile, height_cm, weight_kg, updated_at').eq('user_id', await uid()).maybeSingle();
    if (error) throw error;
    return data ? { dob: data.dob ?? null, mobile: data.mobile ?? null, height_cm: data.height_cm === null ? null : Number(data.height_cm), weight_kg: data.weight_kg === null ? null : Number(data.weight_kg), updated_at: data.updated_at } : null;
  },
  async saveHealth(h) {
    const { error } = await sb().from('profile_health').upsert({ user_id: await uid(), ...h });
    if (error) throw error;
  },
};

/* ================================================================== */
/* Demo — everything lives in this browser.                            */
/* ================================================================== */

const DK = 'ndf-data-v4';
type DemoMember = { user_id: string; name: string; city: string; daily_target: number | null; joined_at: string; reminder?: string | null };
type DemoState = {
  challenges: (Omit<Challenge, 'member_count' | 'joined' | 'my_daily_target' | 'my_reminder' | 'eligible'>)[];
  members: Record<string, DemoMember[]>;
  activities: Record<string, Activity[]>;
  logs: Record<string, HabitLog[]>;
  health?: Record<string, Health>;
};


/** A fresh app: no challenges, members or activities until people create them. */
function seed(): DemoState {
  return { challenges: [], members: {}, activities: {}, logs: {} };
}

function load(): DemoState {
  try { const v = JSON.parse(localStorage.getItem(DK) || 'null'); if (v?.challenges) return v; } catch { /* ignore */ }
  const s = seed(); save(s); return s;
}
function save(s: DemoState) { try { localStorage.setItem(DK, JSON.stringify(s)); } catch { /* ignore */ } }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function me() {
  const u = await auth.currentUser();
  if (!u) throw new Error('Please log in again.');
  const p = await auth.getProfile(u.id);
  return { id: u.id, name: p?.full_name || u.name || 'You', city: p?.city ?? '', state: p?.state ?? null, country: p?.country ?? null, strava: !!p?.strava_connected, admin: p?.role === 'admin' };
}

const demoData: DataApi = {
  async listChallenges() {
    const s = load(), m = await me();
    const who = { dob: s.health?.[m.id]?.dob ?? null, country: m.country, state: m.state };
    // Everyone sees every challenge; only members in the audience can join.
    return s.challenges
      .map((c) => {
      const ms = s.members[c.id] ?? [];
      const mine = ms.find((x) => x.user_id === m.id);
      const full = { ...c, eligible: matches(c as Challenge, who), member_count: ms.length, joined: !!mine, my_daily_target: mine?.daily_target ?? null, my_reminder: mine?.reminder ?? null, my_joined_at: mine?.joined_at ?? null } as Challenge;
      return full;
    }).sort((a, b) => b.start_date.localeCompare(a.start_date));
  },
  async createChallenge(c) {
    await wait(400);
    const s = load();
    const id = 'c-' + Math.random().toString(36).slice(2, 9);
    s.challenges.push({ ...c, id, cancelled: false, created_at: new Date().toISOString(), created_by: (await me()).id });
    s.members[id] = [];
    save(s);
    return id;
  },
  async updateChallenge(id, c) {
    await wait(300);
    const s = load(), m = await me();
    if (!m.admin) throw new Error('Only admins can edit challenges.');
    const i = s.challenges.findIndex((x) => x.id === id);
    if (i >= 0) s.challenges[i] = { ...s.challenges[i], ...c };
    save(s);
  },
  async cancelChallenge(id) {
    const s = load(), m = await me(); const c = s.challenges.find((x) => x.id === id);
    if (c && c.created_by && c.created_by !== m.id) throw new Error('Only the admin who created this challenge can delete it.');
    if (c) c.cancelled = true; save(s);
  },
  async join(id, t, reminder, terms) {
    await wait(300);
    if (!terms) throw new Error('Please accept the terms to join.');
    const s = load(), m = await me();
    (s.members[id] ??= []).push({ user_id: m.id, name: m.name, city: m.city, daily_target: t, joined_at: today(), reminder, terms, terms_at: new Date().toISOString() } as never);
    save(s);
  },
  async setReminder(id, time) {
    const s = load(), m = await me();
    const x = (s.members[id] ?? []).find((y) => y.user_id === m.id);
    if (x) x.reminder = time;
    save(s);
  },
  async savePushSubscription() { /* demo: nothing to store */ },
  async pushPublicKey() { return ''; },
  async removePushSubscription() { /* demo */ },
  async announceChallenge() { await wait(300); return { sent: 0 }; },
  async leave(id) {
    const s = load(), m = await me();
    s.members[id] = (s.members[id] ?? []).filter((x) => x.user_id !== m.id);
    save(s);
  },
  async setMyDailyTarget(id, v) {
    const s = load(), m = await me();
    const x = (s.members[id] ?? []).find((y) => y.user_id === m.id);
    if (x) x.daily_target = v;
    save(s);
  },
  async myActivities() {
    const s = load(), m = await me();
    return [...(s.activities[m.id] ?? [])].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  },
  async myLogs() {
    const s = load(), m = await me();
    return s.logs[m.id] ?? [];
  },
  async saveLog(cid, date, value, entries) {
    const s = load(), m = await me();
    const list = (s.logs[m.id] ??= []).filter((l) => !(l.challenge_id === cid && l.date === date));
    if (value !== null) list.push({ challenge_id: cid, date, value, entries });
    s.logs[m.id] = list;
    save(s);
  },
  async saveLogs(items) {
    await wait(250);
    for (const x of items) await this.saveLog(x.challenge_id, x.date, x.value, x.entries);
  },
  async linkStravaProfile(url) {
    await wait(500);
    if (!/strava\.(com\/athletes\/\d+|app\.link\/\w+)/.test(url)) throw new Error('That isn’t a Strava profile link. In Strava, open your profile, tap Share, then Copy link.');
    return demoLinkStravaProfile(url);
  },
  async addActivityByLink(text, manual) {
    // Test mode has no server, so it can't open Strava links: the member types what Strava shows.
    const p = parseStravaLink(text);
    if (!p) throw new Error('That doesn’t look like a Strava activity link.');
    await wait(500);
    const s = load(), m = await me();
    const short = text.match(/https?:\/\/(?:strava\.app\.link|stra\.va)\/[\w-]+/i)?.[0];
    const id = p.id ?? 'link-' + (p.shortUrl ?? '').split('/').pop();
    const url = p.id ? `https://www.strava.com/activities/${p.id}` : short;
    const list = (s.activities[m.id] ??= []);
    if (list.some((a) => a.id === id)) throw new Error('You’ve already added this activity.');
    if (!manual) return { needsStats: true, preview: { id: p.id ?? null, title: null, sportType: null, sport: null, date: null, athleteName: null } };
    const sport = manual.sport ?? 'walk';
    const a: Activity = {
      id, url, sport, name: `${SPORTS[sport].verb}`, date: manual.date ?? today(), time: '00:00',
      km: +manual.km.toFixed(2), moving_s: Math.round(manual.seconds), elapsed_s: Math.round(manual.seconds), elev_m: null, source: 'manual',
    };
    list.push(a);
    save(s);
    const firstLink = !m.strava;
    if (firstLink) demoLinkStrava(m.name);
    return { activity: a, athleteName: m.name, firstLink };
  },
  async addManualActivity(x) {
    await wait(300);
    const s = load(), m = await me();
    const km = x.km || (x.steps ? x.steps / (x.sport === 'run' ? 1100 : 1300) : 0);
    if (!(km > 0)) throw new Error('Add the distance or the steps.');
    const a: Activity = { id: String(-Date.now()), sport: x.sport, name: `${x.sport === 'walk' ? 'Walk' : x.sport === 'run' ? 'Run' : 'Ride'} (${x.source === 'screenshot' ? 'from screenshot' : 'added by hand'})`,
      date: x.date, time: x.time ?? '12:00', km, moving_s: x.moving_s ?? 0, elapsed_s: x.moving_s ?? 0, elev_m: null, source: x.source, steps: x.steps };
    (s.activities[m.id] ??= []).push(a); save(s);
    return a;
  },
  async removeActivity(id) {
    const s = load(), m = await me();
    s.activities[m.id] = (s.activities[m.id] ?? []).map((a) => (a.id === id && !a.removed_at ? { ...a, removed_at: new Date().toISOString() } : a));
    save(s);
  },
  async participants(cid) {
    await wait(250);
    const s = load(), m = await me();
    return (s.members[cid] ?? []).map((x) => ({
      user_id: x.user_id, name: x.user_id === m.id ? m.name : x.name, city: x.user_id === m.id ? m.city : x.city, country: x.user_id === m.id ? m.country : (x as { country?: string }).country ?? 'India',
      strava_connected: x.user_id === m.id ? m.strava : true, joined_at: x.joined_at,
      activities: s.activities[x.user_id] ?? [],
      logs: (s.logs[x.user_id] ?? []).filter((l) => l.challenge_id === cid),
    }));
  },
  async overview(cid) {
    const ps = await this.board(cid);
    const n = ps.length;
    const places = Object.entries(ps.reduce<Record<string, number>>((m, p) => { const k = p.country === 'India' || !p.country ? 'Punjab' : p.country; m[k] = (m[k] ?? 0) + 1; return m; }, {}))
      .map(([name, k]) => ({ name, n: k })).sort((a, b) => b.n - a.n).slice(0, 6);
    if (n < 5) return { members: n, places };
    const f = Math.round(n * 0.46);
    return { members: n, places, gender: { male: n - f - 1, female: f, other: 1 }, ages: { 'Under 18': Math.round(n * .08), '18–29': Math.round(n * .27), '30–44': Math.round(n * .33), '45–59': Math.round(n * .2), '60+': Math.round(n * .09), 'Not given': Math.max(0, n - Math.round(n * .97)) } };
  },
  async board(cid) {
    const s = load(), m = await me();
    const mine = (s.members[cid] ?? []).some((x) => x.user_id === m.id);
    const c = s.challenges.find((x) => x.id === cid);
    if (!mine && !(await isDemoAdmin()) && !(c && c.start_date <= today())) throw new Error('This leaderboard opens when the challenge starts');
    return this.participants(cid);
  },
  async testInbox() { return []; },
  async memberStats() {
    await wait(300);
    return roster(load());
  },
  async getHealth() {
    const s = load(), m = await me();
    return s.health?.[m.id] ?? null;
  },
  async saveHealth(h) {
    await wait(250);
    const s = load(), m = await me();
    const prev = s.health?.[m.id];
    (s.health ??= {})[m.id] = { dob: h.dob !== undefined ? h.dob : prev?.dob ?? null, mobile: h.mobile !== undefined ? h.mobile : prev?.mobile ?? null, height_cm: h.height_cm, weight_kg: h.weight_kg, updated_at: new Date().toISOString() };
    save(s);
  },
};

async function isDemoAdmin() {
  const u = await auth.currentUser();
  return (u ? await auth.getProfile(u.id) : null)?.role === 'admin';
}

/** Admin member list in test mode: every account created on this phone. */
function roster(s: DemoState): MemberStat[] {
  const t = today();
  const liveIds = new Set(s.challenges.filter((c) => !c.cancelled && c.end_date >= t).map((c) => c.id));
  return demoAllProfiles().map((p) => {
    const ids = Object.keys(s.members).filter((cid) => s.members[cid].some((x) => x.user_id === p.id));
    const ds = [...(s.activities[p.id] ?? []).map((a) => a.date), ...(s.logs[p.id] ?? []).map((l) => l.date)].sort();
    return {
      user_id: p.id, name: p.full_name || 'Member', city: p.city, state: p.state, country: p.country,
      joined_at: (p as { created_at?: string }).created_at ?? t, age_band: ageBand(ageOn(s.health?.[p.id]?.dob)),
      strava_connected: p.strava_connected, challenges: ids.length, live_challenges: ids.filter((id) => liveIds.has(id)).length,
      last_active: ds.length ? ds[ds.length - 1] : null, gender: (p as { gender?: string | null }).gender ?? null,
    };
  });
}

/** Test mode: erase all challenges, activities and logs on this phone. */
export function resetDemoData() {
  try { localStorage.removeItem(DK); } catch { /* ignore */ }
}

export const data: DataApi = withSamples(DEMO_AUTH ? demoData : supabaseData);
