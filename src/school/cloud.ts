import type { Air, Thermal, ThermalStage } from '../air/air';
import { cloudBase } from '../air/day';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { above, aloneSince, circling, CLIMB, climbed, START, told, type FlightLesson } from './lesson';

/** Ein Aufwind, den die Übung selbst hinstellt. Er altert nicht, so bleibt das Bild, wie es ist. */
export type Placed = Thermal & { stage: ThermalStage };

/**
 * Ersetzt in diesem einen Spiel die Aufwinde. Von selbst stehen sie 2,7 km auseinander,
 * so passen nie drei Wolken ins Bild, erst recht nicht am Handy.
 */
export function place(game: Game, thermals: readonly Placed[]): void {
  const air: Air = game.air;
  air.thermalsBetween = (from, to) => thermals.filter((t) => t.x >= from && t.x <= to);
  air.stage = (t) => (t as Placed).stage;
}

/** Ab diesem Steigen lohnt sich das Einkreisen. */
export const STRONG = 70;

/** Rat beim Kreisen. `x`: wo der Aufwind steht, den man nehmen soll. */
export function circleAdvice(game: Game, action: string, x: number): string {
  const { circle } = game.state;
  const known = circle!.samples.filter((v): v is number => v !== null);
  const mean = known.reduce((sum, v) => sum + v, 0) / Math.max(1, known.length);
  if (circle!.time > TUNING.circle.period && mean < 8) {
    if (circle!.cx < x - 330) return `Hier steigt nichts. {exit}: weiter geradeaus`;
    if (circle!.cx > x + 330) return `Zu weit geflogen. {exit}, dann probieren wir es neu`;
    return `Schwach hier. Beim höchsten Ton ${action}: So rückst du näher`;
  }
  return circling(game, action)!;
}

const FIRST_X = 2700;
/** Von hier aus liegen alle drei Wolken im Bild, auch am Handy. */
const FROM = FIRST_X - 700;

const RAGGED: ThermalStage = { lift: -TUNING.air.decaySink, growth: 0.85, fray: 0.72, alpha: 1 };
const FADING: ThermalStage = { lift: -TUNING.air.decaySink, growth: 0.95, fray: 0.66, alpha: 1 };
const PRALL: ThermalStage = { lift: 1, growth: 0.62, fray: 0, alpha: 1 };

const thermal = (id: number, dx: number, strength: number, radius: number, stage: ThermalStage): Placed =>
  ({ id, x: FROM + dx, z: TUNING.circle.radius * 1.5, strength, radius, period: 1, offset: 0, stage });

/** Zwei zerfallen, die dritte trägt. Ihr Aufwind ist breit, damit auch spätes Einkreisen gelingt. */
export const CLOUDS: readonly Placed[] = [
  thermal(3, -20, 135, 128, RAGGED),
  thermal(8, 740, 135, 128, FADING),
  thermal(5, 1520, 162, 240, PRALL),
];
export const GOOD = 2;
const good = CLOUDS[GOOD];

/** Der Pfeil zeigt in die Wolke, nicht darüber: Oben läge sein Schild sonst hinter der Uhr. */
const inCloud = (game: Game) => cloudBase(game.state.hour, game.world.region) + 100;

export const cloud: FlightLesson = {
  ...told('cloud'),
  keys: ['up', 'down', 'action', 'exit'],
  pace: 0.65,
  plane: { id: 'ask21' },
  weather: 'cumulus',
  seed: 7,
  region: { ...REGIONS.heide, streets: 0, ridges: 0 },
  style: 'circle',
  time: 0,
  start: (game) => {
    place(game, CLOUDS);
    return above(game, FROM, START);
  },
  steps: [
    {
      say: 'Welche Wolke trägt? Such die pralle mit glatter Unterseite.',
      wait: 'answer',
      options: ['1', '2', '3'],
      right: GOOD,
      wrong: 'Die ist ganz zerrupft. Welche ist dicht und unten glatt?',
    },
    { say: 'Genau, flieg darunter. Diesmal leuchtet die Luft nicht.', until: (game) => game.state.phase === 'circling' || game.state.glider.x > good.x - 850 },
  ],
  marks: (game) => {
    const { phase, time, glider: g } = game.state;
    // Solange gefragt wird, steht die Zeit noch am Anfang.
    if (time === cloud.time) return CLOUDS.map((t, i) => ({ kind: 'arrow', x: t.x, alt: inCloud(game), text: `${i + 1}` }));
    return phase === 'flying' && g.x < good.x - 250 ? [{ kind: 'arrow', x: good.x, alt: inCloud(game), text: 'Hier' }] : [];
  },
  progress: (game) => climbed(game, START, CLIMB),
  end: () => good.x + 700,
  longest: 60,
  success: 'Du hast die richtige Wolke gewählt und bist darunter gestiegen.',
  failures: {
    past: 'Du bist an der guten Wolke vorbei. Drück {action}, sobald der Ton hell wird.',
    ground: 'Unten angekommen! Flieg geradeaus zur prallen Wolke und kreise erst dort.',
    late: 'Das hat lange gedauert. Drück beim höchsten Ton {action}, dann steigst du schneller.',
  },
  coach: (game, action) => {
    const { phase, glider: g } = game.state;
    if (phase === 'circling') return circleAdvice(game, action, good.x);
    if (g.lift > STRONG) return `Es steigt! ${action}: einkreisen`;
    if (g.x > good.x + 250) return 'Vorbei! Gleich probieren wir es noch einmal';
    if (g.x > good.x - 450) return 'Gleich steigt es. Hör auf den Ton';
    const under = CLOUDS.some((t, i) => i !== GOOD && Math.abs(t.x - g.x) < 330);
    if (under && aloneSince(game) !== null) return 'Diese Wolke zerfällt. Flieg weiter zur prallen Wolke';
    return 'Flieg geradeaus zur prallen Wolke';
  },
};
