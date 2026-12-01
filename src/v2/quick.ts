import type { Challenge, HabitLog } from '../lib/types';
import { dayMet, habitByKey, type Habit } from '../lib/habits';

/** How many days back a member may still fill in or change (the server allows the same). */
export const EDIT_DAYS = 7; // the Log tab's window (the challenge page can change any day)

export type DayState = 'yes' | 'no' | null;

export const targetOf = (c: Challenge, h: Habit) => c.daily_target ?? h.goal ?? 0;

/** The value one tap on ✓ or ✗ saves, for every kind of habit. */
export function tapValue(c: Challenge, yes: boolean): number | null {
  const h = habitByKey(c.habit_key);
  if (!h) return null;
  const t = targetOf(c, h);
  if (h.kind === 'check') return yes ? 1 : 0;
  if (h.kind === 'time') return yes ? t : h.dir === 'after' ? t - 60 : t + 60; // on time / an hour off
  if (h.dir === 'atMost') return yes ? t : t + (h.step ?? 1);    // within the limit / over it
  return yes ? Math.max(t, 1) : 0;                              // reached the goal / didn't
}

/** Habits that need a real number (a weight) can't be answered with a tick. */
export const quickable = (c: Challenge) => { const h = habitByKey(c.habit_key); return !!h && h.key !== 'weigh-in'; };

export function stateOf(c: Challenge, log: HabitLog | undefined | null): DayState {
  const h = habitByKey(c.habit_key);
  if (!h || !log) return null;
  return dayMet(h, targetOf(c, h), log.value) ? 'yes' : 'no';
}
