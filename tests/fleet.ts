import type { WeatherKind } from '../src/air/weather';
import type { Region } from '../src/config/regions';
import { CALM, type Rules } from '../src/config/rules';
import { flyBot, type BotOptions } from './bot';

const SEEDS = Array.from({ length: 40 }, (_, i) => 1000 + i);
const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

/** Lässt viele Testpiloten fliegen und fasst zusammen, wie es ihnen erging. */
export function fleet(name: string, opts: BotOptions, weather?: WeatherKind, rules: Rules = CALM, region?: Region) {
  const runs = SEEDS.map((seed) => flyBot(seed, opts, weather, 1 / 60, rules, region));
  const count = (kind: string) => runs.filter((r) => r.result!.kind === kind).length;
  const row = {
    km: mean(runs.map((r) => r.result!.km)),
    points: mean(runs.map((r) => r.result!.points)),
    seconds: median(runs.map((r) => r.time)),
    minSeconds: Math.min(...runs.map((r) => r.time)),
    maxSeconds: Math.max(...runs.map((r) => r.time)),
    /** Runden, die früh scheitern, ohne einen Platz zu erreichen */
    earlyFail: runs.filter((r) => r.time < 90 && r.result!.kind !== 'airfield').length,
    circles: median(runs.map((r) => r.circles)),
    airfield: count('airfield'),
    outlanding: count('outlanding'),
    crash: count('crash'),
  };
  console.log(name, JSON.stringify(row, (_, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)));
  return row;
}
