import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { NO_CONTROLS } from '../core/state';
import { brakeDistance, landingWindow } from '../flight/approach';
import { performanceOf } from '../flight/polar';
import { above, calm, type FlightLesson } from './lesson';

const BEFORE = 5000;
const HEIGHT = 700;
/** Ab hier gilt der Rat zum Abfangen, eine Sekunde vor dem Boden. Für Wirkung reichen die letzten 20 m. */
export const FLARE = 150;
/** So tief wird nicht mehr gekreist */
const LAST_CIRCLE = 150;
/** Außerhalb dieser Fahrten zieht oder drückt jemand zur falschen Zeit. */
const SLOW = 370;
const FAST = 510;
/** Wer noch schneller aufsetzt, ist auf die Bahn gestürzt statt gelandet. */
const TOO_FAST = 600;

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
  wait: 'Gleich ist es so weit. Warte, bis der Punkt auf der Bahn liegt',
  now: 'Der Punkt liegt auf der Bahn: Jetzt Bremsklappen ziehen und halten!',
  hurry: 'Schnell, Bremsklappen ziehen! Die Bahn ist gleich zu Ende',
  hold: 'Gut so, weiter halten. Kurz vor dem Boden kommt die Nase hoch',
  short: 'Zu kurz! Klappen loslassen, dann gleitest du wieder weiter',
  flare: 'Jetzt abfangen: Nase hoch, Klappen weiter halten!',
  late: 'Zu spät, du kommst über die Bahn hinaus. Durchstarten geht nicht',
  lost: 'Zu tief, die Bahn erreichst du nicht mehr. Fang ab und setz weich auf',
  down: 'Aufgesetzt! Jetzt rollst du aus',
};

/** Fahrt kurz vor dem Aufsetzen, beim Ausrollen ist sie schon weg. */
const speeds = new WeakMap<Game, number>();

/** Landen: Gleitweg mit den Bremsklappen regeln, abfangen, aufsetzen */
export const landing: FlightLesson = {
  id: 'landing',
  name: 'Landen',
  labels: ['Warum man hoch ankommt', 'Worauf du achtest', 'So landest du'],
  why: 'Ohne Motor hast du nur einen Versuch, denn durchstarten geht nicht. Darum kommt man lieber etwas zu hoch an: Höhe wird man los, zurück bekommt man sie nicht.',
  look: 'Bremsklappen fahren aus den Flügeln aus, dann sinkst du steiler. In der kleinen Seitenansicht zeigt ein Punkt, wo du damit aufsetzt.',
  fly: 'Liegt der Punkt auf der Bahn, hältst du die Bremsklappen (← oder „Klappen“). Kurz vor dem Boden nimmst du die Nase hoch (↑ oder ▲). Das heißt „abfangen“.',
  goal: 'Lande weich auf der Bahn',
  success: ({ state: { result } }) => result?.soft
    ? 'Butterweich! Lieber etwas zu hoch ankommen, mit den Klappen regeln, unten abfangen. In echt fängt man erst wenige Meter über dem Boden ab, hier läuft die Zeit schneller.'
    : 'Du stehst auf der Bahn, aber das hat gerumst. Nimm die Nase etwas früher hoch: Abfangen macht aus dem steilen Anflug ein weiches Aufsetzen.',
  failures: {
    ground: 'Zu kurz: Du hast vor der Bahn aufgesetzt. Zieh die Klappen etwas später. Rutscht der Punkt vor die Bahn, lass sie los, dann gleitest du weiter.',
    past: 'Zu weit: Du bist über die Bahn hinausgeflogen, und durchstarten geht nicht. Zieh die Klappen etwas früher und halte sie bis zum Boden.',
    low: 'Zu schnell und zu hart! Mit der Nase nach unten wirst du nur schneller. Lass die Klappen die Arbeit machen und nimm unten die Nase hoch.',
    late: 'So tief kreist man nicht mehr. Flieg geradeaus auf die Bahn zu und regle deine Höhe mit den Bremsklappen.',
  },
  weather: 'blue',
  seed: 7,
  region: calm(REGIONS.heide),
  field: true,
  time: 6.5 * TUNING.day.secondsPerHour,
  longest: 45,
  start: (game) => above(game, landingPlan(game).from - BEFORE, HEIGHT),
  progress: (game) => {
    const { x, from } = landingPlan(game);
    return game.state.result?.kind === 'airfield' ? 1 : 0.8 * clamp((x - from) / BEFORE + 1, 0, 1);
  },
  end: (game) => landingPlan(game).to,
  judge: (game) => {
    const { phase, glider: g, result, time } = game.state;
    const { x, to, height } = landingPlan(game);
    if (phase === 'flying' || phase === 'circling') {
      speeds.set(game, g.speed);
      if (x > to) return 'past';
      return time - landing.time > landing.longest! || (phase === 'circling' && height < LAST_CIRCLE) ? 'late' : null;
    }
    // Erst ausrollen lassen, dann reden.
    if (phase !== 'finished' || !result) return null;
    if (result.surface !== 'airfield') return 'ground';
    return result.kind === 'crash' || speeds.get(game)! > TOO_FAST ? 'low' : 'done';
  },
  style: 'own',
  pilot: (game) => () => {
    const { from, touch, height, cue } = landingPlan(game);
    // Er zielt ins erste Drittel der Bahn, dort bleibt nach beiden Seiten Platz.
    const brakes = game.state.glider.brakes > 0.05 ? cue !== 'short' : touch > from + 500;
    return { ...NO_CONTROLS, brakes, stick: brakes && height < 90 ? 1 : 0 };
  },
  coach: (game) => {
    const { phase, glider: g, time } = game.state;
    const { cue, height } = landingPlan(game);
    if (phase === 'circling') return 'Zum Landen kreist du nicht. Flieg weiter geradeaus auf die Bahn zu';
    if (cue === 'wait' || cue === 'hold') {
      if (g.speed > FAST) return 'Zu schnell! Nase wieder hoch, sinken lassen dich die Bremsklappen';
      if (g.speed < SLOW && height > FLARE + 50) return 'Zu langsam! Die Nase kommt erst kurz vor dem Boden hoch';
    }
    if (cue === 'wait' && time - landing.time < 4) return 'Du bist hoch genug: Ohne Klappen gleitest du weit über die Bahn hinaus';
    return COACH[cue];
  },
};
