import { cloudBase } from '../air/day';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import { circleAdvice, place, STRONG, type Placed } from './cloud';
import { above, CLIMB, climbed, START, told, type FlightLesson } from './lesson';

const SEG = TUNING.world.segmentSize;
/** Im Startwert liegen ab hier See, Wald und ein gelbes Feld hintereinander. */
export const LAKE = 4 * SEG;
export const FOREST = 5 * SEG;
export const FIELD = 6 * SEG;
/** Von hier sieht man alle drei, auch am Handy. */
const FROM = FOREST + 75;

export const WARM: Placed = {
  id: 2,
  x: FIELD + 400,
  z: TUNING.circle.radius * 1.5,
  strength: 160,
  radius: 240,
  period: 1,
  offset: 0,
  stage: { lift: 1, growth: 1, fray: 0, alpha: 1 },
};

export const blue: FlightLesson = {
  ...told('blue'),
  keys: ['up', 'down', 'action', 'exit'],
  pace: 0.65,
  plane: { id: 'ask21' },
  weather: 'blue',
  seed: 2010,
  region: { ...REGIONS.brandenburg, streets: 0, ridges: 0, ground: { field: 0.34, forest: 0.33, heath: 0, water: 0.33, village: 0 } },
  style: 'circle',
  time: 0,
  start: (game) => {
    place(game, [WARM]);
    return above(game, FROM, START);
  },
  steps: [
    {
      say: 'Heute ist keine Wolke da. Welcher Boden wird in der Sonne am heißesten?',
      wait: 'answer',
      options: ['See', 'Wald', 'trockenes Feld'],
      right: 2,
      wrong: 'Wasser und Wald bleiben kühl. Was wird in der Sonne richtig heiß?',
      // Ein Augenblick Flug, damit die Schilder am Boden den Vögeln Platz machen
      until: () => true,
    },
    { say: 'Und schau, dort kreisen Vögel. Sie sparen Kraft und lassen sich hochtragen.', wait: 'ok' },
  ],
  marks: (game) => {
    const { phase, time, glider: g } = game.state;
    const ground = (x: number, text: string) => ({ kind: 'arrow' as const, x, alt: game.world.heightAt(x) + 60, text });
    if (time === blue.time) return [ground(FROM - 420, 'See'), ground(FOREST + 650, 'Wald'), ground(WARM.x, 'Feld')];
    // So hoch ziehen die obersten Vögel ihre Kreise.
    const birds = cloudBase(game.state.hour, game.world.region) * 0.62 + 140;
    return phase === 'flying' && g.x < WARM.x - 250 ? [{ kind: 'arrow', x: WARM.x, alt: birds, text: 'Vögel' }] : [];
  },
  progress: (game) => climbed(game, START, CLIMB),
  end: () => WARM.x + 700,
  longest: 60,
  success: 'Die Vögel und das trockene Feld haben dir den Weg gezeigt.',
  failures: {
    past: 'Du bist an den Vögeln vorbei. Drück {action}, sobald der Ton hell wird.',
    ground: 'Unten angekommen! Flieg geradeaus zu den Vögeln und kreise erst dort.',
    late: 'Das hat lange gedauert. Drück beim höchsten Ton {action}, dann steigst du schneller.',
  },
  coach: (game, action) => {
    const { phase, glider: g } = game.state;
    if (phase === 'circling') return circleAdvice(game, action, WARM.x);
    if (g.lift > STRONG) return `Hier steigt es! ${action}: einkreisen`;
    if (g.x > WARM.x + 250) return 'Vorbei! Gleich probieren wir es noch einmal';
    if (g.x > WARM.x - 500) return 'Gleich bist du bei den Vögeln. Hör auf den Ton';
    return 'Flieg geradeaus zu den Vögeln über dem trockenen Feld';
  },
};
