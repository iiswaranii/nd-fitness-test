// Screenshot reader test: npx esbuild src/lib/shotparse.ts --bundle --platform=node --format=cjs --outfile=/tmp/shotparse.cjs && node scripts/shotparse-fixtures.cjs
const { parseFitnessText } = require(process.argv[2] || '/tmp/shotparse.cjs');
const F = [
 ['Strava share (labels read)', 'y/\n2 Night Walk STRAVA\nDistance Steps Time\n2.04 km 2,692 23m 3s', { km: 2.04, steps: 2692, seconds: 1383 }],
 ['Strava share (labels lost)', '= Night Walk STRAVA\n2.04 km 2.692 23m 3s', { km: 2.04, steps: 2692, seconds: 1383 }],
 ['Strava share (2.0% misread)', 'Night Walk STRAVA\n2.0% km 2.692 23m 3s', { km: 2.04, steps: 2692, seconds: 1383 }],
 ['Strava feed card', '11:02\nToday at 9:09 PM - Amazfit Cheetah (Round)\nNight Walk\nDistance Steps Time\n5.61km 7,596 1hém', { km: 5.61, steps: 7596, seconds: 3960 }],
 ['Strava activity detail', '11:47\nAfternoon Walk\nDistance Steps\n2.33 km 3,826\nMoving Time Elevation Gain\n42:34 2 m\nCalories Avg Heart Rate\n124 Cal 105 bpm', { km: 2.33, steps: 3826, seconds: 2554 }],
 ['Strava miles + h:mm:ss', 'Morning Run\nDistance\n3.49 mi\nMoving Time\n1:06:12\nElevation\n12 m', { km: 5.62, seconds: 3972 }],
 ['Strava run share (pace)', 'Morning Run STRAVA\nDistance Pace Time\n5.02 km 6:12 /km 31:08', { km: 5.02, seconds: 1868 }],
 ['Dashboard tiles (label under)', 'Current Activity 4259 Steps\nToday Activity\n5.6 mi. 30 Min. 1345\nWalking Exercise Calories', { km: 9.01, steps: 4259, seconds: 1800 }],
 ['Google Fit', '9:41\nToday\n52\nHeart Pts\n6,532\nSteps\n1,234 4.52 45\nCal km Move Min', { km: 4.52, steps: 6532, seconds: 2700 }],
 ['Samsung Health', 'Samsung Health\nSteps\n7,596 /6,000\nActive time\n52 mins\nDistance 5.61 km\nCalories 248 kcal', { km: 5.61, steps: 7596, seconds: 3120 }],
 ['Samsung workout', 'Walking\nWorkout time 00:42:34\nDistance 2.33 km\nAvg. speed 3.3 km/h\nCalories 124 kcal', { km: 2.33, seconds: 2554 }],
 ['Apple Fitness workout', 'Outdoor Walk\nWorkout Time Distance\n0:42:34 2.33KM\nActive Kilocalories Total Kilocalories\n124CAL 180CAL\nAvg. Pace\n18\'15"/KM', { km: 2.33, seconds: 2554 }],
 ['Apple Health steps', 'Steps\nTotal\n7,596 steps\nToday', { steps: 7596 }],
 ['Garmin Connect', 'Distance\n5.61 km\nTime\n1:06:12\nAvg Pace\n11:48 /km\nSteps\n7,596', { km: 5.61, seconds: 3972, steps: 7596 }],
 ['Nike Run Club', '5.61\nKilometers\nAvg. Pace Time Calories\n7\'21" 41:15 412', { km: 5.61, seconds: 2475 }],
 ['Zepp / Mi Fitness', '7596 steps\n5.61 km 248 kcal\nDuration 01:06:12', { km: 5.61, steps: 7596, seconds: 3972 }],
 ['Pacer', '7,596\nSteps\n5.61 km 248 kcal 1h 6m', { km: 5.61, steps: 7596, seconds: 3960 }],
 ['Fitbit', '7,596 steps\n5.61 km\n248 calories burned', { km: 5.61, steps: 7596 }],
 ['NoiseFit', 'Steps\n7596\nDistance(km)\n5.61\nCalories(kcal)\n248', { km: 5.61, steps: 7596 }],
 ['Huawei Health', '7,596 steps | 5.61 km | 248 kcal', { km: 5.61, steps: 7596 }],
 ['Adidas Running', 'Distance 5.61 km\nDuration 01:06:12\nPace 11:48 min/km', { km: 5.61, seconds: 3972 }],
 ['Status-bar clock only', '12:36\nSomething else here', { km: null, seconds: null, steps: null }],
 ['Hindi labels', 'कदम\n7,596\nदूरी\n5.61 km', { km: 5.61, steps: 7596 }],
 ['Decimal comma', 'Distance\n5,61 km\nSteps\n7.596', { km: 5.61, steps: 7596 }],
 ['Strava sticker: pills', 'STRAVA | DEC 22, 2026\nDISTANCE 5.01 KM | STEPS 6,176\nTIMEIH3M | CAL 243 CAL\nAVGHR118BPM | MAXHR132 BPM', { km: 5.01, steps: 6176, seconds: 3780 }],
 ['Strava sticker: list', 'STRAVA\nDistance\n5.01 km\nSteps\n6,176\nTime\n1h 3m\nCal\n243 Cal\nAvg HR\n118 bpm\nMax HR\n132 bpm', { km: 5.01, steps: 6176, seconds: 3780 }],
 ['Strava sticker: stack, labels lost', '5.01 km\n6,176\n1h 3m\nSTRAVA', { km: 5.01, steps: 6176, seconds: 3780 }],
 ['Strava sticker: splits', 'KM Splits\n1 12:10\n2 12:21\n3 13:07\n4 12:43\n5 12:49\nSTRAVA', { km: null, steps: null, seconds: null }],
 ['Strava ride: elev + speed', 'Evening Ride STRAVA\nDistance Elev Gain Time\n24.6 km 86 m 1h 12m\nAvg Speed\n20.5 km/h', { km: 24.6, seconds: 4320 }],
 ['Strava run: miles + pace', 'Distance\n3.12 mi\nPace\n9:58 /mi\nTime\n31m 8s', { km: 5.02, seconds: 1868 }],
 ['Misread steps vs distance', 'Distance\n5.04 km\nSteps\n76\nTime\n1h 3m', { km: 5.04, steps: null, seconds: 3780 }],
];
let pass = 0;
for (const [name, text, exp] of F) {
  const g = parseFitnessText(text);
  const bad = Object.entries(exp).filter(([k, v]) => g[k] !== v);
  if (!bad.length) pass++;
  console.log((bad.length ? '✗ ' : '✓ ') + name.padEnd(30), bad.length ? JSON.stringify({ got: { km: g.km, steps: g.steps, seconds: g.seconds }, want: exp }) : '');
}
console.log(`${pass}/${F.length}`);
