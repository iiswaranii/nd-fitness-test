import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { data, type LogEdit } from './data';
import { refreshPushSubscription } from './push';
import { useSession } from './session';
import { friendlyError } from './errors';
import type { Activity, Challenge, HabitLog } from './types';
import { visibleActivities } from './progress';

type Store = {
  loading: boolean;
  error: string | null;
  /** What members see: cancelled challenges are left out. */
  challenges: Challenge[];
  /** Everything, including cancelled — for the admin panel only. */
  allChallenges: Challenge[];
  /** The member's activities (removed ones left out). */
  activities: Activity[];
  /** Including removed ones: pass these to progress(), which keeps them for challenges that had finished. */
  allActivities: Activity[];
  logs: HabitLog[];
  reload: () => Promise<void>;
  saveLog: (challengeId: string, date: string, value: number | null, entries: number[]) => Promise<void>;
  /** Save many day edits together (one tap on “Save”). */
  saveLogs: (items: LogEdit[]) => Promise<void>;
  isAdmin: boolean;
  /** Challenges published recently that this member hasn't opened yet. */
  newIds: Set<string>;
  markSeen: (id: string) => void;
};

const Ctx = createContext<Store | null>(null);
const NEW_FOR_DAYS = 14;
/** Opening the app counts as reading its notifications: clear the number on the app icon. */
function clearIconBadge() {
  try { (navigator as Navigator & { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => {}); } catch { /* not supported */ }
}

const seenKey = (uid: string) => `ndf-seen-${uid}`;
function readSeen(uid: string): string[] {
  try { return JSON.parse(localStorage.getItem(seenKey(uid)) || '[]'); } catch { return []; }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [seen, setSeen] = useState<string[]>(() => (user ? readSeen(user.id) : []));
  useEffect(() => { if (user) setSeen(readSeen(user.id)); }, [user]);
  const markSeen = useCallback((id: string) => {
    if (!user) return;
    setSeen((s) => {
      if (s.includes(id)) return s;
      const next = [...s, id];
      try { localStorage.setItem(seenKey(user.id), JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, [user]);
  const newIds = useMemo(() => {
    const cutoff = Date.now() - NEW_FOR_DAYS * 864e5;
    const t = new Date(); const td = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    return new Set(challenges.filter((c) => !c.joined && c.eligible !== false && !c.cancelled && c.end_date >= td && new Date(c.created_at).getTime() > cutoff && !seen.includes(c.id)).map((c) => c.id));
  }, [challenges, seen]);

  const reload = useCallback(async () => {
    if (!user) return;
    try {
      const [c, a, l] = await Promise.all([data.listChallenges(), data.myActivities(), data.myLogs()]);
      setChallenges(c); setActivities(a); setLogs(l); setError(null);
    } catch (e) { setError(friendlyError(e)); }
    finally { setLoading(false); }
  }, [user]);

  useEffect(() => { setLoading(true); reload(); }, [reload]);
  // Browsers rotate push subscriptions; re-save this phone's on each open.
  useEffect(() => { if (user) refreshPushSubscription(); }, [user]);

  // Coming back to the app refreshes challenges and activities (e.g. after adding a link on another phone).
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible') { reload(); clearIconBadge(); } };
    clearIconBadge();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [reload]);

  const saveLog = useCallback(async (cid: string, date: string, value: number | null, entries: number[]) => {
    const prev = logs;
    // Optimistic: update immediately, roll back on failure.
    setLogs((ls) => {
      const rest = ls.filter((l) => !(l.challenge_id === cid && l.date === date));
      return value === null ? rest : [...rest, { challenge_id: cid, date, value, entries }];
    });
    try { await data.saveLog(cid, date, value, entries); }
    catch (e) { setLogs(prev); throw e; }
  }, [logs]);

  const saveLogs = useCallback(async (items: LogEdit[]) => {
    if (!items.length) return;
    const prev = logs;
    setLogs((ls) => {
      const key = (cid: string, d: string) => `${cid}|${d}`;
      const touched = new Set(items.map((x) => key(x.challenge_id, x.date)));
      const rest = ls.filter((l) => !touched.has(key(l.challenge_id, l.date)));
      return [...rest, ...items.filter((x) => x.value !== null).map((x) => ({ challenge_id: x.challenge_id, date: x.date, value: x.value as number, entries: x.entries }))];
    });
    try { await data.saveLogs(items); }
    catch (e) { setLogs(prev); throw e; }
  }, [logs]);

  const visible = useMemo(() => visibleActivities(activities), [activities]);
  const memberChallenges = useMemo(() => challenges.filter((c) => !c.cancelled), [challenges]);
  const value = useMemo<Store>(() => ({
    loading, error, challenges: memberChallenges, allChallenges: challenges, activities: visible, allActivities: activities, logs, reload, saveLog, saveLogs,
    isAdmin: profile?.role === 'admin', newIds, markSeen,
  }), [loading, error, challenges, memberChallenges, activities, visible, logs, reload, saveLog, saveLogs, profile?.role, newIds, markSeen]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be inside StoreProvider');
  return v;
}
