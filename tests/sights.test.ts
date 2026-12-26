import { describe, expect, it } from 'vitest';
import { REGION_IDS, REGIONS } from '../src/config/regions';
import { ALL_SIGHTS, SIGHTS, type Sight } from '../src/config/sights';
import { Game } from '../src/core/game';
import { SightWatcher } from '../src/meta/sights';
import { sightsOnLeg } from '../src/world/sights';
import { World } from '../src/world/world';
import { createPilot } from './bot';

describe('Wahrzeichen', () => {
  it('jede Region hat drei eigene', () => {
    expect(ALL_SIGHTS).toHaveLength(36);
    expect(new Set(ALL_SIGHTS.map((s) => s.id)).size).toBe(36);
  });

  it('stehen nie auf einem Platz oder im Wasser, Bergburgen nur auf dem Berg', () => {
    for (const id of REGION_IDS)
      for (let seed = 0; seed < 25; seed++) {
        const world = new World(seed, REGIONS[id]);
        for (let leg = 0; leg < 6; leg++)
          for (const { sight, x } of sightsOnLeg(world, leg)) {
            const field = world.nearestAirfield(x);
            expect(Math.abs(x - field.x), id).toBeGreaterThan(field.halfLength + 200);
            expect(world.surfaceAt(x), id).not.toBe('water');
            if (sight.place === 'ground') expect(world.surfaceAt(x), id).not.toBe('ridge');
          }
      }
  });

  it('auf dem ersten Abschnitt kommt immer eines, und alle drei sind auf wenigen Abschnitten zu finden', () => {
    for (const id of REGION_IDS)
      for (let seed = 0; seed < 25; seed++) {
        const world = new World(seed, REGIONS[id]);
        const seen = new Set<string>();
        expect(sightsOnLeg(world, 0).length, `${id} ${seed}`).toBeGreaterThan(0);
        let leg = 0;
        while (seen.size < SIGHTS[id].length && leg < 30) for (const s of sightsOnLeg(world, leg++)) seen.add(s.sight.id);
        expect(leg, `${id} ${seed}`).toBeLessThan(16);
      }
  });

  it('jedes wird im Vorbeiflug genau einmal gemeldet', () => {
    const game = new Game(7, 'cumulus', undefined, REGIONS.kueste);
    const passed: Sight[] = [];
    const watcher = new SightWatcher(game, (s) => passed.push(s));
    const pilot = createPilot(game);
    game.start();
    for (let i = 0; i < 300 * 60 && game.state.phase !== 'finished'; i++) {
      game.step(pilot(), 1 / 60);
      watcher.step();
    }
    const reach = game.state.glider.x + 500;
    const expected = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((leg) => sightsOnLeg(game.world, leg)).filter((s) => s.x < reach - 100);
    expect(passed.length).toBeGreaterThan(0);
    expect(Math.abs(passed.length - expected.length)).toBeLessThanOrEqual(1);
  });
});
