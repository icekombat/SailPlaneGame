import { PLANES } from '../config/planes';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { NO_CONTROLS } from '../core/state';
import { polarSink } from '../flight/flight';
import { CLIMB, GLIDE, performanceOf, SPEED } from '../flight/polar';
import type { Mark } from './marks';
import { above, aloneSince, calm, told, type FlightLesson } from './lesson';

/** Schöne Polare: Bei ihr unterscheiden sich die drei Tempos deutlich. */
const PLANE = PLANES.ls4;
const START_HEIGHT = 1800;
/** So lange hat man allein für den Ring */
const LONGEST = 60;
const LOWEST = 40;
/** Darunter reicht es während der Ansagen nicht mehr für den Ring. Dann lieber gleich noch einmal. */
const SPARE = 650;
/** So weit hinter dem Start allein hängt der Ring. Langsam kommt man dort über 100 m tiefer an, schnell 370 m. */
export const RING_AHEAD = 12000;
export const RING_RADIUS = 70;
/** So tief unter der Ringmitte zählt es noch */
export const CATCH = 40;

export const SLOW = 0;
export const FAST = 1;
export const MIDDLE = 2;
/** Fahrtbereiche in km/h. Voll gezogen, voll gedrückt und losgelassen landet man von selbst darin. */
export const RANGES = [
  { name: 'langsam', from: 60, to: 76, hold: 1.5 },
  { name: 'schnell', from: 155, to: 200, hold: 1.5 },
  { name: 'dazwischen', from: 93, to: 112, hold: 2 },
] as const;

/** Eine Fahrt in km/h und das Sinken dazu in m/s */
export interface Point {
  speed: number;
  sink: number;
}
/** So viele Kilometer reichen 1.000 m Höhe in ruhiger Luft. */
export const kilometres = (p: Point) => p.speed / 3.6 / p.sink;

export const sinkAt = (game: Game, speed: number) => polarSink(speed * SPEED, 0, performanceOf(game.state.glider)) / CLIMB;
export const speedOf = (game: Game) => game.state.glider.speed / SPEED;

interface Run {
  /** Die gesteckten Fähnchen, in der Reihenfolge von RANGES */
  points: Point[];
  /** Sekunden, die das nächste Tempo schon gehalten ist */
  held: number;
  /** Was statt der Seitenansicht zu sehen ist: 0 nichts, 1 die Kurve, 2 dazu die Linie fürs Weiteste */
  chart: 0 | 1 | 2;
  /** Bis hierhin ist gezählt */
  time: number;
  /** Der Ring für den Flug allein und wo er begann */
  ring: { x: number; alt: number; from: { x: number; alt: number } } | null;
}
const runs = new WeakMap<Game, Run>();

const plant = (game: Game, run: Run, speed: number) => {
  run.points.push({ speed, sink: sinkAt(game, speed) });
  run.held = 0;
};

/** Bringt die Übung auf den Stand des Spiels. Mehrmals im selben Augenblick gefragt, zählt sie nur einmal. */
export function runOf(game: Game): Run {
  const { time, phase, glider: g } = game.state;
  let run = runs.get(game);
  if (!run) runs.set(game, (run = { points: [], held: 0, chart: 0, time, ring: null }));
  const passed = time - run.time;
  run.time = time;
  const range = RANGES[run.points.length];
  if (range) {
    const speed = speedOf(game);
    // Wer kurz herausrutscht, macht danach einfach weiter.
    if (phase === 'flying' && speed >= range.from && speed <= range.to) run.held += passed;
    if (run.held >= range.hold) plant(game, run, speed);
  } else if (!run.ring && aloneSince(game) !== null) {
    const drop = RING_AHEAD / (PLANE.polar.glide * GLIDE);
    run.ring = { x: g.x + RING_AHEAD, alt: g.alt - drop, from: { x: g.x, alt: g.alt } };
    run.chart = 0;
  }
  return run;
}

/** Schaltet beim Beginn eines Schritts um, was die Anzeige zeigt. */
const show = (chart: 1 | 2) => (game: Game) => {
  runOf(game).chart = chart;
  return true;
};

/** Fehlt nach dem Loslassen noch das dritte Fähnchen, steckt der Lehrer es selbst. */
function finishFlags(game: Game): void {
  const run = runOf(game);
  while (run.points.length < RANGES.length) plant(game, run, PLANE.polar.glideSpeed);
}

/** So hoch kommt man beim Ring an, wenn man so weiterfliegt. Überschüssige Fahrt zählt als Höhe mit. */
export function atRing(game: Game, speed = speedOf(game)): number {
  const { glider: g } = game.state;
  const { ring } = runOf(game);
  if (!ring) return 0;
  const spare = Math.max(0, g.speed ** 2 - performanceOf(g).bestSpeed ** 2) / (2 * TUNING.flight.gravity);
  return g.alt + spare * 0.8 - (Math.max(0, ring.x - g.x) * sinkAt(game, speed)) / (speed / 3.6) / GLIDE;
}

const flags = (n: number) => (game: Game) => runOf(game).points.length >= n;

function coach(game: Game): string {
  const { points, ring } = runOf(game);
  const speed = speedOf(game);
  if (!ring) {
    if (points.length === SLOW) return 'Langsam fliegen: {up} halten, bis das Fähnchen steckt';
    if (points.length === FAST) return 'Jetzt schnell: {down} halten, bis das Fähnchen steckt';
    return 'Jetzt loslassen und auf die gelbe Linie schauen';
  }
  if (atRing(game, PLANE.polar.glideSpeed) < ring.alt - CATCH) return 'Zum Ring reicht es nicht mehr. Gleich versuchst du es noch mal';
  if (speed < RANGES[MIDDLE].from) return 'Zu langsam: So kommst du nicht weit. Lass los';
  if (speed > RANGES[MIDDLE].to + 8) return 'Zu schnell: Das frisst deine Höhe. Lass los';
  return 'Genau so! Nichts drücken, bis du durch den Ring bist';
}

/** Die richtige Fahrt */
export const speed: FlightLesson = {
  ...told('speed'),
  keys: ['up', 'down'],
  steps: [
    { say: 'Die gelbe Linie zeigt, wo du unten ankommst. Wir probieren drei Tempos.', spot: 'live', wait: 'ok' },
    { say: 'Flieg langsam: Halte {up}. Wo endet die Linie jetzt?', key: 'up', spot: 'live', wait: 'key', keepPressed: true, wrong: 'Halte {up} gedrückt, bis das erste Fähnchen steckt.', until: flags(1) },
    { say: 'Das Fähnchen steckt! Jetzt schnell: Halte {down}.', key: 'down', spot: 'live', wait: 'key', keepPressed: true, wrong: 'Lass {up} los. Halte {down}, bis das zweite Fähnchen steckt.', until: flags(2) },
    {
      say: 'Und jetzt lass einfach los. Schau auf die Linie.',
      spot: 'live',
      // Wer weiter drückt, verliert viel Höhe. Deshalb wartet der Lehrer nicht ewig.
      until: (game, s) => {
        if (s > 6) finishFlags(game);
        return flags(3)(game);
      },
    },
    {
      say: 'Womit kommst du am weitesten?',
      spot: 'live',
      wait: 'answer',
      options: ['Langsam', 'Schnell', 'Dazwischen'],
      right: MIDDLE,
      wrong: 'Schau auf die Fähnchen: Welches steckt am weitesten weg?',
    },
    // Erst jetzt, nach dem Erlebnis, werden aus den drei Fähnchen Punkte einer Kurve.
    { say: 'Richtig! Das ist deine Kurve: Du hast sie selbst erflogen.', spot: 'live', until: (_, s) => s > 6, when: show(1) },
    { say: 'Wo der gelbe Strich sie streift, kommst du am weitesten. Flieg so durch den Ring!', spot: 'live', wait: 'ok', when: show(2) },
  ],
  success: 'Du bist durch den Ring geglitten. Die Kurve dazu hast du selbst erflogen.',
  weather: 'blue',
  seed: 6,
  region: calm(REGIONS.seen),
  plane: { id: PLANE.id },
  style: 'own',
  pilot: (game) => () => ({ ...NO_CONTROLS, stick: [1, -1, 0, 0][runOf(game).points.length] }),
  marks: (game): readonly Mark[] => {
    const { ring } = runOf(game);
    if (!ring) return [];
    return [
      { kind: 'ring', x: ring.x, alt: ring.alt, radius: RING_RADIUS, state: 'next' },
      { kind: 'arrow', x: ring.x, alt: ring.alt + RING_RADIUS, text: 'Ziel' },
    ];
  },
  time: 0,
  start: (game) => above(game, 1500, START_HEIGHT),
  // Die erste Hälfte sind die Fähnchen, die zweite ist der Weg zum Ring.
  progress: (game) => {
    const { points, ring } = runOf(game);
    const way = ring ? clamp((game.state.glider.x - ring.from.x) / RING_AHEAD, 0, 1) : 0;
    return (points.length / RANGES.length + way) / 2;
  },
  end: () => Infinity,
  judge: (game) => {
    const { phase, glider: g, time } = game.state;
    const { ring } = runOf(game);
    const height = g.alt - game.world.heightAt(g.x);
    if (phase === 'rollout' || phase === 'finished' || height < (aloneSince(game) === null ? SPARE : LOWEST)) return 'ground';
    if (ring && g.x >= ring.x) return g.alt >= ring.alt - CATCH ? 'done' : 'low';
    const since = aloneSince(game);
    return since !== null && time - since > LONGEST ? 'late' : null;
  },
  failures: {
    low: 'Du warst unter dem Ring. Lass diesmal alles los, dann passt dein Tempo.',
    ground: 'Deine Höhe ist aufgebraucht. Drück nur, solange der Lehrer es sagt.',
    late: 'Das hat zu lange gedauert. Lass los und gleite durch den Ring.',
  },
  coach,
};
