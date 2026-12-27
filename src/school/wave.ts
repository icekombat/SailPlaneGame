import { crestsOnLeg } from '../air/waves';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { ridgeOnLeg } from '../world/ridges';
import { above, climbed, told, type FlightLesson } from './lesson';

const ridge = (game: Game) => ridgeOnLeg(game.world, 0)!;
const crest = (game: Game) => crestsOnLeg(game.world, 0)[0];
const WAVE_GOAL = 2100;
const WAVE_START = 1150;

export const wave: FlightLesson = {
  ...told('wave'),
  keys: ['up', 'down', 'action', 'exit'],
  weather: 'windy',
  seed: 4,
  // Ohne Bärte dazwischen, hier geht es nur um die Welle.
  region: { ...REGIONS.alpen, thermals: 0 },
  style: 'wave',
  time: 2 * TUNING.day.secondsPerHour,
  start: (game) => above(game, ridge(game).to - 700, WAVE_START),
  progress: (game) => climbed(game, WAVE_START, WAVE_GOAL),
  end: (game) => crest(game).x + 1500,
  coach: (game, action) => {
    const { glider: g, phase } = game.state;
    const { x } = crest(game);
    if (phase === 'circling') return g.lift > 40 ? 'Ruhig wie Seide: Einfach weiterkreisen, es geht bis über die Wolken' : 'Hier trägt es kaum. Flieg weiter unter die Linsenwolke';
    if (g.lift > 60) return `Die Welle! ${action}: einkreisen`;
    return g.x < x ? 'Hinter dem Berg sinkt es zuerst. Flieg zügig zur Linsenwolke' : 'Du bist schon hinter der Welle';
  },
};
