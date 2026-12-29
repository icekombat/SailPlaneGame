import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { above, climbed, CLIMB, only, told, type FlightLesson } from './lesson';
import { column, offset, setLifts, type Lifts } from './sink';

export const CIRCLE: Lifts = { first: 1500, gap: 2200, z: 340, strength: 150, radius: 260 };
/** Halbe Breite der Säule: bis hierhin steigt man geradeaus. */
export const HALF = 420;
const FROM = 580;
/** Etwas mehr als das Ziel, damit das Losfliegen nicht darunter führt */
const TOP = CLIMB + 10;
/** So weit vor der Mitte hält der Lehrer an. */
const PRESS = 190;

const agl = ({ state: { glider: g }, world }: Game) => g.alt - world.heightAt(g.x);

/** Vor der Stelle des ersten Halts wirkt Kreisen noch nicht: Wer zu früh drückt, käme sonst nie in den Aufwind. */
function holdCircle(game: Game): void {
  const step = game.step.bind(game);
  game.step = (controls, dt) =>
    step(controls.action && game.state.phase === 'flying' && game.state.glider.x < CIRCLE.first - PRESS ? { ...controls, action: false } : controls, dt);
}

const lastReading = new WeakMap<Game, number>();

/** Der höchste Ton der Runde ist gerade vorbei, um höchstens einen Rechenschritt. */
export function atTop(game: Game): boolean {
  const { circle, glider: g } = game.state;
  const last = lastReading.get(game) ?? -Infinity;
  lastReading.set(game, g.reading);
  if (!circle || circle.cooldown > 0 || circle.time < TUNING.circle.period) return false;
  const known = circle.samples.filter((v): v is number => v !== null);
  const top = Math.max(...known);
  const range = top - Math.min(...known);
  // Liegt der Kreis schon fast richtig, ändert sich der Ton kaum. Dann reicht nach ein paar Runden jeder Gipfel.
  const clear = range > 15 || circle.time > 4 * TUNING.circle.period;
  return clear && g.reading < last && last >= top - 0.1 * range;
}

/** Wenn es steigt, bleib da und kreise. */
export const circle: FlightLesson = {
  ...told('circle'),
  keys: ['up', 'down', 'action', 'exit'],
  pace: 0.7,
  plane: { id: 'ask21' },
  weather: 'cumulus',
  seed: 7,
  region: { ...only(REGIONS.heide, 'streets'), streets: 0, gaps: 0, base: 1.3 },
  style: 'circle',
  time: 0,
  start: (game) => {
    setLifts(game, CIRCLE);
    holdCircle(game);
    return above(game, 0, FROM);
  },
  steps: [
    { say: 'Gleich steigt die Luft. Fliegst du geradeaus, bist du gleich wieder draußen.', wait: 'ok' },
    {
      say: 'Es steigt! Drück {action}, dann kreist du hier.', key: 'action', spot: 'vario', wait: 'key', wrong: 'Fast! Diesmal brauchst du {action}.',
      when: (game) => game.state.phase === 'flying' && offset(game, CIRCLE) >= -PRESS && offset(game, CIRCLE) < -PRESS + 60,
    },
    {
      say: 'Im Kreis ändert sich das Steigen. Achte auf den Ton oder die Zahl.', spot: 'vario',
      when: (game) => (game.state.circle?.time ?? 0) >= TUNING.circle.period,
      until: (game, seconds) => seconds > 2.5 || !game.state.circle,
    },
    {
      say: 'Der höchste Ton und das größte Plus zeigen das stärkste Steigen. Drück jetzt {action}, dann rückt dein Kreis dorthin.', key: 'action', spot: 'vario', wait: 'key',
      wrong: 'Fast! Diesmal brauchst du {action}.', when: atTop,
    },
    { say: 'Super, jetzt steigst du schneller. Mach das beim stärksten Steigen noch einmal.', until: (_, seconds) => seconds > 3.5 },
    {
      say: 'Hoch genug! Mit {exit} fliegst du weiter.', key: 'exit', spot: 'alt', wait: 'key', wrong: 'Fast! Zum Weiterfliegen brauchst du {exit}.',
      when: (game) => agl(game) >= TOP,
    },
  ],
  marks: (game) => {
    const { circle: round, glider: g } = game.state;
    // Beim Kreisen verblasst die Säule nach und nach, dann führt nur noch der Ton.
    const lift = round ? Math.max(0.4, 1 - Math.max(0, round.time - 4) / 10) : 1;
    return game.air.thermalsBetween(g.x - 1500, g.x + 3500).map((t) => column(game, t.x, HALF, lift));
  },
  progress: (game) => climbed(game, FROM, CLIMB),
  // Drei Säulen weit darf man es versuchen.
  end: () => CIRCLE.first + 2 * CIRCLE.gap + 900,
  longest: 90,
  failures: {
    past: 'Du bist an den Säulen vorbei. Drück {action}, sobald es steigt.',
    ground: 'Unten angekommen! Kreise dort, wo das Vario ein Plus zeigt.',
    late: 'Das hat lange gedauert. Tipp {action} beim stärksten Steigen.',
  },
  coach: (game, action) => {
    const { circle: round, phase, glider: g } = game.state;
    if (phase === 'circling' && round) {
      const known = round.samples.filter((v): v is number => v !== null);
      if (round.time > TUNING.circle.period && Math.max(...known) < 0) return 'Hier steigt nichts: {exit} fliegt weiter';
      return `Beim stärksten Steigen ${action}. Dein Kreis rückt dorthin`;
    }
    if (g.reading > 20) return `Es steigt! ${action}: kreisen`;
    const off = offset(game, CIRCLE);
    return off > 0 ? 'Vorbei, macht nichts! Vorn steht die nächste Säule' : 'Flieg geradeaus, gleich steigt die Luft';
  },
};
