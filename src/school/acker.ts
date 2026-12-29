import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { NO_CONTROLS } from '../core/state';
import { brakeDistance } from '../flight/approach';
import { performanceOf } from '../flight/polar';
import { FLARE } from './landing';
import { above, calm, told, type FlightLesson } from './lesson';
import type { Step } from './steps';

const S = TUNING.world.segmentSize;
/**
 * Mit diesem Seed liegen an der Seenplatte hintereinander: Wald (Abschnitt 4), See (5)
 * und zwei Abschnitte freies Feld ohne Teich und Hof (6 und 7). Der Flugplatz ist über 9 km weit.
 */
export const SEED = 637;
export const FIELD = { from: 6 * S, to: 8 * S };
const START_X = 6250;
/** Höher als die Grenze, ab der das Spiel die Landefelder markiert. Sonst verriete es die Antwort. */
const HEIGHT = 460;
/** Die drei Stellen der Frage. Auch am Handy passen sie zugleich ins Bild. */
export const CHOICES = [6330, 7150, 7990] as const;
export const GOOD = 2;
/** Außerhalb dieser Fahrten zieht oder drückt jemand zur falschen Zeit. */
const SLOW = 370;
const FAST = 510;
/** Wer noch schneller aufsetzt, ist nicht gelandet, sondern auf den Acker gestürzt. */
const TOO_FAST = 600;
/** So lange läuft das Ausrollen, bevor geurteilt wird */
const ROLLED = 1.4;
/** Ab hier ist der Anflug begonnen. Nach einem Fehler geht es von hier aus weiter. */
const RESUME = START_X + 200;

export type Cue = 'wait' | 'now' | 'hurry' | 'hold' | 'short' | 'flare' | 'late' | 'down';

/** Lage zum Feld: Wo setzt man auf, wenn man ab jetzt die Klappen zieht, und was heißt das? */
export function fieldPlan({ state: { glider: g, phase }, world }: Game) {
  const { from, to } = FIELD;
  const height = Math.max(0, g.alt - world.heightAt(CHOICES[GOOD]));
  const touch = g.x + brakeDistance(height, performanceOf(g));
  /** Ohne Klappen */
  const glide = g.x + height * performanceOf(g).bestGlide;
  const cue = (): Cue => {
    if (phase === 'rollout' || phase === 'finished') return 'down';
    if (g.brakes > 0.5) {
      // Vor dem Feld ist noch Luft zum Weitergleiten.
      if (touch < from && height > 60) return 'short';
      if (height < FLARE) return 'flare';
      return touch > to ? 'late' : 'hold';
    }
    if (touch > to) return 'late';
    // Reserve an beiden Enden für Reaktionszeit
    if (touch > to - 500) return 'hurry';
    return touch > from + 200 ? 'now' : 'wait';
  };
  return { x: g.x, height, from, to, touch, glide, cue: cue() };
}

const COACH: Record<Cue, string> = {
  wait: 'Noch warten. Wird der Punkt grün, halte {brakes}.',
  now: 'Der Punkt ist grün: Halte jetzt {brakes}!',
  hurry: 'Schnell, halte {brakes}! Das Feld ist gleich zu Ende.',
  hold: 'Gut so, halte {brakes} weiter.',
  short: 'Zu kurz! Lass {brakes} los, dann gleitest du weiter.',
  flare: 'Jetzt {up}, und halte {brakes} dabei weiter!',
  late: 'Das Feld ist gleich vorbei. Halte trotzdem {brakes}.',
  down: 'Aufgesetzt! Jetzt rollst du aus.',
};

/** Fahrt kurz vor dem Aufsetzen, beim Ausrollen ist sie schon weg. */
const speeds = new WeakMap<Game, number>();

const STEPS: readonly Step[] = [
  { say: 'Der Flugplatz ist zu weit. Kein Problem, wir landen auf einem Feld.', spot: 'field', wait: 'ok' },
  {
    say: 'Wo landest du sicher? Schau dir den Boden an.',
    wait: 'answer',
    options: ['1', '2', '3'],
    right: GOOD,
    wrong: 'Dort sind Bäume oder Wasser. Wo liegt freier, ebener Boden?',
  },
  {
    say: 'Früh gewählt, sehr gut! Halte jetzt {brakes}, unten kommt {up} dazu.',
    key: 'brakes', spot: 'live', wait: 'key', wrong: 'Fast! Diesmal brauchst du {brakes}.',
    // Erst wenn der Punkt auf dem Feld liegt, sonst endet der Anflug davor.
    when: (game) => ['now', 'hurry', 'hold'].includes(fieldPlan(game).cue),
    until: (game, s) => game.state.phase !== 'flying' || s > 2,
  },
];

/** Außenlandung: früh ein freies Feld wählen und dort weich landen */
export const acker: FlightLesson = {
  ...told('acker'),
  keys: ['up', 'down', 'brakes'],
  pace: 0.6,
  steps: STEPS,
  field: true,
  weather: 'blue',
  seed: SEED,
  region: calm(REGIONS.seen),
  time: 6.5 * TUNING.day.secondsPerHour,
  start: (game) => above(game, START_X, HEIGHT),
  marks: (game) => {
    const { time, phase, glider: g } = game.state;
    const arrow = (x: number, text: string) => ({ kind: 'arrow' as const, x, alt: game.world.heightAt(x) + 30, text });
    // Solange erklärt und gefragt wird, steht die Zeit noch am Anfang.
    if (time === acker.time) return CHOICES.map((x, i) => arrow(x, `${i + 1}`));
    return phase === 'flying' && g.x < FIELD.from ? [arrow(CHOICES[GOOD], 'Dein Feld')] : [];
  },
  success: ({ state: { result } }) => result?.soft
    ? 'Weich auf dem Feld gelandet! In echt zählen auch Wind, Hang, Leitungen und Bewuchs.'
    : 'Du stehst heil auf dem Feld.',
  failures: {
    ground: 'Daneben: Dort war kein freies Feld. Halte {brakes} erst, wenn der Punkt grün ist.',
    past: 'Am Feld vorbei! Halte {brakes} früher und lass sie nicht los.',
    low: 'Zu hart aufgesetzt. Halte unten {brakes} und zieh dazu {up}.',
  },
  progress: (game) => game.state.result?.kind === 'outlanding' && game.state.result.soft
    ? 1
    : 0.8 * clamp((game.state.glider.x - START_X) / (CHOICES[GOOD] - START_X), 0, 1),
  end: () => FIELD.to,
  resume: (game) => game.state.phase === 'flying' && game.state.glider.x > RESUME,
  judge: (game) => {
    const { phase, phaseTime, glider: g, result } = game.state;
    if (phase === 'flying') {
      speeds.set(game, g.speed);
      return g.x > FIELD.to ? 'past' : null;
    }
    // Erst ausrollen lassen, dann reden.
    if (!result || (phase === 'rollout' && phaseTime < ROLLED)) return null;
    if (result.surface !== 'field') return 'ground';
    return result.soft && speeds.get(game)! <= TOO_FAST ? 'done' : 'low';
  },
  style: 'own',
  pilot: (game) => () => {
    const { from, touch, height, cue } = fieldPlan(game);
    // Er zielt ins erste Drittel, dort bleibt nach beiden Seiten Platz.
    const brakes = game.state.glider.brakes > 0.05 ? cue !== 'short' : touch > from + 700;
    return { ...NO_CONTROLS, brakes, stick: brakes && height < 90 ? 1 : 0 };
  },
  coach: (game) => {
    const { glider: g } = game.state;
    const { cue, height } = fieldPlan(game);
    if (cue === 'wait' || cue === 'hold') {
      if (g.speed > FAST) return 'Zu schnell! Lass {down} los.';
      if (g.speed < SLOW && height > FLARE + 50) return 'Zu langsam! Lass {up} los, erst unten kommt die Nase hoch.';
    }
    return COACH[cue];
  },
};
