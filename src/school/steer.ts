import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { NO_CONTROLS } from '../core/state';
import { performanceOf, SPEED } from '../flight/polar';
import { above, aloneSince, calm, told, type FlightLesson } from './lesson';

const kmh = (game: Game) => game.state.glider.speed / SPEED;
/** Großzügig: Der Ring ist kleiner gezeichnet, als er fängt. */
const RADIUS = 95;
const CATCH = 120;
export const RINGS = 3;

export interface Ring {
  x: number;
  alt: number;
  hit: boolean | null;
}
interface Course {
  rings: Ring[];
  hits: number;
}
const courses = new WeakMap<Game, Course>();

/** Abwechselnd ein tiefer Ring zum Beschleunigen und ein hoher, für den man den Schwung braucht */
function nextRing(game: Game, hits: number): Ring {
  const { glider: g } = game.state;
  const { bestSpeed } = performanceOf(g);
  if (hits % 2 === 0) return { x: g.x + 1900, alt: g.alt - 420, hit: null };
  const swing = Math.max(0, g.speed ** 2 - (0.9 * bestSpeed) ** 2) / (2 * TUNING.flight.gravity);
  return { x: g.x + 1250, alt: g.alt + 0.55 * swing, hit: null };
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
    { say: 'Halte {down} gedrückt. Die Nase geht runter, und du wirst schneller.', key: 'down', spot: 'speed', wait: 'key', wrong: 'Fast! Diesmal brauchst du {down}.', until: (game, s) => s > 1 && kmh(game) > 135 },
    { say: 'Prima! Lass los, dann wird das Flugzeug von selbst wieder ruhig.', spot: 'speed', until: (game, s) => s > 1.2 && kmh(game) < 108 },
    { say: 'Jetzt {up} halten. Die Nase geht hoch, und du wirst langsamer.', key: 'up', spot: 'speed', wait: 'key', wrong: 'Fast! Diesmal brauchst du {up}.', until: (game, s) => s > 1 && kmh(game) < 72 },
    { say: 'Genau so. Loslassen genügt, und es fliegt wieder von allein.', until: (game, s) => s > 1.2 && kmh(game) > 80 },
    { say: 'Jetzt du: Flieg durch die Ringe! Für den tiefen Ring geht die Nase runter.', wait: 'ok' },
  ],
  marks: (game) => {
    const { rings } = courseOf(game);
    return rings.map(({ x, alt, hit }) => ({ kind: 'ring', x, alt, radius: RADIUS, state: hit === null ? 'next' : hit ? 'hit' : 'missed' }));
  },
  progress: (game) => courseOf(game).hits / RINGS,
  end: () => Infinity,
  longest: 60,
  failures: {
    ground: 'Unten angekommen! Nase hoch und Nase runter kosten beide Höhe. Lass zwischendurch los.',
    late: 'Das hat etwas lange gedauert. Nimm den nächsten Ring gleich, sobald du ihn siehst.',
  },
  coach: (game) => {
    const { rings } = courseOf(game);
    const ring = rings.at(-1);
    if (!ring || ring.hit !== null) return 'Lass los und schau, wie ruhig es von allein fliegt';
    const { glider: g } = game.state;
    const ahead = ring.x - g.x;
    const there = g.alt + ahead * Math.tan(g.pitch);
    const missed = rings.at(-2)?.hit === false && ahead > 900 ? 'Daneben, macht nichts! ' : '';
    if (there > ring.alt + RADIUS * 0.7) return `${missed}Der Ring liegt tiefer: {down} halten`;
    if (there < ring.alt - RADIUS * 0.7) return `${missed}Der Ring liegt höher: {up} halten`;
    return `${missed}Das passt! Loslassen und hindurch`;
  },
  pilot: (game) => () => {
    const ring = courseOf(game).rings.at(-1);
    if (!ring || ring.hit !== null) return NO_CONTROLS;
    const { glider: g } = game.state;
    const slope = Math.atan2(ring.alt - g.alt, Math.max(60, ring.x - g.x));
    return { ...NO_CONTROLS, stick: clamp((slope - g.pitch) * 8, -1, 1) };
  },
};
