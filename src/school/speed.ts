import { PLANES } from '../config/planes';
import { REGIONS, type Region } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { NO_CONTROLS } from '../core/state';
import { polarSink } from '../flight/flight';
import { CLIMB, performanceOf, polarOf, SPEED } from '../flight/polar';
import { above, calm, type FlightLesson } from './lesson';

/** Schöne Polare, und alle drei Fahrten zeigen am Vario verschiedene Zahlen. */
const PLANE = PLANES.ls4;
const START_HEIGHT = 1100;
const LONGEST = 50;
/** Tiefer lohnt kein Versuch mehr, und der Schnellflug soll nicht am Boden enden. */
const LOWEST = 60;

/** Fahrtbereiche in km/h. Losgelassen, voll gezogen und voll gedrückt landet man von selbst darin. */
export const RANGES = [
  { name: 'langsam', from: 64, to: 84 },
  { name: 'mittel', from: 95, to: 110 },
  { name: 'schnell', from: 155, to: 200 },
] as const;
const MIDDLE = 1;
/** Erst alle drei der Reihe nach halten, dann die beste davon wiederfinden */
const STEPS = [{ range: 0, hold: 3 }, { range: MIDDLE, hold: 3 }, { range: 2, hold: 3 }, { range: MIDDLE, hold: 1.5 }] as const;
const WHOLE = STEPS.reduce((sum, s) => sum + s.hold, 0);

/** Eine Fahrt in km/h und das Sinken dazu in m/s, so wie Fahrtmesser und Vario sie zeigen */
export interface Point {
  speed: number;
  sink: number;
}
/** So lange und so weit reichen 1.000 m Höhe in ruhiger Luft, in echten Minuten und Kilometern. */
export const minutes = (p: Point) => 1000 / p.sink / 60;
export const kilometres = (p: Point) => p.speed / 3.6 / p.sink;

export const sinkAt = (game: Game, speed: number) => polarSink(speed * SPEED, 0, performanceOf(game.state.glider)) / CLIMB;

interface Run {
  step: number;
  /** Sekunden, die der laufende Schritt schon gehalten ist */
  held: number;
  /** Beginn des laufenden Schritts */
  since: number;
  /** Bis hierhin ist gezählt */
  time: number;
  /** Was bei jeder gehaltenen Fahrt herauskam */
  points: Point[];
}
const runs = new WeakMap<Game, Run>();

const speedOf = (game: Game) => game.state.glider.speed / SPEED;
/** Nur im sauberen Geradeausflug liegt das Flugzeug auf seiner Polare. */
export const clean = ({ state: { phase, glider: g } }: Game) => phase === 'flying' && g.brakes < 0.05;

/** Bringt die Übung auf den Stand des Spiels. Mehrmals im selben Augenblick gefragt, zählt sie nur einmal. */
export function runOf(game: Game): Run {
  const { time } = game.state;
  let run = runs.get(game);
  if (!run) runs.set(game, (run = { step: 0, held: 0, since: time, time, points: [] }));
  const passed = time - run.time;
  run.time = time;
  if (run.step >= STEPS.length || !clean(game)) return run;
  const { range, hold } = STEPS[run.step];
  const speed = speedOf(game);
  // Wer kurz herausrutscht, macht danach einfach weiter.
  if (speed >= RANGES[range].from && speed <= RANGES[range].to) run.held += passed;
  if (run.held >= hold) {
    if (run.step < RANGES.length) run.points.push({ speed, sink: sinkAt(game, speed) });
    Object.assign(run, { step: run.step + 1, held: 0, since: time });
  }
  return run;
}

/** Welcher Bereich gerade dran ist und wie viel davon geschafft ist. Bei der letzten Aufgabe verrät es niemand. */
export function target(game: Game): { range: number; part: number } | null {
  const { step, held } = runOf(game);
  return step < RANGES.length ? { range: STEPS[step].range, part: held / STEPS[step].hold } : null;
}

/** Ruhige Luft über flachem Land: `calm` lässt auf der ersten Strecke einen Hang stehen, der rückt hier ganz weg. */
const still = (region: Region): Region => ({ ...calm(region), ridge: { ...region.ridge, offset: 100 * TUNING.world.airfieldSpacing } });

const de = (v: number, digits: number) => v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

function success(): string {
  const { sinkSpeed, sink, glideSpeed } = PLANE.polar;
  const flown = polarOf(PLANE);
  const sinking = (kmh: number) => polarSink(kmh * SPEED, 0, flown) / CLIMB;
  const fast = Math.round(glideSpeed * flown.pushRatio / 5) * 5;
  return `In ruhiger Luft sinkt die ${PLANE.name} mit ${sinkSpeed} km/h am wenigsten: ${de(sink, 2)} m/s. `
    + `Mit ${glideSpeed} km/h kommt sie am weitesten, bei ${de(sinking(glideSpeed), 2)} m/s. `
    + `Mit ${fast} km/h sind es schon ${de(sinking(fast), 1)} m/s. Deine Kurve heißt Polare, jedes Muster hat seine eigene.`;
}

function coach(game: Game): string {
  const { phase, glider: g, time } = game.state;
  if (phase === 'circling') return 'Kreisen hilft hier nicht, die Luft ist ruhig. Flieg weiter geradeaus';
  if (g.brakes >= 0.05) return 'Bremsklappen wieder einfahren, sonst sinkst du viel stärker';
  const { step, since } = runOf(game);
  const speed = speedOf(game);
  const inside = (i: number) => speed >= RANGES[i].from && speed <= RANGES[i].to;
  switch (step) {
    case 0:
      if (inside(0)) return 'Gut so, halten: Langsam sinkst du nur ganz wenig';
      return speed < RANGES[0].from ? 'Etwas zu langsam, lass kurz los' : 'Nase hoch und halten, bis du langsam wirst';
    case 1:
      if (inside(1)) return 'Nichts drücken: Du bist viel schneller und sinkst kaum mehr als vorher';
      return 'Jetzt loslassen: Dann stellt sich von selbst eine mittlere Fahrt ein';
    case 2:
      if (inside(2)) return 'Halten und aufs Vario schauen: Das Tempo kostet viel Höhe';
      return speed > RANGES[2].to ? 'Das ist schnell genug, lass kurz los' : 'Nase runter und halten: Was macht der Punkt auf der Kurve?';
    default:
      if (inside(MIDDLE)) return 'Genau, das ist sie. Halte sie noch einen Moment';
      // Erst selbst überlegen lassen, dann helfen.
      if (time - since > 6) return `Lass los: Mit ${PLANE.polar.glideSpeed} km/h kommst du am weitesten`;
      return speed < RANGES[MIDDLE].from ? 'So bleibst du lange oben. Weiter kommst du etwas schneller' : 'Mit welcher Fahrt kommst du am weitesten? Schau in die Liste und flieg sie';
  }
}

/** Die richtige Fahrt */
export const speed: FlightLesson = {
  id: 'speed',
  name: 'Die richtige Fahrt',
  labels: ['Was dahintersteckt', 'Was du siehst', 'So fliegst du'],
  why: 'Ein Segelflugzeug sinkt immer ein wenig. Wie stark, das hängt von seinem Tempo ab. Segelflieger sagen dazu „Fahrt“.',
  look: 'Beim Fliegen zeichnet dein Flugzeug eine Kurve: Weiter rechts bist du schneller, weiter unten sinkst du stärker.',
  fly: 'Nase hoch macht dich langsam, Nase runter schnell. Lässt du los, stellt sich eine mittlere Fahrt ein. Halte jede ein paar Sekunden.',
  goal: 'Finde die Fahrt, mit der du am weitesten kommst',
  success,
  weather: 'blue',
  seed: 6,
  region: still(REGIONS.seen),
  plane: { id: PLANE.id },
  style: 'own',
  pilot: (game) => () => ({ ...NO_CONTROLS, stick: [1, 0, -1, 0][Math.min(3, runOf(game).step)] }),
  time: 0,
  start: (game) => above(game, 1500, START_HEIGHT),
  progress: (game) => {
    const { step, held } = runOf(game);
    return (STEPS.slice(0, step).reduce((sum, s) => sum + s.hold, 0) + held) / WHOLE;
  },
  end: () => Infinity,
  judge: (game) => {
    const { phase, glider: g, time } = game.state;
    if (runOf(game).step >= STEPS.length) return 'done';
    if (phase === 'rollout' || phase === 'finished') return 'ground';
    if (g.alt - game.world.heightAt(g.x) < LOWEST) return 'low';
    return time > LONGEST ? 'late' : null;
  },
  failures: {
    low: 'Deine Höhe ist aufgebraucht, denn schnell fliegen kostet viel davon. Drück nur, solange es der Tipp sagt, und lass dann los.',
    ground: 'Deine Höhe ist aufgebraucht, denn schnell fliegen kostet viel davon. Drück nur, solange es der Tipp sagt, und lass dann los.',
    late: 'Die Zeit ist um. Halte jede Fahrt, bis ihre Zeile in der Liste ausgefüllt ist, und nimm dann gleich die nächste.',
  },
  longest: LONGEST,
  coach,
};
