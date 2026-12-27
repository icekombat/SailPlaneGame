import { PLANES } from '../config/planes';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { NO_CONTROLS } from '../core/state';
import { GLIDE } from '../flight/polar';
import { aloneSince, calm, flyRival, told, type FlightLesson } from './lesson';

const MINE = PLANES.ls4;
const OTHER = PLANES.k8;
export const HEIGHT = 500;
/** Echte Kilometer bis zum Ziel. Die LS 4 kommt gut 20 weit, wer dauernd zieht, nur gut 17. */
export const GOAL = 18.5;
/** Beim Vormachen zieht der Lehrer einmal in dieser Zeit */
const TRY = [6, 8] as const;
/** Spätestens hier geht die Stunde weiter, auch wenn jemand nur kurz getippt hat. */
const LATEST_KM = 5;

/** So viele Meter im Spiel zeigen wir als einen echten Kilometer, dann passt die Strecke zur echten Gleitzahl. */
const KM = 1000 * GLIDE;
/** Das Ziel ist der Anfang der Landebahn, damit man es auch in der Landschaft sieht. */
const goalX = ({ world }: Game) => world.airfield(1).x - TUNING.world.airfieldHalfLength;
const startX = (game: Game) => goalX(game) - GOAL * KM;

export interface Glide {
  /** Strecke seit dem Start in echten Kilometern */
  km: number;
  height: number;
  /** Gleitzahl in diesem Augenblick */
  ratio: number;
  /** So weit vom Start kommt man, wenn man genau so weiterfliegt */
  reach: number;
}

/** Das Vario rechnet Fahrt und Höhe gegeneinander auf. Kurz hochziehen täuscht deshalb kein besseres Gleiten vor. */
export function glideOf(game: Game): Glide {
  const { phase, glider: g } = game.state;
  const km = (g.x - startX(game)) / KM;
  const height = Math.max(0, g.alt - game.world.heightAt(g.x));
  // Im Kreis kommt man nicht voran.
  const ratio = phase === 'flying' && g.vario < 0 ? (g.speed * Math.cos(g.pitch)) / -g.vario / GLIDE : 0;
  return { km, height, ratio, reach: km + (height * ratio) / 1000 };
}

let rival: Glide[] | null = null;
/** Flug der K 8 bis zum Boden, je Simulationsschritt ein Eintrag. Er ist immer gleich, einmal rechnen genügt. */
export function rivalFlight(): readonly Glide[] {
  if (rival) return rival;
  const track: Glide[] = [];
  let game!: Game;
  flyRival(glide, (g) => (game = g), () => {
    if (game.state.phase === 'flying') track.push(glideOf(game));
  });
  return (rival = track);
}

/** Tempo im Vergleich zum besten: 1 ist ruhiges Gleiten */
const pace = ({ state: { glider: g } }: Game) => g.speed / g.plane!.bestSpeed;

/** So weit käme man vom Start aus, wenn man ab jetzt alles richtig macht. */
const possible = (game: Game) => {
  const { km, height } = glideOf(game);
  return km + (height * MINE.polar.glide) / 1000;
};

export const glide: FlightLesson = {
  ...told('glide'),
  keys: ['up', 'down'],
  steps: [
    {
      say: 'Gleich startet ein altes Flugzeug neben dir. Welches kommt weiter?',
      wait: 'answer',
      options: ['Das alte', 'Meins', 'Beide gleich'],
      right: 1,
      wrong: 'Gute Vermutung! Deins ist aber viel glatter gebaut. Tipp noch mal.',
    },
    { say: 'Schauen wir es uns an. Die gelbe Linie zeigt, wie weit deine Höhe reicht.', spot: 'live', until: (_, s) => s > 4 },
    {
      say: 'Zieh kurz {up}. Was macht die gelbe Linie?',
      key: 'up',
      spot: 'live',
      wait: 'key',
      wrong: 'Fast! Zum Ziehen brauchst du {up}.',
      until: (game, s) => (s > 2 && pace(game) < 0.82) || glideOf(game).km > LATEST_KM,
    },
    {
      say: 'Ziehst du, wird die Linie kürzer. Lass los, dann wächst sie wieder.',
      spot: 'live',
      until: (game, s) => (s > 2 && pace(game) > 0.95 && pace(game) < 1.08) || s > 5,
    },
    { say: 'Deine Höhe ist Strecke. Ruhig geradeaus kommst du am weitesten.', spot: 'live', wait: 'ok' },
  ],
  success: (game) =>
    `${glideOf(game).height < 15 ? 'Das war knapp, aber es hat gereicht' : 'Du hattest sogar noch Höhe übrig'}. `
    + 'Das alte Flugzeug musste schon weit vor dem Platz landen.',
  failures: {
    ground: 'Deine Höhe war vor dem Platz aufgebraucht. Lass diesmal los und gleite ruhig.',
    late: 'Das hat zu lange gedauert. Lass los und flieg einfach geradeaus.',
  },
  weather: 'blue',
  seed: 9,
  // Ganz eben, damit die Rechnung Höhe mal Gleitzahl überall genau aufgeht.
  region: { ...calm(REGIONS.heide), hills: [0, 0], plain: 0 },
  plane: { id: MINE.id },
  rival: { id: OTHER.id, name: 'altes Flugzeug', pilot: () => () => NO_CONTROLS },
  style: 'own',
  pilot: (game) => () => {
    // Einmal kurz ziehen, damit man sieht, wie die Linie schrumpft, sonst gleiten lassen.
    const t = game.state.time - glide.time;
    return { ...NO_CONTROLS, stick: aloneSince(game) === glide.time && t > TRY[0] && t < TRY[1] ? 1 : 0 };
  },
  time: 2 * TUNING.day.secondsPerHour,
  longest: 60,
  start: (game) => ({ x: startX(game), alt: HEIGHT }),
  progress: (game) => clamp(glideOf(game).km / GOAL, 0, 1),
  end: () => Infinity,
  coach: (game) => {
    if (possible(game) < GOAL) return 'Bis zum Platz reicht es nicht mehr. Lass los und gleite ruhig';
    if (pace(game) < 0.9) return 'Zu langsam: Die Linie wird kürzer. Lass einfach los';
    if (pace(game) > 1.12) return 'Zu schnell: Das kostet viel Höhe. Lass einfach los';
    if (glideOf(game).height < 130) return 'Auch dicht über dem Boden: nicht ziehen. Deine Höhe reicht';
    if (glideOf(game).reach < GOAL) return 'Das wird knapp. Ganz ruhig weitergleiten, nichts drücken';
    return 'Deine Linie geht bis hinter den Platz. Nichts drücken!';
  },
};
