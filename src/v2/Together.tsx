import { useMemo } from 'react';
import { habitByKey } from '../lib/habits';
import { dayOf, totalDays } from '../lib/progress';
import type { Challenge } from '../lib/types';
import { targetOf } from './quick';
import { Num } from './viz';
import { SceneCanvas, type MakePainter } from './scenes/engine';
import { waterPainter } from './scenes/water';
import { journeyPainter, whereAt } from './scenes/journey';
import { climbPainter, heightAt, SUMMIT } from './scenes/climb';
import { nightPainter, sunrisePainter } from './scenes/fields';
import { lotusPainter, treePainter } from './scenes/garden';
import { KITES, kitesPainter } from './scenes/kites';

/**
 * The group goal: one big shared target for everyone in a challenge, painted as a living picture that grows
 * with it. The target is a friendly estimate (as if 6 in 10 members reach their own goal), so it feels
 * reachable, and the "so far" is everyone's real total.
 */
const SHARE = .6;
const n0 = (v: number) => Math.round(v).toLocaleString('en-IN');
const fmt = (v: number) => (v >= 100 ? n0(v) : v.toFixed(1).replace(/\.0$/, ''));

export type SceneKind = 'sunrise' | 'night' | 'tree' | 'lotus' | 'climb' | 'kites';
/** Which picture suits a habit. */
export function sceneOf(c: Challenge): SceneKind {
  const h = habitByKey(c.habit_key);
  if (!h) return 'tree';
  if (h.key === 'amrit-vela' || h.key === 'wake-early' || h.key === 'warm-water-morning' || h.key === 'sunlight') return 'sunrise';
  if (h.group === 'Sleep') return 'night';
  if (h.group === 'Movement') return 'climb';
  if (h.group === 'Mind' || h.group === 'Self-care') return 'lotus';
  if (h.group === 'Digital' || h.key === 'family-time' || h.key === 'call-elder') return 'kites';
  return 'tree';
}
const PAINT: Record<SceneKind, MakePainter> = { sunrise: sunrisePainter, night: nightPainter, tree: treePainter, lotus: lotusPainter, climb: climbPainter, kites: kitesPainter };
const TITLE: Record<SceneKind, string> = {
  sunrise: 'Together we bring up the sun', night: 'Together we fill the night sky', tree: 'Together we grow a mango tree',
  lotus: 'Together we open the lotus', climb: 'Together we climb a mountain', kites: 'Phones down, kites up',
};
function sceneLine(k: SceneKind, p: number): string {
  if (k === 'climb') return p >= 1 ? `We’re on the summit, ${n0(SUMMIT)} metres up!` : `We’re at ${n0(heightAt(p))} metres. The summit is ${n0(SUMMIT - heightAt(p))} metres above us.`;
  if (k === 'kites') { const up = Math.max(1, Math.min(KITES, Math.floor(p * KITES) + (p >= 1 ? 0 : 1))); return p >= 1 ? `All ${KITES} kites are flying!` : `${up} of ${KITES} ${up === 1 ? 'kite is' : 'kites are'} in the sky.`; }
  const steps: Record<Exclude<SceneKind, 'climb' | 'kites'>, string[]> = {
    sunrise: ['It’s still dark over the fields. Every early start brings the light.', 'The sky is turning pink over the village.', 'The sun is behind the poplars now.', 'Full sun on the mustard fields!'],
    night: ['A thin new moon. Every good night adds stars.', 'Half the moon is lit, and the village lamps are going out.', 'The Milky Way is showing.', 'A full moon, and the whole village asleep!'],
    tree: ['A young tree, putting out its first leaves.', 'The branches are filling in.', 'A full green crown. Mangoes come next.', 'The tree is full of ripe mangoes!'],
    lotus: ['The bud has risen out of the water.', 'The outer petals are lifting.', 'Nearly open. The heart is starting to show.', 'In full bloom. Beautiful work, everyone.'],
  };
  return steps[k][p >= 1 ? 3 : p >= .62 ? 2 : p >= .3 ? 1 : 0];
}

export function Together({ c, members, total, amount }: { c: Challenge; members: number; total: number; amount: number }) {
  const h = habitByKey(c.habit_key);
  const N = totalDays(c);
  const eff = Math.max(1, Math.round(members * SHARE));
  const water = !!h && (h.key === 'water' || h.unit === 'ml');
  const steps = !!h && h.key === 'steps';
  const road = (c.category === 'activity' && c.metric === 'distance') || steps;

  let goal: number, done: number, unit: string, title: string, line: string, note = '';
  if (water) {
    goal = (eff * targetOf(c, h!) * N) / 1000; done = amount / 1000; unit = 'litres';
    title = 'Together we fill the jar';
    const tubs = Math.round(done / 150);
    line = done >= 10000 ? `That’s ${(done / 10000).toFixed(1)} water tankers.` : tubs >= 1 ? `That’s about ${n0(tubs)} ${tubs === 1 ? 'bathtub' : 'bathtubs'} of water. Touch the jar to stir it.` : 'Every glass adds up. Touch the jar to stir it.';
  } else if (road) {
    goal = steps ? (eff * targetOf(c, h!) * N) / 1300 : eff * c.target; done = steps ? amount / 1300 : total; unit = 'km';
    title = c.sport === 'ride' ? 'Together we ride city to city' : c.sport === 'run' ? 'Together we run city to city' : 'Together we walk city to city';
    const w = whereAt(done);
    line = `${w.laps ? `${w.laps === 1 ? 'Once' : `${w.laps} times`} round the world, and on. ` : done < 1 ? '' : w.last.km ? `We’ve passed ${w.last.name}. ` : ''}${w.next.name} is ${n0(Math.max(1, w.toGo))} km away.`;
    note = ' Cities are measured in straight lines on the map.';
  } else {
    goal = eff * c.target; done = total; unit = 'good days';
    title = TITLE[sceneOf(c)]; line = '';
  }
  const share = goal ? done / goal : 0, pct = Math.min(100, share * 100);
  const kind = sceneOf(c);
  if (!water && !road) line = sceneLine(kind, share);
  const make = useMemo(() => (water ? waterPainter : road ? journeyPainter(done) : PAINT[kind]), [water, road, kind, done]);

  return (
    <section className="v-together v-rise">
      <SceneCanvas make={make} pct={road ? 100 : pct} label={`${title}. ${line}`} intro={road ? 4200 : 2800} />
      <div className="bd">
        <h3>{title}</h3>
        <p className="line">{line}</p>
        <div className="nums"><b><Num value={done} decimals={done % 1 && done < 100 ? 1 : 0} /></b><span>of {fmt(goal)} {unit}</span><i>{Math.floor(share * 100)}%</i></div>
        <div className="bar" aria-hidden="true"><i style={{ ['--p' as string]: `${pct}%` }} /></div>
        <p className="how">{goal && share >= 1 ? 'Goal reached, and there’s still time to go further. ' : ''}The goal is what {eff.toLocaleString('en-IN')} {eff === 1 ? 'member' : 'members'} finishing would add up to, by day {N}. Today is day {dayOf(c)}.{note}</p>
      </div>
    </section>
  );
}
