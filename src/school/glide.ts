import { PLANES } from '../config/planes';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { NO_CONTROLS } from '../core/state';
import { GLIDE } from '../flight/polar';
import { calm, flyRival, type FlightLesson } from './lesson';

const MINE = PLANES.ls4;
const OTHER = PLANES.k8;
const BEST = PLANES.eta;
export const HEIGHT = 500;
/** Echte Kilometer bis zum Ziel. Die LS 4 kommt gut 20 weit, wer dauernd zieht, nur 17. */
export const GOAL = 18;
/** Hier regt der Rat zu einem Versuch an, der Fluglehrer macht ihn vor. */
const TRY = [6, 9.5] as const;
const TRY_SECONDS = 1.2;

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

const number = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });

export const glide: FlightLesson = {
  id: 'glide',
  name: 'Gleitzahl',
  labels: ['Was die Zahl sagt', 'Woran du sie erkennst', 'So kommst du am weitesten'],
  why: 'Ohne Motor geht es immer leicht bergab. Die Gleitzahl sagt, wie weit du dabei kommst: Bei 40 bringt dich jeder Meter Höhe 40 Meter voran.',
  look: `Die ältere K 8 hat ${OTHER.polar.glide}, deine LS 4 rund 40, die riesige eta ${BEST.polar.glide}. Unterwegs zeigt dir eine gestrichelte Linie, wie weit deine Höhe noch reicht.`,
  fly: 'Die LS 4 ist schon auf bestes Gleiten eingestellt. Lass sie in Ruhe: Nase hoch, Nase runter, Bremsklappen und Kreise machen deinen Weg kürzer.',
  goal: `Gleite aus ${HEIGHT} m Höhe zum Flugplatz in ${GOAL}\u00a0km`,
  success: (game) => {
    const left = Math.round(glideOf(game).height / 10) * 10;
    return `${left < 40 ? 'Das war knapp' : `Du hast sogar noch ${left} m Höhe`}. Die K 8 kommt von dort oben nur ${number(rivalFlight().at(-1)!.km)} km weit. Aus 1.000 m schafft sie ${OTHER.polar.glide}\u00a0km, die LS 4 rund 40 und die eta ${BEST.polar.glide}.`;
  },
  failures: {
    ground: 'Die Höhe war zu früh aufgebraucht. Nase hoch, Nase runter, Klappen und Kreise kosten Strecke. Lass die LS 4 diesmal einfach gleiten.',
    late: 'Das hat zu lange gedauert. Flieg geradeaus und lass die LS 4 einfach gleiten.',
  },
  weather: 'blue',
  seed: 9,
  // Ganz eben, damit die Rechnung Höhe mal Gleitzahl überall genau aufgeht.
  // Ganz ohne Hang und Straße stünde auf den ersten Abschnitten ein Hang. Eine Straße trägt ohne Thermik nicht.
  region: { ...calm(REGIONS.heide), streets: 1, hills: [0, 0], plain: 0 },
  plane: { id: MINE.id },
  rival: { id: OTHER.id, name: 'K 8', pilot: () => () => NO_CONTROLS },
  style: 'own',
  pilot: (game) => () => {
    // Einmal kurz ziehen, damit man sieht, wie der Weg schrumpft, sonst gleiten lassen.
    const t = game.state.time - glide.time - TRY[0] - 1;
    return { ...NO_CONTROLS, stick: t > 0 && t < TRY_SECONDS ? 1 : 0 };
  },
  time: 2 * TUNING.day.secondsPerHour,
  longest: 60,
  start: (game) => ({ x: startX(game), alt: HEIGHT }),
  progress: (game) => clamp(glideOf(game).km / GOAL, 0, 1),
  end: () => Infinity,
  coach: (game) => {
    const { glider: g, phase, time } = game.state;
    if (phase === 'circling') return 'Im Kreis kommst du nicht voran. Weiter geradeaus: → oder „Weiter“';
    if (g.brakes > 0.2) return 'Klappen rein! Damit kommst du kaum noch voran';
    const t = time - glide.time;
    const ratio = g.speed / g.plane!.bestSpeed;
    if (ratio < 0.9) return 'Zu langsam, dein Weg wird kürzer. Loslassen, dann holt sie sich die Fahrt zurück';
    if (ratio > 1.12) return 'Zu schnell, das frisst Höhe. Loslassen, dann wird sie von selbst langsamer';
    const { height, reach } = glideOf(game);
    if (reach < GOAL) return 'Das wird knapp. Jetzt nichts mehr verschenken und ruhig weitergleiten';
    if (height < 130) return 'Auch dicht über dem Boden nicht ziehen: Deine Höhe reicht';
    if (t < TRY[0]) return 'Nichts drücken: Die LS 4 gleitet von selbst am besten';
    if (t < TRY[1]) return 'Kleiner Versuch: Nase kurz hoch, dann loslassen. Was macht dein Weg im Bild?';
    if (t < 17) return 'Die K 8 sinkt etwa so schnell wie du, kommt dabei aber langsamer voran';
    return 'Deine Linie endet hinter dem Ziel: Die Höhe reicht. Lass sie gleiten';
  },
};
