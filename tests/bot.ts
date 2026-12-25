import { cloudBase } from '../src/air/day';
import { releaseQuality } from '../src/flight/launch';
import { arrivalHeight } from '../src/flight/flight';
import { Game } from '../src/core/game';
import type { Controls } from '../src/core/state';

export interface BotOptions {
  /** Zentriert nach dem stärksten Ton des letzten Kreises */
  centres: boolean;
  /** Dreht auch bei schwachem Steigen ein */
  minLift: number;
  /** Landet, sobald der nächste Platz sonst nicht mehr sicher ist */
  lands: boolean;
}

/** Fliegt eine Runde. Nutzt nur, was auch ein Spieler sieht und hört. */
export function flyBot(seed: number, opts: BotOptions, dt = 1 / 60) {
  const game = new Game(seed);
  const s = game.state;
  const stats = { circles: 0, circleTime: 0, climbed: 0 };
  let entryAlt = 0;
  let lastLift = 0;
  let ignoreUntil = 0;
  game.events.on('circleStart', () => { stats.circles++; entryAlt = s.glider.alt; });
  game.events.on('circleEnd', () => { stats.climbed += s.glider.alt - entryAlt; });
  game.start();

  for (let i = 0; i < 600 / dt && s.phase !== 'finished'; i++) {
    const g = s.glider;
    const c: Controls = { stick: 0, brakes: false, action: false, exit: false };
    if (s.phase === 'launch') {
      c.action = releaseQuality(s.launchAngle) > 0.9;
    } else if (s.phase === 'flying') {
      const base = cloudBase(s.hour);
      const ground = game.world.heightAt(g.x);
      const low = g.alt - ground < 350;
      const falling = g.lift < lastLift;
      if (g.lift > opts.minLift * (low ? 0.6 : 1) && falling && g.alt < base - 300 && s.time > ignoreUntil) {
        c.action = true;
      } else if (opts.lands) {
        const next = game.world.nextAirfield(g.x);
        const after = game.world.airfield(next.index + 1);
        const canSkip = s.hour < 18.3 && g.alt > 450;
        const reachable = arrivalHeight(g, after.x - g.x, 30) > 60;
        const distance = next.x - g.x;
        if (next.index > 0 && !canSkip && !reachable && distance < (g.alt - 30) * 2.4) c.brakes = true;
        if (g.alt - ground < 45) c.stick = 1;
      }
      lastLift = g.lift;
    } else if (s.phase === 'circling') {
      stats.circleTime += dt;
      const circle = s.circle!;
      const known = circle.samples.filter((v): v is number => v !== null);
      const avg = known.reduce((a, b) => a + b, 0) / Math.max(1, known.length);
      if (circle.time > 2.2) {
        const top = Math.max(...known);
        const low = Math.min(...known);
        if (opts.centres && top - low > 25 && g.vario > top - (top - low) * 0.08) c.action = true;
        if (g.alt > cloudBase(s.hour) - 110 || avg < 15) {
          c.exit = true;
          ignoreUntil = s.time + 2.2;
        }
      }
    }
    game.step(c, dt);
  }
  return { game, result: s.result, time: s.time, ...stats };
}
