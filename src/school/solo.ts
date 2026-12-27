import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { NO_CONTROLS } from '../core/state';
import { arrivalHeight } from '../flight/flight';
import { landing, landingPlan } from './landing';
import { above, told, type FlightLesson } from './lesson';

/** So weit vor dem Aufwind beginnt der Flug */
const BEFORE = 1700;
/** Ohne den Aufwind reicht das nicht bis zum Platz */
const HEIGHT = 340;
/** Ab so viel Polster über dem Platz darf man aufhören zu kreisen */
const PLENTY = 250;
/** So viel Höhe mehr als beim Start heißt: Der Aufwind wurde genutzt */
const GAINED = 120;
/** Wer so nah am Platz scheitert, übt nur den Anflug noch einmal */
const APPROACH = 3500;
const FAST = 480;
/** Mit so viel Fahrt war die Nase beim Aufsetzen unten */
const DIVED = 520;
const ROLLED = 1.4;

interface Flight {
  speed: number;
  brakes: number;
}
const flights = new WeakMap<Game, Flight>();

/** Der eine Aufwind dieser Übung */
export const thermalOf = (game: Game) => game.air.thermalsBetween(4000, 7000).find((t) => t.id === 2)!;
const startX = (game: Game) => thermalOf(game).x - BEFORE;

/**
 * Macht aus dem Wetter genau einen sicheren Aufwind mit Wolke: breit, mittig, und er zerfällt nie.
 * Alle anderen ruhen, damit keine zweite Wolke in die Irre führt.
 */
function oneThermal(game: Game): void {
  const mine = thermalOf(game);
  for (const t of game.air.thermalsBetween(-3000, 30000)) Object.assign(t, { period: 1e9, offset: t === mine ? 0.35 : 0 });
  Object.assign(mine, { z: TUNING.circle.radius, radius: 250, strength: 95 });
}

/** Höhe, die beim Gleiten über dem Platz noch übrig wäre, mit Reserve */
function spare(game: Game): number {
  const { from } = landingPlan(game);
  const { glider: g } = game.state;
  return arrivalHeight(g, Math.max(0, from - g.x), game.world.heightAt(from));
}

const startOf = (game: Game) => game.world.heightAt(startX(game)) + HEIGHT;
const gained = (game: Game) => game.state.maxAlt - startOf(game) > GAINED;

/** Dein erster Alleinflug: ein Aufwind, dann der Platz. Zugleich der Prüfungsflug für Erfahrene. */
export const solo: FlightLesson = {
  ...told('solo'),
  keys: ['up', 'down', 'action', 'exit', 'brakes'],
  pace: 0.75,
  plane: { id: 'k8' },
  weather: 'cumulus',
  seed: 6,
  region: { ...REGIONS.heide, streets: 0, ridges: 0 },
  // Früher Nachmittag, die Sonne hat Kraft.
  time: 104,
  field: true,
  longest: 150,
  start: (game) => {
    oneThermal(game);
    return above(game, startX(game), HEIGHT);
  },
  steps: [{ say: 'Ich warte unten am Platz. Du schaffst das!', wait: 'ok' }],
  marks: (game) => {
    const { from, to } = landingPlan(game);
    const x = from + (to - from) * 0.4;
    return [{ kind: 'arrow', x, alt: game.world.heightAt(x) + 25, text: 'Dein Lehrer' }];
  },
  progress: (game) => {
    const { x, from } = landingPlan(game);
    const start = startX(game);
    return game.state.result?.kind === 'airfield' ? 1 : 0.9 * Math.min(1, Math.max(0, (x - start) / (from - start)));
  },
  resume: (game) => {
    const { x, from } = landingPlan(game);
    return game.state.phase === 'flying' && x > from - APPROACH && spare(game) > 0;
  },
  end: (game) => landingPlan(game).to,
  judge: (game) => {
    const { phase, phaseTime, glider: g, result } = game.state;
    if (phase === 'flying') {
      flights.set(game, { speed: g.speed, brakes: g.brakes });
      if (g.x > landingPlan(game).to) return 'past';
      // Ohne Aufwind reicht es sicher nicht mehr. Bis zum Boden zuzusehen, lehrt nichts.
      const lost = g.x > thermalOf(game).x + 900 && spare(game) < -40 && g.brakes < 0.1 && g.speed < FAST;
      return lost ? 'ground' : null;
    }
    // Erst ausrollen lassen, dann reden.
    if (!result || (phase === 'rollout' && phaseTime < ROLLED)) return null;
    // Jede heile Landung auf dem Platz zählt.
    if (result.surface === 'airfield' && result.kind !== 'crash') return 'done';
    const last = flights.get(game);
    if (result.surface === 'airfield' || (last?.speed ?? 0) > DIVED) return 'low';
    // `late` heißt hier: genug Höhe geholt, aber die Klappen zu früh gezogen.
    return (last?.brakes ?? 0) > 0.5 && gained(game) ? 'late' : 'ground';
  },
  success: (game) => {
    const soft = game.state.result?.soft ? 'butterweich' : 'heil';
    return gained(game)
      ? `Stark: Du hast dir Höhe geholt und bist ${soft} am Platz gelandet!`
      : `Stark: Du bist ganz allein ${soft} am Platz gelandet!`;
  },
  failures: {
    ground: 'Die Höhe hat nicht gereicht. Kreise unter der Wolke mit {action}, bis du höher bist.',
    late: 'Zu früh gebremst: Halte {brakes} erst kurz vor dem Platz.',
    past: 'Über den Platz hinaus. Halte {brakes} beim nächsten Mal früher und bis unten.',
    low: 'Das war zu hart. Lass {down} los und nimm unten die Nase hoch.',
  },
  style: 'own',
  pilot: (game) => {
    const land = landing.pilot!(game);
    let last = 0;
    return () => {
      const { phase, glider: g, circle } = game.state;
      if (phase === 'circling') {
        if (spare(game) > PLENTY + 100) return { ...NO_CONTROLS, exit: true };
        return NO_CONTROLS;
      }
      const falling = g.lift < last;
      last = g.lift;
      if (!circle && spare(game) < PLENTY && g.lift > 60 && falling) return { ...NO_CONTROLS, action: true };
      return land();
    };
  },
  coach: (game) => {
    const { phase, glider: g, circle } = game.state;
    const { cue, height, x, from } = landingPlan(game);
    if (phase === 'rollout' || phase === 'finished') return 'Du bist unten!';
    if (phase === 'circling') {
      if (spare(game) > PLENTY) return 'Das reicht! Mit {exit} fliegst du zum Platz.';
      if (g.lift < 20 && circle!.time > 3.5) return 'Hier steigt nichts. Mit {exit} fliegst du weiter.';
      return 'Du steigst. Ganz ruhig.';
    }
    if (cue === 'flare') return 'Jetzt {up}: Nase hoch!';
    if (cue === 'short') return 'Zu kurz! Lass {brakes} los.';
    if (cue === 'now' || cue === 'hurry') return 'Der Platz kommt: Halte {brakes} bis unten.';
    if (cue === 'late') return 'Sehr hoch! Halte jetzt {brakes}.';
    if (cue === 'hold') return 'Gut so, halte {brakes} weiter.';
    if (g.speed > FAST) return 'Zu schnell! Lass {down} los.';
    if (spare(game) < 0) {
      if (g.lift > 40) return 'Es steigt! Drück {action} und hol dir Höhe.';
      if (height < 120) return 'Ganz tief! Nimm unten die Nase hoch.';
      if (x > thermalOf(game).x + 600 && x < from) return 'Das reicht nicht bis zum Platz. Gleich versuchst du es neu.';
    }
    return 'Ruhig weiter, alles gut.';
  },
};
