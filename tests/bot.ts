import type { Plane } from '../src/config/planes';
import type { Region } from '../src/config/regions';
import { CALM, type Rules } from '../src/config/rules';
import { Game } from '../src/core/game';
import type { WeatherKind } from '../src/air/weather';
import { createPilot, type BotOptions } from '../src/race/pilot';

export { createPilot, SKILLED, type BotOptions } from '../src/race/pilot';

/** Fliegt eine Runde zu Ende. */
export function flyBot(seed: number, opts: BotOptions, weather?: WeatherKind, dt = 1 / 60, rules: Rules = CALM, region?: Region, plane?: Plane, wet = false) {
  const game = new Game(seed, weather, rules, region, plane, wet);
  const s = game.state;
  const pilot = createPilot(game, opts);
  game.air.plain = !!opts.plain;
  const stats = { circles: 0, circleTime: 0 };
  game.events.on('circleStart', () => stats.circles++);
  game.start();
  for (let i = 0; i < 600 / dt && s.phase !== 'finished'; i++) {
    if (s.phase === 'circling') stats.circleTime += dt;
    game.step(pilot(), dt);
  }
  return { game, result: s.result, time: s.time, ...stats };
}

/** Zum Ansehen im Browser: spult mit dem Testpiloten vor, bis die Bedingung gilt. */
export function fastForward(game: Game, until: (game: Game) => boolean, seconds = 300): string {
  const pilot = createPilot(game);
  for (let i = 0; i < seconds * 120 && game.state.phase !== 'finished' && !until(game); i++) game.step(pilot());
  const { phase, hour, glider } = game.state;
  return `${phase} ${hour.toFixed(2)} Uhr, x ${Math.round(glider.x)}, Höhe ${Math.round(glider.alt)}`;
}
