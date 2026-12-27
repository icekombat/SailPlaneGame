import { REGIONS } from '../config/regions';
import { above, circling, CLIMB, climbed, FIRST, only, START, told, type FlightLesson } from './lesson';

export const cloud: FlightLesson = {
  ...told('cloud'),
  keys: ['up', 'down', 'action', 'exit'],
  weather: 'cumulus',
  seed: 7,
  region: only(REGIONS.heide, 'streets'),
  style: 'circle',
  time: 0,
  start: (game) => above(game, FIRST - 1500, START),
  progress: (game) => climbed(game, START, CLIMB),
  end: () => FIRST + 1300,
  coach: (game, action) => {
    const { glider: g } = game.state;
    return circling(game, action)
      ?? (g.lift > 35 ? `Es steigt! ${action}: einkreisen` : g.x < FIRST ? 'Dein Segelflugzeug sinkt immer ein wenig. Unter der Wolke voraus steigt die Luft' : 'Du bist schon durch den Aufwind hindurch');
  },
};
