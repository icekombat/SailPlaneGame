import { REGIONS } from '../config/regions';
import { CALM } from '../config/rules';
import type { Game } from '../core/game';
import { NO_CONTROLS } from '../core/state';
import { performanceOf } from '../flight/polar';
import { buffet } from '../flight/stall';
import { above, aloneSince, calm, told, type FlightLesson } from './lesson';

/** So oft muss man allein rechtzeitig schneller werden. */
export const TIMES = 3;
/** Ab hier zeigt die Anzeige das Schütteln, und ab hier zählt es auch. Wer sofort reagiert, macht es richtig. */
export const NOTICE = 0.15;
/** Beim Vormachen hält der Lehrer hier an, noch klar vor dem Abriss. */
const WARNED = 0.45;
/** Ab diesem Anteil der ruhigen Fahrt ist man wieder schnell genug. */
const SAFE = 0.9;
/** Viel Platz nach unten */
const HEIGHT = 1500;
/** Tiefer soll hier niemand üben */
const LOWEST = 200;

const calmAgain = (game: Game) => {
  const g = game.state.glider;
  return g.stall <= 0 && g.slow <= 0 && g.speed >= performanceOf(g).bestSpeed * SAFE;
};

interface Tries {
  count: number;
  /** Es hat geschüttelt und die Strömung liegt noch an. */
  armed: boolean;
}
const tries = new WeakMap<Game, Tries>();

/** Zählt allein jedes Schütteln, aus dem man rechtzeitig herausfindet. Ein Abriss zählt nicht. */
export function triesOf(game: Game): Tries {
  let t = tries.get(game);
  if (!t) tries.set(game, (t = { count: 0, armed: false }));
  if (aloneSince(game) === null) return t;
  const g = game.state.glider;
  if (g.stall > 0) t.armed = false;
  else if (buffet(g) >= NOTICE) t.armed = true;
  else if (t.armed && calmAgain(game)) {
    t.armed = false;
    t.count++;
  }
  return t;
}

const LEFT = ['einmal', 'zweimal', 'dreimal'];

/** Zu langsam: Das Schütteln warnt, und wer nicht darauf hört, sackt kurz durch. */
export const langsam: FlightLesson = {
  ...told('langsam'),
  keys: ['up', 'down'],
  pace: 0.7,
  plane: { id: 'ask21' },
  rules: { ...CALM, stall: true },
  weather: 'cumulus',
  seed: 7,
  region: calm(REGIONS.heide),
  style: 'own',
  time: 0,
  start: (game) => above(game, 1500, HEIGHT),
  steps: [
    { say: 'Dein Flugzeug fliegt von allein ganz ruhig. Das ist der Normalfall.', spot: 'speed', wait: 'ok' },
    {
      say: 'Halte {up} gedrückt. Du wirst langsamer, bis etwas passiert.', key: 'up', spot: 'speed', wait: 'key', keepPressed: true,
      wrong: 'Halte {up} gedrückt, bis es schüttelt.', until: (game) => buffet(game.state.glider) >= WARNED,
    },
    {
      say: 'Es schüttelt: Das ist die Warnung! Drück {down}.', key: 'down', spot: 'live', wait: 'key',
      wrong: 'Fast! Lass {up} los und drück {down}.', until: calmAgain,
    },
    {
      say: 'Wieder ruhig! Jetzt mit Absicht: Halte {up}, auch wenn es schüttelt.', key: 'up', spot: 'live', wait: 'key', keepPressed: true,
      wrong: 'Keine Sorge, hier oben ist viel Platz. Halte {up} gedrückt.', until: (game) => game.state.glider.stall > 0,
    },
    {
      say: 'Die Nase fällt von selbst, das heißt Strömungsabriss. Lass {up} los.', spot: 'alt',
      until: (game, s) => s > 3 && calmAgain(game),
    },
    { say: 'Schon fliegt es wieder. Du hast nur etwas Höhe verloren.', spot: 'alt', wait: 'ok' },
    { say: 'Jetzt du: Lass es dreimal schütteln. Werde jedes Mal rechtzeitig schneller.', spot: 'live', wait: 'ok' },
  ],
  success: 'Du hast die Warnung jedes Mal gespürt und rechtzeitig reagiert.',
  progress: (game) => Math.min(1, triesOf(game).count / TIMES),
  end: () => Infinity,
  floor: (game) => game.world.heightAt(game.state.glider.x) + LOWEST,
  longest: 60,
  // Der Lehrer zieht bis zur Warnung, lässt die Nase herunter und wartet kurz.
  pilot: (game) => {
    let pushing = false;
    let rest = 0;
    return () => {
      const s = game.state;
      if (pushing) {
        if (calmAgain(game)) {
          pushing = false;
          rest = s.time + 1.5;
        }
        return { ...NO_CONTROLS, stick: pushing ? -1 : 0 };
      }
      if (s.time < rest) return NO_CONTROLS;
      pushing = buffet(s.glider) >= WARNED;
      return { ...NO_CONTROLS, stick: pushing ? -1 : 1 };
    };
  },
  failures: {
    low: 'Die Höhe ist aufgebraucht. Werde beim Schütteln gleich wieder schneller.',
    ground: 'Unten angekommen! Werde beim Schütteln gleich wieder schneller.',
    late: 'Das hat lange gedauert. Zieh, bis es schüttelt, dann drück {down}.',
  },
  coach: (game) => {
    const { count, armed } = triesOf(game);
    if (game.state.glider.stall > 0) return 'Abriss, der zählt nicht. Lass {up} los';
    if (armed) return 'Es schüttelt! Lass {up} los und drück {down}';
    return `Noch ${LEFT[Math.max(0, TIMES - count - 1)]}: {up} halten, bis es schüttelt`;
  },
};
