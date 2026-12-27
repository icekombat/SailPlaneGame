import type { Thermal } from '../air/air';
import { REGIONS } from '../config/regions';
import { CALM } from '../config/rules';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { NO_CONTROLS } from '../core/state';
import { above, circling, climbed, CLIMB, only, told, type FlightLesson } from './lesson';

/** Vorn zerfallen die Wolken, in der zweiten Reihe stehen frische. */
const PRALL = { period: 1e9, offset: 0.4 };
const ZERRUPFT = { period: 1e9, offset: 0.72 };
const bart = (id: number, x: number, strength: number, life: typeof PRALL): Thermal =>
  ({ id, x, z: TUNING.circle.radius * 1.5, strength, radius: 240, ...life });

export const ROWS: readonly (readonly Thermal[])[] = [
  [bart(1, 2300, 150, ZERRUPFT), bart(2, 5000, 150, ZERRUPFT), bart(3, 8200, 150, ZERRUPFT)],
  [bart(11, 3600, 190, PRALL), bart(12, 7000, 190, PRALL), bart(13, 10400, 190, PRALL)],
];
const START = 700;
/** Ab hier steht man nahe genug an der ersten frischen Wolke */
const UNDER = 3300;

function setRows({ air }: Game): void {
  air.thermalsBetween = (from, to, lane = 0) => ROWS[lane].filter((t) => t.x >= from && t.x <= to);
  air.core = ({ x, z }) => ({ x, z });
}

/** Vor dem passenden Schritt wirken Wechsel und Kreisen noch nicht, sonst liefe die Übung aus dem Tritt. */
function holdKeys(game: Game): void {
  const step = game.step.bind(game);
  game.step = (controls, dt) => {
    const { glider: g, phase } = game.state;
    const early = phase === 'flying' && g.x < 500;
    return step(early ? { ...controls, side: false, action: false } : controls, dt);
  };
}

const there = (game: Game) => game.state.glider.lane === 1;

/** Zwei Wolkenreihen: Wechsle rechtzeitig dorthin, wo es besser aussieht. */
export const weg: FlightLesson = {
  ...told('weg'),
  keys: ['up', 'down', 'side', 'action', 'exit'],
  pace: 0.7,
  plane: { id: 'ask21' },
  rules: { ...CALM, lanes: true },
  weather: 'cumulus',
  seed: 7,
  region: { ...only(REGIONS.heide, 'streets'), streets: 0, gaps: 0, base: 1.3 },
  style: 'own',
  time: 0,
  start: (game) => {
    setRows(game);
    holdKeys(game);
    return above(game, 0, START);
  },
  steps: [
    { say: 'Die Wolke vor dir ist zerrupft. Darunter steigt nichts mehr.', wait: 'ok', when: (game) => game.state.glider.x > 500 },
    { say: 'Siehst du die pralle Wolke tiefer im Bild? Sie steht weiter hinten.', spot: 'lanes', wait: 'ok' },
    { say: 'Drück {side}. Dann fliegst du hinüber in ihre Reihe.', key: 'side', spot: 'lanes', wait: 'key', wrong: 'Fast! Diesmal brauchst du {side}.' },
    { say: 'Jetzt ist ihre Wolke groß und vorn. Flieg einfach hin.', until: (game) => there(game) && game.state.glider.x > UNDER },
    {
      say: 'Es steigt! Drück {action} und kreise.', key: 'action', spot: 'vario', wait: 'key', wrong: 'Fast! Diesmal brauchst du {action}.',
      when: (game) => there(game) && game.state.phase === 'flying' && game.state.glider.lift > 90,
    },
  ],
  progress: (game) => climbed(game, START, CLIMB),
  end: () => ROWS[1][2].x + 900,
  longest: 90,
  pilot: (game) => {
    const s = game.state;
    let last = 0;
    return () => {
      const g = s.glider;
      const c = { ...NO_CONTROLS };
      if (s.phase === 'flying') {
        if ((g.laneTarget ?? 0) === 0 && g.x > 700) c.side = true;
        c.action = g.lift > 90 && g.lift < last;
        last = g.lift;
      }
      return c;
    };
  },
  failures: {
    past: 'Du bist an den frischen Wolken vorbei. Kreise, sobald es steigt.',
    ground: 'Unten angekommen! Wechsle früh in die Reihe mit prallen Wolken.',
    late: 'Das hat lange gedauert. Kreise unter der prallen Wolke.',
  },
  coach: (game, action) => {
    const g = game.state.glider;
    const kreisen = circling(game, action);
    if (kreisen) return kreisen;
    if (g.reading > 20) return `Es steigt! ${action}: kreisen`;
    if ((g.laneTarget ?? 0) === 0) return 'Hier sind die Wolken zerrupft. {side}: andere Reihe';
    return 'Richtige Reihe! Flieg bis unter die Wolke';
  },
};
