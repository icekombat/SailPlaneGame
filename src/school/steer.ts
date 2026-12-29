import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { NO_CONTROLS } from '../core/state';
import { stepFlight } from '../flight/flight';
import { performanceOf, SPEED } from '../flight/polar';
import { above, aloneSince, calm, told, type FlightLesson } from './lesson';

const kmh = (game: Game) => game.state.glider.speed / SPEED;
/** Großzügig: Der Ring ist kleiner gezeichnet, als er fängt. */
const RADIUS = 95;
const CATCH = 120;
export const RINGS = 3;
/** Abstand zum nächsten Ring */
const DOWN = 1500;
const UP = 850;
/** So viel Höhe muss der Schwung noch hergeben */
const SWING = 60;
/** Diesen Teil der Strecke darf man zögern */
const LATE = 0.15;

export interface Ring {
  x: number;
  alt: number;
  /** 1: hoch, -1: runter */
  dir: 1 | -1;
  hit: boolean | null;
}
interface Course {
  rings: Ring[];
  hits: number;
}
const courses = new WeakMap<Game, Course>();

/** Höhe an der Stelle `x`, wenn man nach kurzem Zögern durchgehend zieht (1), drückt (-1) oder loslässt (0) */
function altitudeAt(game: Game, x: number, stick: number): number {
  const g = { ...game.state.glider };
  const { bestSpeed } = performanceOf(g);
  const far = x - g.x;
  for (let t = 0; g.x < x && t < 20; t += TUNING.step) {
    stepFlight(g, { ...NO_CONTROLS, stick: t * bestSpeed < far * LATE ? 0 : stick }, 0, TUNING.step);
  }
  return g.alt;
}

/**
 * Der Ring liegt immer dort, wo man mit der gehaltenen Taste wirklich ankommt: erst tief, dann mit dem Schwung hoch.
 * Ist der Schwung schon weg, kommt noch einmal ein tiefer.
 */
function nextRing(game: Game, hits: number): Ring {
  const { x, alt } = game.state.glider;
  if (hits % 2 === 1) {
    const top = altitudeAt(game, x + UP, 1);
    if (top - alt > SWING) return { x: x + UP, alt: top, dir: 1, hit: null };
  }
  const at = x + DOWN;
  const idle = altitudeAt(game, at, 0);
  const pushed = altitudeAt(game, at, -1);
  return { x: at, alt: pushed + 0.2 * (idle - pushed), dir: -1, hit: null };
}

/** Ringe bis hierher. Wer einen verfehlt, bekommt einfach den nächsten. */
export function courseOf(game: Game): Course {
  let course = courses.get(game);
  if (!course) courses.set(game, (course = { rings: [], hits: 0 }));
  if (aloneSince(game) === null || course.hits >= RINGS) return course;
  const { glider: g } = game.state;
  const ring = course.rings.at(-1);
  if (ring && g.x < ring.x) return course;
  if (ring) {
    ring.hit = Math.abs(g.alt - ring.alt) < CATCH;
    if (ring.hit) course.hits++;
  }
  if (course.hits < RINGS) course.rings.push(nextRing(game, course.hits));
  return course;
}

/** Steuern: Nase runter, Nase hoch, loslassen. Mehr nicht. */
export const steer: FlightLesson = {
  ...told('steer'),
  keys: ['up', 'down'],
  pace: 0.6,
  plane: { id: 'ask21' },
  weather: 'cumulus',
  seed: 6,
  region: calm(REGIONS.heide),
  style: 'own',
  time: 0,
  start: (game) => above(game, 1500, 1900),
  steps: [
    { say: 'Willkommen an Bord! Ich sitze hinten, und das Flugzeug fliegt gerade von allein.', wait: 'ok' },
    { say: 'Hier siehst du dein Tempo. Segelflieger sagen „Fahrt“ dazu.', spot: 'speed', wait: 'ok' },
    { say: 'Halte {down} gedrückt. Die Nase geht runter, und du wirst schneller.', key: 'down', spot: 'speed', wait: 'key', keepPressed: true, wrong: 'Halte {down} gedrückt, bis ich „Lass los“ sage.', until: (game, s) => s > 1 && kmh(game) > 135 },
    { say: 'Prima! Lass los, dann wird das Flugzeug von selbst wieder ruhig.', spot: 'speed', until: (game, s) => s > 1.2 && kmh(game) < 108 },
    { say: 'Jetzt {up} halten. Die Nase geht hoch, und du wirst langsamer.', key: 'up', spot: 'speed', wait: 'key', keepPressed: true, wrong: 'Halte {up} gedrückt, bis ich „Loslassen“ sage.', until: (game, s) => s > 1 && kmh(game) < 72 },
    { say: 'Genau so. Loslassen genügt, und es fliegt wieder von allein.', until: (game, s) => s > 1.2 && kmh(game) > 80 },
    { say: 'Jetzt kommen Ringe! Für tiefe hältst du {down}, für hohe {up}.', wait: 'ok' },
  ],
  marks: (game) => {
    const { rings } = courseOf(game);
    return rings.map(({ x, alt, hit }) => ({ kind: 'ring', x, alt, radius: RADIUS, state: hit === null ? 'next' : hit ? 'hit' : 'missed' }));
  },
  progress: (game) => courseOf(game).hits / RINGS,
  end: () => Infinity,
  longest: 60,
  failures: {
    ground: 'Unten angekommen! Nach einem tiefen Ring kommt ein hoher: Halte dann {up}.',
    late: 'Das hat etwas lange gedauert. Nimm den nächsten Ring gleich, sobald du ihn siehst.',
  },
  coach: (game) => {
    const { rings } = courseOf(game);
    const ring = rings.at(-1);
    if (!ring || ring.hit !== null) return 'Lass los und schau, wie ruhig es von allein fliegt';
    // Eine Ansage je Ring, die bis zum Ring gilt. Alles andere verwirrt.
    if (rings.at(-2)?.hit === false && game.state.glider.x < rings.at(-2)!.x + 350) return 'Daneben, macht nichts! Da kommt schon der nächste';
    return ring.dir === -1 ? 'Der Ring liegt tief: {down} halten, bis du durch bist' : 'Der Ring liegt hoch: {up} halten, bis du durch bist';
  },
  pilot: (game) => () => {
    const ring = courseOf(game).rings.at(-1);
    if (!ring || ring.hit !== null) return NO_CONTROLS;
    return { ...NO_CONTROLS, stick: ring.dir };
  },
};
