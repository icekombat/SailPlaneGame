import type { Thermal } from '../air/air';
import { REGIONS } from '../config/regions';
import { CALM } from '../config/rules';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { NO_CONTROLS } from '../core/state';
import { wantedFlap } from '../flight/flaps';
import { above, circling, climbed, CLIMB, only, START, told, type FlightLesson } from './lesson';

const R = TUNING.circle.radius;
const bart = (id: number, x: number): Thermal => ({ id, x, z: R, strength: 140, radius: 170, period: 1e9, offset: 0.4 });

export const FIRST_UP = bart(1, 1800);
export const SECOND = bart(2, 4600);
const HALF = 720;

function setThermals({ air, state }: Game): void {
  air.thermalsBetween = (from, to, lane = 0) => (lane ? [] : [FIRST_UP, SECOND].filter((t) => t.x >= from && t.x <= to));
  air.core = (t) => ({ x: state.circle && Math.abs(state.circle.cx - t.x) < 300 ? state.circle.cx : t.x, z: t.z });
}

const height = ({ state: { glider: g }, world }: Game) => g.alt - world.heightAt(g.x);
const under = (game: Game, t: Thermal) => game.state.phase === 'flying' && game.state.glider.x > t.x - 40 && game.state.glider.x < t.x + 200;
const flap = (game: Game) => game.state.glider.flap ?? 0;

/** Die Wölbklappe folgt dem Tempo: unten zum Kreisen, oben zum schnellen Flug. */
export const klappen: FlightLesson = {
  ...told('klappen'),
  keys: ['up', 'down', 'action', 'exit', 'flap'],
  pace: 0.7,
  plane: { id: 'asw27' },
  rules: { ...CALM, flaps: true },
  weather: 'cumulus',
  seed: 7,
  region: { ...only(REGIONS.heide, 'streets'), streets: 0, gaps: 0, base: 1.3 },
  style: 'own',
  time: 0,
  start: (game) => {
    setThermals(game);
    return above(game, 0, START);
  },
  steps: [
    { say: 'Dieses Flugzeug hat Wölbklappen. Sie ändern die Flügelform etwas.', spot: 'flaps', wait: 'ok', when: (game) => game.state.glider.x > 300 },
    { say: 'Drück {action} und kreise.', key: 'action', spot: 'vario', wait: 'key', wrong: 'Fast! Diesmal brauchst du {action}.', when: (game) => under(game, FIRST_UP) },
    { say: 'Zum Kreisen passt die Stellung Kreisen. Drück {flap}.', key: 'flap', spot: 'flaps', wait: 'key', wrong: 'Fast! Diesmal brauchst du {flap}.', when: (game) => (game.state.circle?.time ?? 0) > 0.6 },
    { say: 'So sinkst du etwas weniger. Steig erst einmal hoch.', spot: 'alt', until: (game) => height(game) > HALF },
    { say: 'Gut! Mit {exit} fliegst du weiter.', key: 'exit', wait: 'key', wrong: 'Fast! Zum Weiterfliegen brauchst du {exit}.' },
    { say: 'Jetzt geht es schnell weiter. Drück {flap}: Stellung Schnell.', key: 'flap', spot: 'flaps', wait: 'key', wrong: 'Fast! Diesmal brauchst du {flap}.', when: (game) => game.state.phase === 'flying' && game.state.glider.x > FIRST_UP.x + 150 },
    { say: 'Halte {down} bis zur nächsten Wolke.', key: 'down', spot: 'speed', wait: 'key', wrong: 'Fast! Diesmal brauchst du {down}.', when: (game) => game.state.glider.x > FIRST_UP.x + 300 },
    { say: 'Schau auf die Fahrt: Das passt zur Stellung Schnell.', spot: 'speed', until: (game) => game.state.glider.x > SECOND.x - 500, student: () => ({ stick: -1 }) },
    { say: 'Gleich kreist du wieder. Stell mit {flap} auf Gleiten.', key: 'flap', spot: 'flaps', wait: 'key', wrong: 'Fast! Diesmal brauchst du {flap}.' },
  ],
  progress: (game) => climbed(game, START, CLIMB),
  end: () => SECOND.x + 900,
  longest: 100,
  pilot: (game) => {
    const s = game.state;
    // Nach dem Ausleiten nicht gleich wieder in denselben Aufwind eindrehen.
    let target = s.glider.x > FIRST_UP.x + 250 ? SECOND : FIRST_UP;
    return () => {
      const c = { ...NO_CONTROLS };
      if (s.phase === 'flying') {
        c.action = under(game, target);
        if (s.glider.x > FIRST_UP.x + 250 && s.glider.x < SECOND.x - 500) c.stick = -1;
      } else if (s.phase === 'circling') {
        c.exit = s.circle!.cx < FIRST_UP.x + 250 && height(game) > HALF;
        if (c.exit) target = SECOND;
      }
      if (s.phase !== 'launch' && flap(game) !== wantedFlap(s.glider, s.phase === 'circling')) c.flap = true;
      return c;
    };
  },
  failures: {
    past: 'Du bist an den Wolken vorbei. Kreise, sobald es steigt.',
    ground: 'Unten angekommen! Kreise unter den Wolken.',
    late: 'Das hat lange gedauert. Kreise unter den Wolken.',
  },
  coach: (game, action) => {
    const want = wantedFlap(game.state.glider, game.state.phase === 'circling');
    if (flap(game) !== want) return `{flap}: stell die Wölbklappe auf ${want > 0 ? 'Kreisen' : want < 0 ? 'Schnell' : 'Gleiten'}`;
    const kreisen = circling(game, action);
    if (kreisen) return kreisen;
    return game.state.glider.reading > 15 ? `Es steigt! ${action}: kreisen` : 'Flieg bis unter die nächste Wolke';
  },
};
