import { flyBot, type BotOptions } from './bot';

const SEEDS = Array.from({ length: 40 }, (_, i) => 1000 + i);
const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** Lässt viele Testpiloten fliegen und fasst zusammen, wie es ihnen erging. */
export function fleet(name: string, opts: BotOptions) {
  const runs = SEEDS.map((seed) => flyBot(seed, opts));
  const count = (kind: string) => runs.filter((r) => r.result!.kind === kind).length;
  const row = {
    km: median(runs.map((r) => r.result!.km)),
    points: median(runs.map((r) => r.result!.points)),
    seconds: median(runs.map((r) => r.time)),
    minSeconds: Math.min(...runs.map((r) => r.time)),
    maxSeconds: Math.max(...runs.map((r) => r.time)),
    early: runs.filter((r) => r.time < 90).length,
    circles: median(runs.map((r) => r.circles)),
    airfield: count('airfield'),
    outlanding: count('outlanding'),
    crash: count('crash'),
  };
  console.log(name, JSON.stringify(row, (_, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)));
  return row;
}
