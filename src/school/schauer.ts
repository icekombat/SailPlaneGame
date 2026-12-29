import { showersOnLeg } from '../air/weather';
import { REGIONS } from '../config/regions';
import { CALM } from '../config/rules';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { NO_CONTROLS } from '../core/state';
import { above, calm, told, type FlightLesson } from './lesson';

const SEED = 7;
const HALF = TUNING.shower.halfWidth;
/** Die Mitte des Regens. Sie steht fest, nur seine Stärke ändert sich. */
export const RAIN = showersOnLeg(SEED, 0, 0)[0].x;
/** Mitte des Streifens, in dem es vor dem Regen steigt */
const FRONT = RAIN - HALF - 190;
/** Start so tief, dass der Weg durch den Regen ohne Aufwind nicht reicht */
const START_X = RAIN - 2200;
export const START_HEIGHT = 340;
/** Mit so viel Höhe kommt man sicher durch, auch mit etwas Drücken */
export const ENOUGH = 900;
const GOAL_X = RAIN + HALF + 150;

const agl = ({ state: { glider: g }, world }: Game) => g.alt - world.heightAt(g.x);
const strength = ({ state }: Game) => showersOnLeg(SEED, 0, state.time)[0].strength;
/** Im Aufwind vor dem Regen */
const inFront = ({ state: { glider: g } }: Game) => g.lift > 60 && g.x < RAIN - HALF;
const high = (game: Game) => game.state.phase === 'circling' && agl(game) >= ENOUGH;

/** Schauer: vor dem Regen Höhe holen, dann ruhig geradeaus hindurch. */
export const schauer: FlightLesson = {
  ...told('schauer'),
  keys: ['up', 'down', 'action', 'exit'],
  pace: 0.7,
  plane: { id: 'ask21' },
  rules: CALM,
  weather: 'showers',
  seed: SEED,
  // Keine Thermik: Nur der Schauer hebt und drückt, sonst wäre nichts zu lernen.
  region: calm(REGIONS.heide),
  style: 'own',
  // Der Regen ist gerade voll da und bleibt gut eine halbe Minute.
  time: 15,
  start: (game) => above(game, START_X, START_HEIGHT),
  steps: [
    { say: 'Siehst du die dunkle Wolke? Darunter regnet es.', wait: 'ok' },
    {
      say: 'Davor steigt die Luft, hier leuchtet sie. Flieg einfach hinein.',
      until: (game) => inFront(game) && game.state.glider.x > FRONT - 120,
    },
    { say: 'Es steigt! Drück {action} und kreise.', key: 'action', spot: 'vario', wait: 'key', wrong: 'Fast! Diesmal brauchst du {action}.' },
    { say: 'Bleib im Kreis und hol dir Höhe.', spot: 'alt', until: high },
    { say: 'Gut zu wissen: In echt fliegt man nicht durch Schauer. Von Gewittern hält man weiten Abstand.', wait: 'ok' },
    // Gemessen: Drücken spart hier nichts, voll gedrückt kostet es deutlich mehr Höhe.
    { say: 'Die Höhe reicht. Drück {exit} und flieg ruhig geradeaus durch den Regen.', key: 'exit', spot: 'alt', wait: 'key', wrong: 'Fast! Diesmal brauchst du {exit}.' },
  ],
  marks: (game) => {
    if (game.state.glider.x > RAIN - HALF || strength(game) < 0.3) return [];
    const ground = game.world.heightAt(FRONT);
    const arrow = { kind: 'arrow', x: RAIN - HALF * 0.6, alt: ground + 650, text: 'Regen' } as const;
    return agl(game) < ENOUGH ? [{ kind: 'column', x: FRONT, half: 140, from: ground, to: ground + ENOUGH, lift: 0.8 }, arrow] : [arrow];
  },
  progress: ({ state: { glider: g } }) => clamp((g.x - START_X) / (GOAL_X - START_X), 0, 1),
  end: () => GOAL_X + 600,
  pilot: (game) => {
    const s = game.state;
    let climbed = false;
    return () => {
      climbed ||= agl(game) >= ENOUGH;
      return {
        ...NO_CONTROLS,
        action: !climbed && s.phase === 'flying' && inFront(game) && s.glider.x > FRONT - 120,
        exit: climbed && s.phase === 'circling',
      };
    };
  },
  success: 'Erst Höhe geholt, dann ruhig hindurch. Genau so hat es gereicht.',
  failures: {
    ground: 'Die Höhe hat nicht gereicht. Kreise vor dem Regen länger im Aufwind.',
    late: 'Das dauerte lange. Mit genug Höhe fliegst du einfach hindurch.',
  },
  coach: (game, action) => {
    const g = game.state.glider;
    if (game.state.phase === 'circling') {
      if (agl(game) >= ENOUGH) return 'Hoch genug! Drück {exit} und flieg hindurch.';
      if (g.lift > 20) return 'Es steigt. Bleib im Kreis.';
      return strength(game) < 0.3 ? 'Der Regen ist fast vorbei. Drück {exit} und flieg los.' : 'Hier steigt es kaum. Drück {exit} und flieg weiter.';
    }
    if (g.x > RAIN + HALF) return 'Der Regen liegt hinter dir. Flieg weiter.';
    if (g.x > RAIN - HALF) return 'Lass {down} los und flieg ruhig geradeaus.';
    if (agl(game) >= ENOUGH) return 'Hoch genug! Flieg ruhig geradeaus durch den Regen.';
    if (inFront(game)) return `Es steigt! ${action}: kreisen`;
    return 'Flieg zum Aufwind vor dem Regen.';
  },
};
