import type { Thermal } from '../air/air';
import { REGIONS } from '../config/regions';
import { CALM } from '../config/rules';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { NO_CONTROLS } from '../core/state';
import { above, circling, climbed, CLIMB, only, START, told, type FlightLesson } from './lesson';

const R = TUNING.circle.radius;
const bart = (id: number, x: number, strength: number, radius: number): Thermal =>
  ({ id, x, z: R, strength, radius, period: 1e9, offset: 0.4 });

/** Erst ein kräftiger, schmaler Bart, dann ein schwacher, breiter */
export const NARROW = bart(1, 1800, 200, 85);
export const BROAD = bart(2, 4200, 55, 240);
/** So hoch geht es im ersten, der Rest kommt aus dem zweiten */
const HALF = 800;

/** Die Mitte liegt immer unter dem Kreis: Hier geht es um die Weite, nicht ums Zentrieren. */
function setThermals({ air, state }: Game): void {
  air.thermalsBetween = (from, to, lane = 0) => (lane ? [] : [NARROW, BROAD].filter((t) => t.x >= from && t.x <= to));
  air.core = (t) => ({ x: state.circle && Math.abs(state.circle.cx - t.x) < 300 ? state.circle.cx : t.x, z: t.z });
}

const height = ({ state: { glider: g }, world }: Game) => g.alt - world.heightAt(g.x);
const circlingAt = (game: Game, t: Thermal) => game.state.phase === 'circling' && Math.abs(game.state.circle!.cx - t.x) < 300;
/** Geradeaus und so nah an der Mitte, dass sich das Einkreisen lohnt */
const under = (game: Game, t: Thermal) => game.state.phase === 'flying' && game.state.glider.x > t.x - 40 && game.state.glider.x < t.x + 200;

/** Eng, wo es kräftig und schmal steigt. Weit, wo es schwach und breit steigt. */
export const weite: FlightLesson = {
  ...told('weite'),
  keys: ['up', 'down', 'action', 'exit'],
  pace: 0.7,
  rules: { ...CALM, widths: true },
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
    { say: 'Unter dieser Wolke steigt es kräftig, aber nur ganz innen.', wait: 'ok', when: (game) => game.state.glider.x > 500 },
    { say: 'Drück {action} und kreise.', key: 'action', spot: 'vario', wait: 'key', wrong: 'Fast! Diesmal brauchst du {action}.', when: (game) => under(game, NARROW) },
    {
      say: 'Jetzt {up}: Der Kreis wird enger und bleibt innen.', key: 'up', spot: 'vario', wait: 'key', wrong: 'Fast! Diesmal brauchst du {up}.',
      when: (game) => (game.state.circle?.time ?? 0) > 2.2,
    },
    { say: 'Die Nadel steht höher, siehst du? Steig noch etwas.', spot: 'vario', until: (game) => height(game) > HALF },
    { say: 'Gut! Mit {exit} fliegst du weiter.', key: 'exit', wait: 'key', wrong: 'Fast! Zum Weiterfliegen brauchst du {exit}.' },
    { say: 'Die nächste Wolke ist breit. Sie trägt nur sanft.', wait: 'ok', when: (game) => game.state.glider.x > BROAD.x - 900 },
    { say: 'Und hier auch: Drück {action}.', key: 'action', spot: 'vario', wait: 'key', wrong: 'Fast! Diesmal brauchst du {action}.', when: (game) => under(game, BROAD) },
    {
      say: 'Jetzt {down}: Im weiten Kreis sinkst du weniger.', key: 'down', spot: 'vario', wait: 'key', wrong: 'Fast! Diesmal brauchst du {down}.',
      when: (game) => circlingAt(game, BROAD) && game.state.circle!.time > 2.2,
    },
  ],
  progress: (game) => climbed(game, START, CLIMB),
  end: () => BROAD.x + 900,
  longest: 90,
  pilot: (game) => {
    const s = game.state;
    // Beim Ausleiten liegt das Flugzeug oft noch mitten unter der ersten Wolke.
    let target = s.glider.x < NARROW.x + 200 ? NARROW : BROAD;
    return () => {
      const c = { ...NO_CONTROLS };
      if (s.phase === 'flying') {
        c.action = under(game, target);
      } else if (s.phase === 'circling') {
        const narrow = circlingAt(game, NARROW);
        const want = narrow ? -1 : 1;
        if (s.circle!.time > 2.2 && s.circle!.width !== want) c.nudge = want;
        c.exit = narrow && height(game) > HALF;
        if (c.exit) target = BROAD;
      }
      return c;
    };
  },
  failures: {
    past: 'Du bist an den Wolken vorbei. Kreise, sobald es steigt.',
    ground: 'Unten angekommen! Unter den Wolken steigt es. Kreise dort.',
    late: 'Das hat lange gedauert. Stell den Kreis passend ein.',
  },
  coach: (game, action) => {
    const g = game.state.glider;
    if (circlingAt(game, NARROW)) return (game.state.circle!.width ?? 0) < 0 ? 'So ist es richtig. {exit} fliegt weiter, wenn du willst' : 'Kräftig und schmal: {up} macht den Kreis enger';
    if (circlingAt(game, BROAD)) return (game.state.circle!.width ?? 0) > 0 ? 'So ist es richtig. Bleib im Kreis' : 'Schwach und breit: {down} macht den Kreis weiter';
    const kreisen = circling(game, action);
    if (kreisen) return kreisen;
    return g.reading > 15 ? `Es steigt! ${action}: kreisen` : 'Flieg bis unter die nächste Wolke';
  },
};
