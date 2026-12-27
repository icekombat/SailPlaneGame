import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { NO_CONTROLS } from '../core/state';
import { brakeDistance, landingWindow } from '../flight/approach';
import { performanceOf } from '../flight/polar';
import { above, aloneSince, calm, told, type FlightLesson } from './lesson';
import type { Step } from './steps';

const BEFORE = 6000;
/** Hoch genug, damit auch langes Ausprobieren der Klappen nicht zu kurz endet */
const HEIGHT = 1000;
/** Ab hier gilt der Rat zum Abfangen, eine Sekunde vor dem Boden. Für Wirkung reichen die letzten 20 m. */
export const FLARE = 150;
/** Hier hält der Lehrer zum Abfangen an */
const FREEZE = 100;
/** Außerhalb dieser Fahrten zieht oder drückt jemand zur falschen Zeit. */
const SLOW = 370;
const FAST = 510;
/** Wer noch schneller aufsetzt, ist auf die Bahn gestürzt statt gelandet. */
const TOO_FAST = 600;
/** So lange läuft das Ausrollen, bevor geurteilt wird */
const ROLLED = 1.4;

/** Was gerade zu tun ist */
export type Cue = 'wait' | 'now' | 'hurry' | 'hold' | 'short' | 'flare' | 'late' | 'lost' | 'down';

/** Lage zur Bahn: Wo setzt man auf, wenn man ab jetzt die Klappen zieht, und was heißt das? */
export function landingPlan({ state: { glider: g, phase }, world }: Game) {
  const field = world.airfield(1);
  const from = field.x - field.halfLength;
  const to = field.x + field.halfLength;
  const height = Math.max(0, g.alt - world.heightAt(field.x));
  const touch = g.x + brakeDistance(height, performanceOf(g));
  /** Ohne Klappen */
  const glide = g.x + height * performanceOf(g).bestGlide;
  const cue = (): Cue => {
    if (phase === 'rollout' || phase === 'finished') return 'down';
    if (glide < from) return 'lost';
    if (g.brakes > 0.5) {
      if (touch < from && height > 60) return 'short';
      if (height < FLARE) return 'flare';
      return touch > to ? 'late' : 'hold';
    }
    // Dasselbe Fenster wie auf der Karte des Platzes, mit Reserve an beiden Enden.
    const chance = landingWindow(g, world);
    return chance === 'late' ? (touch > to ? 'late' : 'hurry') : chance === 'now' ? 'now' : 'wait';
  };
  return { x: g.x, height, from, to, touch, glide, cue: cue() };
}

const COACH: Record<Cue, string> = {
  wait: 'Noch warten. Wird der Punkt grün, halte {brakes}.',
  now: 'Der Punkt ist grün: Halte jetzt {brakes}!',
  hurry: 'Schnell, halte {brakes}! Die Bahn ist gleich zu Ende.',
  hold: 'Gut so, halte {brakes} weiter.',
  short: 'Zu kurz! Lass {brakes} los, dann gleitest du weiter.',
  flare: 'Jetzt {up}, und halte {brakes} dabei weiter!',
  late: 'Die Bahn ist gleich vorbei. Halte trotzdem {brakes}.',
  lost: 'Das reicht nicht mehr. Nimm unten die Nase hoch.',
  down: 'Aufgesetzt! Jetzt rollst du aus.',
};

/** Fahrt kurz vor dem Aufsetzen, beim Ausrollen ist sie schon weg. */
const speeds = new WeakMap<Game, number>();
/** Ab dem Loslassen der Klappen zählt die Seitenansicht wieder. */
const tried = new WeakSet<Game>();
/** Der Schüler probiert gerade die Klappen aus, das ist weit vor dem Platz kein Fehler. */
export const trying = (game: Game) => aloneSince(game) === null && !tried.has(game);

const flying = ({ state: { phase } }: Game) => phase === 'flying';
/** Kurz vor dem Boden und nah genug, um noch auf der Bahn zu landen */
const nearGround = (game: Game) => {
  const { x, from, height } = landingPlan(game);
  return flying(game) && height < FREEZE && x > from - 150;
};

const STEPS: readonly Step[] = [
  { say: 'Da vorn ist der Flugplatz. Wir sind noch viel zu hoch.', spot: 'live', wait: 'ok' },
  {
    say: 'Halte {brakes}: Klappen fahren aus den Flügeln, und du sinkst steiler.',
    key: 'brakes', spot: 'alt', wait: 'key', wrong: 'Fast! Diesmal brauchst du {brakes}.',
    until: (game, s) => !flying(game) || (s > 1.6 && game.state.glider.brakes > 0.8) || s > 8,
  },
  {
    say: 'Lass {brakes} los. Schon gleitest du wieder flach weiter.',
    when: (game) => (tried.add(game), true),
    until: (game, s) => !flying(game) || (s > 2 && game.state.glider.brakes < 0.1),
  },
  { say: 'Der Punkt zeigt, wo du aufsetzt. Wird er grün, halte {brakes}.', spot: 'live', wait: 'ok', when: flying },
  { say: 'Unten brauchst du zwei Finger: {brakes} weiter halten, {up} dazu.', wait: 'ok', when: flying },
  {
    say: 'Der Punkt ist grün: Halte {brakes} bis ganz unten!',
    key: 'brakes', spot: 'live',
    when: (game) => flying(game) && ['now', 'hurry', 'hold'].includes(landingPlan(game).cue),
    until: (game) => !flying(game) || nearGround(game),
    student: (game) => ({ brakes: landingPlan(game).cue !== 'short' }),
  },
  {
    say: 'Jetzt {up}! Nase hoch, damit es weich wird.',
    key: 'up', wait: 'key',
    // Wer hier noch die Klappen hält, macht alles richtig und bekommt diesen Satz.
    wrong: 'Halte {brakes} weiter und drück dazu {up}.',
    when: nearGround,
    until: (game) => !flying(game),
    student: () => ({ brakes: true }),
  },
];

/** Landen: erst die Klappen ausprobieren, dann selbst anfliegen, unten abfangen */
export const landing: FlightLesson = {
  ...told('landing'),
  keys: ['up', 'down', 'brakes'],
  pace: 0.65,
  steps: STEPS,
  marks: (game) => {
    const { from } = landingPlan(game);
    return [{ kind: 'arrow', x: from + 250, alt: game.world.heightAt(from) + 30, text: 'Landebahn' }];
  },
  success: ({ state: { result } }) => result?.soft
    ? 'Butterweich! Du bist mit den Klappen sanft auf der Bahn gelandet.'
    : 'Toll, du stehst auf der Bahn! Nimm unten die Nase hoch, dann rumst es nicht.',
  failures: {
    ground: 'Zu kurz: Du warst vor der Bahn am Boden. Halte {brakes} erst, wenn der Punkt grün ist.',
    past: 'Zu weit! Halte {brakes} bis unten, auch während du {up} drückst.',
    low: 'Zu schnell: So kann man nicht landen. Lass {down} los und sinke mit {brakes}.',
  },
  weather: 'blue',
  seed: 7,
  region: calm(REGIONS.heide),
  time: 6.5 * TUNING.day.secondsPerHour,
  start: (game) => above(game, landingPlan(game).from - BEFORE, HEIGHT),
  progress: (game) => {
    const { x, from } = landingPlan(game);
    return game.state.result?.kind === 'airfield' ? 1 : 0.8 * clamp((x - from) / BEFORE + 1, 0, 1);
  },
  end: (game) => landingPlan(game).to,
  judge: (game) => {
    const { phase, phaseTime, glider: g, result } = game.state;
    if (phase === 'flying') {
      speeds.set(game, g.speed);
      return landingPlan(game).x > landingPlan(game).to ? 'past' : null;
    }
    // Erst ausrollen lassen, dann reden. Ganz bis zum Stand darf es nicht gehen, falls noch ein Schritt offen ist.
    if (!result || (phase === 'rollout' && phaseTime < ROLLED)) return null;
    if (result.kind === 'crash' && result.surface === 'airfield') return 'low';
    if (speeds.get(game)! > TOO_FAST) return 'low';
    return result.surface === 'airfield' ? 'done' : 'ground';
  },
  style: 'own',
  pilot: (game) => () => {
    const { from, touch, height, cue } = landingPlan(game);
    // Er zielt ins erste Drittel der Bahn, dort bleibt nach beiden Seiten Platz.
    const brakes = game.state.glider.brakes > 0.05 ? cue !== 'short' : touch > from + 500;
    return { ...NO_CONTROLS, brakes, stick: brakes && height < 90 ? 1 : 0 };
  },
  coach: (game) => {
    const { glider: g } = game.state;
    const { cue, height } = landingPlan(game);
    if (cue === 'wait' || cue === 'hold') {
      if (g.speed > FAST) return 'Zu schnell! Lass {down} los.';
      if (g.speed < SLOW && height > FLARE + 50) return 'Zu langsam! Lass {up} los, erst unten kommt die Nase hoch.';
    }
    return COACH[cue];
  },
};
