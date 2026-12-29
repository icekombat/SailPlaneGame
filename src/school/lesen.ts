import type { ThermalStage } from '../air/air';
import { cloudBase } from '../air/day';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp, lerp } from '../core/math';
import { circleAdvice, place, STRONG, type Placed } from './cloud';
import { NO_CONTROLS } from '../core/state';
import { above, circling, CLIMB, climbed, START, told, type FlightLesson } from './lesson';

/** So lange schaut man den Wolken zu. In dieser Zeit zerfällt die große und die kleine wächst. */
export const WATCH = 10;

const FIRST_X = 2700;
/** Von hier aus liegen alle drei Wolken im Bild, auch am Handy. */
const FROM = FIRST_X - 700;
const SINK = -TUNING.air.decaySink;
/** Höher als sonst: Das Zuschauen im Kreis kostet schon gut 200 Meter. */
const HIGH = 750;

/** 0 vor `from`, 1 nach `to`, dazwischen gleichmäßig */
const ramp = (time: number, from: number, to: number) => clamp((time - from) / (to - from), 0, 1);

/** Lebenslauf je Wolke. Er hängt nur von der Zeit ab, so ergibt Zurückspulen wieder dasselbe Bild. */
export const LIVES: Record<'ragged' | 'big' | 'young', (time: number) => ThermalStage> = {
  ragged: (t) => ({ lift: SINK, growth: 0.8, fray: lerp(0.7, 0.9, ramp(t, 0, 30)), alpha: lerp(1, 0.55, ramp(t, 0, 30)) }),
  big: (t) => ({
    lift: lerp(0.4, SINK, ramp(t, 0, WATCH * 0.8)),
    growth: 1,
    fray: lerp(0.12, 0.66, ramp(t, 1, WATCH)) + 0.2 * ramp(t, WATCH, 40),
    alpha: 1 - 0.35 * ramp(t, WATCH, 40),
  }),
  young: (t) => ({ lift: lerp(0.6, 1, ramp(t, 0, WATCH)), growth: lerp(0.08, 0.66, ramp(t, 0, WATCH)) + 0.3 * ramp(t, WATCH, 40), fray: 0, alpha: 1 }),
};

export type Aging = Placed & { life: (time: number) => ThermalStage };

const thermal = (id: number, dx: number, strength: number, radius: number, life: Aging['life']): Aging =>
  ({ id, x: FROM + dx, z: TUNING.circle.radius * 1.5, strength, radius, period: 1, offset: 0, stage: life(0), life });

/** Zerrupft, groß und alt, klein und jung: Die junge steht am weitesten weg, bis dahin ist sie gewachsen. */
export const CLOUDS: readonly Aging[] = [
  thermal(3, -80, 70, 110, LIVES.ragged),
  thermal(8, 670, 135, 170, LIVES.big),
  thermal(5, 1460, 165, 240, LIVES.young),
];
export const GOOD = 2;
const young = CLOUDS[GOOD];

const inCloud = (game: Game) => cloudBase(game.state.hour, game.world.region) + 40;
/**
 * Die Übung beginnt im Kreis: Geradeaus wäre man in wenigen Sekunden an allen Wolken vorbei.
 * Der erste Rechenschritt dreht ein, ohne dass man dafür etwas drücken muss.
 */
function startCircling(game: Game): void {
  const step = game.step.bind(game);
  game.step = (controls, dt) => step(game.state.phase === 'flying' && game.state.time === lesen.time ? { ...controls, action: true } : controls, dt);
}

/** Noch dort, wo zugeschaut wird, oder unter einer alten Wolke */
const early = (cx: number) => cx < young.x - 450;

/** Solange zugeschaut und gefragt wird, stehen Nummern an den Wolken. */
const numbered = (game: Game) => game.state.time - lesen.time < WATCH + 0.05;

export const lesen: FlightLesson = {
  ...told('lesen'),
  keys: ['up', 'down', 'action', 'exit'],
  pace: 0.65,
  plane: { id: 'ask21' },
  weather: 'cumulus',
  seed: 7,
  region: { ...REGIONS.heide, streets: 0, ridges: 0 },
  style: 'own',
  time: 0,
  start: (game) => {
    place(game, CLOUDS);
    game.air.stage = (t, time) => (t as Aging).life(time - lesen.time);
    startCircling(game);
    return above(game, FROM, HIGH);
  },
  steps: [
    { say: 'Siehst du die drei Wolken? Jede ist anders alt.', wait: 'ok' },
    { say: 'Wir kreisen und schauen zu. Die große zerfällt, die kleine wächst.', until: (game) => game.state.time - lesen.time >= WATCH },
    {
      say: 'Welche Wolke trägt noch, wenn du da bist?',
      wait: 'answer',
      options: ['1', '2', '3'],
      right: GOOD,
      wrong: 'Die ist bald vorbei. Welche ist unten glatt und wächst?',
    },
    {
      say: 'Genau, die junge! Drück {exit} und flieg zu ihr.', key: 'exit', wait: 'key', wrong: 'Fast! Diesmal brauchst du {exit}.',
      until: (game) => game.state.phase === 'flying' && game.state.glider.x > young.x - 900,
    },
  ],
  marks: (game) => {
    const { phase, glider: g } = game.state;
    if (numbered(game)) return CLOUDS.map((t, i) => ({ kind: 'arrow', x: t.x, alt: inCloud(game), text: `${i + 1}` }));
    return phase === 'flying' && g.x < young.x - 250 ? [{ kind: 'arrow', x: young.x, alt: inCloud(game), text: 'Jung' }] : [];
  },
  pilot: (game) => {
    const s = game.state;
    let last = 0;
    return () => {
      const g = s.glider;
      const c = { ...NO_CONTROLS };
      if (s.phase === 'flying') {
        c.action = g.lift > 60 && g.lift < last;
        last = g.lift;
      } else if (s.phase === 'circling') {
        const circle = s.circle!;
        if (early(circle.cx)) c.exit = s.time - lesen.time >= WATCH;
        else if (circle.time > 2.2) {
          const known = circle.samples.filter((v): v is number => v !== null);
          const top = Math.max(...known);
          const low = Math.min(...known);
          c.action = top - low > 25 && g.reading > top - (top - low) * 0.08;
        }
      }
      return c;
    };
  },
  // Der Balken füllt sich erst bei der jungen Wolke, sonst liefe er beim Zuschauen rückwärts.
  progress: (game) => (early(game.state.glider.x) ? 0 : climbed(game, START, CLIMB)),
  end: () => young.x + 700,
  longest: 90,
  success: 'Du hast die junge Wolke gewählt und bist darunter gestiegen.',
  failures: {
    past: 'Du bist an der jungen Wolke vorbei. Drück {action}, sobald es steigt.',
    ground: 'Unten angekommen! Flieg geradeaus zur jungen Wolke und kreise erst dort.',
    late: 'Das hat lange gedauert. Kreise unter der jungen Wolke, nicht unter alten.',
  },
  coach: (game, action) => {
    const { phase, circle, glider: g } = game.state;
    if (phase === 'circling') {
      // Unter den alten Wolken hilft kein Zentrieren, das sagt der Lehrer gleich.
      if (early(circle!.cx)) return circle!.time > 2 ? `Hier steigt nichts, die Wolke ist alt. {exit}: weiter` : circling(game, action)!;
      return circleAdvice(game, action, young.x);
    }
    if (g.lift > STRONG) return `Es steigt! ${action}: einkreisen`;
    if (g.x > young.x + 250) return 'Vorbei! Gleich probieren wir es noch einmal';
    if (g.x > young.x - 450) return 'Gleich steigt es. Hör auf den Ton';
    return 'Flieg geradeaus zur jungen Wolke';
  },
};
