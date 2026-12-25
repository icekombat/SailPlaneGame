import { describe, expect, it } from 'vitest';
import { flyBot, type BotOptions } from './bot';

const SEEDS = Array.from({ length: 40 }, (_, i) => 1000 + i);
const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

function fleet(name: string, opts: BotOptions) {
  const runs = SEEDS.map((seed) => flyBot(seed, opts));
  const row = {
    km: median(runs.map((r) => r.result!.km)),
    points: median(runs.map((r) => r.result!.points)),
    seconds: median(runs.map((r) => r.time)),
    minSeconds: Math.min(...runs.map((r) => r.time)),
    maxSeconds: Math.max(...runs.map((r) => r.time)),
    circles: median(runs.map((r) => r.circles)),
    circleShare: median(runs.map((r) => r.circleTime / r.time)),
    airfield: runs.filter((r) => r.result!.kind === 'airfield').length,
    crash: runs.filter((r) => r.result!.kind === 'crash').length,
  };
  console.log(name, JSON.stringify(row, (_, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
  return row;
}

describe('Balance', () => {
  it('Können lohnt sich, und eine Runde dauert ein paar Minuten', () => {
    const skilled = fleet('zentriert ', { centres: true, minLift: 50, lands: true });
    const casual = fleet('nur kreisen', { centres: false, minLift: 50, lands: true });
    const greedy = fleet('nimmt alles', { centres: true, minLift: 20, lands: true });
    expect(skilled.points).toBeGreaterThan(casual.points * 1.15);
    expect(skilled.seconds).toBeGreaterThan(150);
    expect(skilled.maxSeconds).toBeLessThan(330);
    expect(greedy.km).toBeGreaterThan(0);
  });
});
