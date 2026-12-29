import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/config/levels';
import { PLANES } from '../src/config/planes';
import { Game } from '../src/core/game';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { heldControls } from '../src/input/input';
import { flightKeyAct } from '../src/ui/keys';
import { Guide } from '../src/school/steps';

describe('Flugtasten zwischen zwei Bildern', () => {
  it('erkennt einen bereits losgelassenen Pfeil als Kreisverstellung, aber nicht als gehaltenen Knüppel', () => {
    const game = new Game(123, 'cumulus', LEVELS.pilot.rules);
    game.startInAir(0, 1000, 0);
    const guide = new Guide([{ say: 'Enger', wait: 'key', key: 'up' }], game);
    const tap = { ...NO_CONTROLS, nudge: -1 as const, exit: true };
    expect(guide.admit(tap)).toBeNull();
    game.step({ ...NO_CONTROLS, action: true });
    expect(guide.admit(tap)).toBe(tap);
    game.step(tap);
    expect(game.state.circle?.width).toBe(-1);
  });
  it.each([1, 2, 4, 12])('löst jeden Befehl bei %i Physikschritten nur einmal aus', (steps) => {
    const game = new Game(123, 'cumulus', LEVELS.pro.rules, undefined, PLANES.asg29, true);
    game.startInAir(0, 1300, 0);
    const frame = (first: Partial<Controls>) => {
      let controls = { ...NO_CONTROLS, ...first };
      for (let i = 0; i < steps; i++) {
        game.step(controls);
        controls = heldControls(controls);
      }
    };
    frame({ action: true, dump: true, flap: true });
    expect(game.state.glider.flap).toBe(1);
    expect(game.state.glider.dumping).toBe(true);
    frame({ side: true, nudge: -1 });
    expect(game.state.circle?.side).toBe(-1);
    frame({ nudge: 1 });
    expect(game.state.circle?.width).toBe(0);
    frame({ exit: true });
    frame({ side: true });
    expect(game.state.glider.laneTarget).toBe(1);
  });

  it('hält nur Knüppel und Bremsklappen', () => {
    expect(heldControls({ stick: -1, brakes: true, action: true, exit: true, dump: true, side: true, nudge: 1, flap: true }))
      .toEqual({ stick: -1, brakes: true, action: false, exit: false });
  });

  it('erklärt die Leertaste und Q passend zur Flugphase', () => {
    const game = new Game(123, 'cumulus', LEVELS.pro.rules);
    const act = (key: 'action' | 'side') => flightKeyAct(key, game.rules, game.state);
    game.start();
    expect(act('action')).toBe('ausklinken');
    expect(act('side')).toBe('');
    for (let i = 0; i < 600 && game.state.phase === 'launch'; i++) game.step(NO_CONTROLS);
    expect(act('action')).toBe('kreisen');
    expect(act('side')).toBe('Reihe wechseln');
    game.step({ ...NO_CONTROLS, action: true });
    expect(act('action')).toBe('zentrieren');
    expect(act('side')).toBe('andersherum');
  });
});
