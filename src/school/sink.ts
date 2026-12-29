import type { Thermal } from '../air/air';
import { cloudBase } from '../air/day';
import { REGIONS } from '../config/regions';
import type { Game } from '../core/game';
import { performanceOf } from '../flight/polar';
import type { Mark } from './marks';
import { above, only, told, type FlightLesson } from './lesson';

/** Aufwinde nur für die ersten Übungen: breit, ortsfest, unvergänglich und in gleichem Abstand. */
export interface Lifts {
  /** Mitte des ersten */
  first: number;
  gap: number;
  /** Versatz in die Tiefe, zählt nur beim Kreisen */
  z: number;
  strength: number;
  radius: number;
}

/** Ersetzt die Aufwinde dieses Flugs. Wolke, Säule, Kreis und Steigen liegen dadurch genau aufeinander. */
export function setLifts({ air }: Game, { first, gap, z, strength, radius }: Lifts): void {
  const bart = (k: number): Thermal => ({ id: k + 1, x: first + k * gap, z, strength, radius, period: 1e9, offset: 0.4 });
  air.thermalsBetween = (x0, x1) => {
    const out: Thermal[] = [];
    for (let k = Math.max(0, Math.ceil((x0 - first) / gap)); first + k * gap <= x1; k++) out.push(bart(k));
    return out;
  };
  air.core = ({ x }) => ({ x, z });
}

/** Abstand zur nächsten Mitte, negativ davor */
export function offset({ state }: Game, { first, gap }: Lifts): number {
  const { x } = state.glider;
  return x - (first + Math.max(0, Math.round((x - first) / gap)) * gap);
}

/** Die leuchtende Säule steht genau dort, wo die Luft steigt. */
export function column(game: Game, x: number, half: number, lift = 1): Mark {
  const from = game.world.heightAt(x);
  return { kind: 'column', x, half, from, to: Math.max(cloudBase(game.state.hour, game.world.region), from + 1100), lift };
}

export const SINK: Lifts = { first: 3600, gap: 2400, z: 0, strength: 195, radius: 280 };
/** Halbe Breite der Säule: bis hierhin steigt man geradeaus. */
export const HALF = 480;
const HEIGHT = 800;
const END = SINK.first + 2 * SINK.gap + 600;

const x = (game: Game) => game.state.glider.x;
/** Mitten im nächsten Aufwind ab `from` */
const inside = (game: Game, from: number) => x(game) > from && Math.abs(offset(game, SINK)) < 120;
/** Weit genug zwischen zwei Aufwinden */
const between = (game: Game, from: number, clear: number) => x(game) > from && Math.abs(offset(game, SINK)) > clear;

const ANSWERS = ['Ja, ich steige', 'Nein, ich sinke'] as const;
const LISTEN = 'Die Zahl hat ein Plus. Du steigst und kannst ein helles Piepen hören.';
const QUIET = 'Die Zahl hat ein Minus. Der Zeiger hängt unten, du sinkst.';
const question = (say: string, up: boolean, when: (game: Game) => boolean) =>
  ({ say, spot: 'vario', wait: 'answer', options: ANSWERS, right: up ? 0 : 1, wrong: up ? LISTEN : QUIET, when }) as const;

/** Du sinkst immer ein wenig. Steigt die Luft schneller, steigst du mit. */
export const sink: FlightLesson = {
  ...told('sink'),
  keys: ['up', 'down'],
  pace: 0.6,
  plane: { id: 'ask21' },
  // Ohne Wolken: Die Aufwinde ohne Säule verraten sich nur durch Ton und Zeiger.
  weather: 'blue',
  seed: 7,
  region: { ...only(REGIONS.heide, 'streets'), streets: 0, gaps: 0, base: 2 },
  style: 'straight',
  time: 0,
  start: (game) => {
    setLifts(game, SINK);
    return above(game, 0, HEIGHT);
  },
  steps: [
    { say: 'Schau auf die Höhe: Du sinkst langsam. Das ist beim Segelfliegen ganz normal.', spot: 'alt', wait: 'ok', when: (game) => game.state.time > 4 },
    { say: 'Siehst du die leuchtende Luft? Dort steigt sie nach oben, flieg hindurch.', until: (game) => inside(game, SINK.first - SINK.gap / 2) },
    { say: 'Der Zeiger geht hoch, die Zahl hat ein Plus. Du steigst und hörst mit Ton ein helles Piepen.', spot: 'vario', wait: 'ok' },
    {
      say: 'Und jetzt? Schau auf den Zeiger.', spot: 'vario', wait: 'answer', options: ['Ich steige', 'Ich sinke'], right: 1,
      wrong: 'Schau genau: Der Zeiger zeigt nach unten.', when: (game) => between(game, SINK.first, 750),
    },
    question('Jetzt leuchtet die Luft nicht mehr. Steigst du gerade?', true, (game) => inside(game, SINK.first + SINK.gap / 2)),
    question('Und jetzt? Steigst du gerade?', false, (game) => between(game, SINK.first + SINK.gap, 900)),
    question('Letzte Frage: Steigst du gerade?', true, (game) => inside(game, SINK.first + 1.5 * SINK.gap)),
  ],
  marks: (game) => (x(game) < SINK.first + HALF + 300 ? [column(game, SINK.first, HALF)] : []),
  progress: (game) => Math.min(1, x(game) / END),
  end: () => Infinity,
  failures: {
    ground: 'Unten angekommen! Lass {down} los, dann sinkst du viel langsamer.',
    late: 'Das hat lange gedauert. Flieg einfach geradeaus, die Aufwinde kommen von selbst.',
  },
  coach: (game) => {
    const { glider: g } = game.state;
    const fast = g.speed / performanceOf(g).bestSpeed;
    if (fast > 1.3) return 'Lass {down} los: Dann sinkst du viel langsamer';
    if (fast < 0.8) return 'Lass {up} los: So fliegst du am ruhigsten';
    return g.reading > 4 ? 'Ein Plus! Du steigst.' : g.reading > -10 ? 'Du hältst gerade deine Höhe' : 'Ein Minus. Du sinkst ein wenig.';
  },
};
