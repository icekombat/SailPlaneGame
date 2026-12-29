import type { Thermal } from '../air/air';
import { REGIONS } from '../config/regions';
import { CALM } from '../config/rules';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { NO_CONTROLS } from '../core/state';
import { above, circling, climbed, CLIMB, only, START, told, type FlightLesson } from './lesson';

const R = TUNING.circle.radius;
const bart = (id: number, x: number, z: number): Thermal => ({ id, x, z, strength: 130, radius: 115, period: 1e9, offset: 0.4 });

/** Der erste sitzt auf der anderen Seite der Flugbahn, der zweite wie gewohnt. */
export const RIGHT = bart(1, 1800, -R);
export const LEFT = bart(2, 4200, R);
const HALF = 800;

/** In Flugrichtung liegt die Mitte immer unter dem Kreis: Hier geht es nur um die Seite. */
function setThermals({ air, state }: Game): void {
  air.thermalsBetween = (from, to, lane = 0) => (lane ? [] : [RIGHT, LEFT].filter((t) => t.x >= from && t.x <= to));
  air.core = (t) => ({ x: state.circle && Math.abs(state.circle.cx - t.x) < 300 ? state.circle.cx : t.x, z: t.z });
}

const height = ({ state: { glider: g }, world }: Game) => g.alt - world.heightAt(g.x);
const circlingAt = (game: Game, t: Thermal) => game.state.phase === 'circling' && Math.abs(game.state.circle!.cx - t.x) < 300;
const under = (game: Game, t: Thermal) => game.state.phase === 'flying' && game.state.glider.x > t.x - 40 && game.state.glider.x < t.x + 200;
/** Dreht der Kreis zu diesem Bart richtig herum? */
const rightWay = (game: Game, t: Thermal) => (game.state.circle!.side ?? 1) === (t.z < 0 ? -1 : 1);

/** Der Ton verrät schon in der ersten halben Runde, ob die Seite stimmt. */
export const seite: FlightLesson = {
  ...told('seite'),
  keys: ['action', 'exit', 'side'],
  pace: 0.7,
  rules: { ...CALM, turns: true },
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
    { say: 'Du kreist immer linksherum. Manchmal steigt es aber auf der anderen Seite.', wait: 'ok', when: (game) => game.state.glider.x > 500 },
    { say: 'Drück {action} und achte auf das Vario.', key: 'action', spot: 'vario', wait: 'key', wrong: 'Fast! Diesmal brauchst du {action}.', when: (game) => under(game, RIGHT) },
    {
      say: 'Zeiger und Ton fallen auf dieser Seite. Drück {side}.', key: 'side', spot: 'vario', wait: 'key', wrong: 'Fast! Diesmal brauchst du {side}.',
      when: (game) => (game.state.circle?.time ?? 0) > 1.2,
    },
    { say: 'Jetzt steigt es wieder. Bleib im Kreis.', spot: 'vario', until: (game) => height(game) > HALF },
    { say: 'Gut! Mit {exit} fliegst du weiter.', key: 'exit', wait: 'key', wrong: 'Fast! Zum Weiterfliegen brauchst du {exit}.' },
    { say: 'Bei der nächsten Wolke entscheidest du selbst.', wait: 'ok', when: (game) => game.state.glider.x > LEFT.x - 900 },
  ],
  progress: (game) => climbed(game, START, CLIMB),
  end: () => LEFT.x + 900,
  longest: 90,
  pilot: (game) => {
    const s = game.state;
    let target = s.glider.x < RIGHT.x + 200 ? RIGHT : LEFT;
    return () => {
      const c = { ...NO_CONTROLS };
      if (s.phase === 'flying') c.action = under(game, target);
      else if (s.phase === 'circling') {
        const first = circlingAt(game, RIGHT);
        if (s.circle!.time > 1.2 && !rightWay(game, first ? RIGHT : LEFT)) c.side = true;
        c.exit = first && height(game) > HALF;
        if (c.exit) target = LEFT;
      }
      return c;
    };
  },
  failures: {
    past: 'Du bist an den Wolken vorbei. Kreise, sobald es steigt.',
    ground: 'Unten angekommen! Fällt der Zeiger im Kreis, dreh andersherum.',
    late: 'Das hat lange gedauert. Fällt der Zeiger, dreh andersherum.',
  },
  coach: (game, action) => {
    const g = game.state.glider;
    for (const t of [RIGHT, LEFT])
      if (circlingAt(game, t)) {
        if (game.state.circle!.time < 1.2) return 'Du kreist. Steigt der Zeiger oder fällt er?';
        return rightWay(game, t) ? 'So ist es richtig. Bleib im Kreis' : 'Der Zeiger fällt. Mit {side} drehst du andersherum';
      }
    const kreisen = circling(game, action);
    if (kreisen) return kreisen;
    return g.reading > 15 ? `Es steigt! ${action}: kreisen` : 'Flieg bis unter die nächste Wolke';
  },
};
