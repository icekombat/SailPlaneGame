import { REGIONS } from '../config/regions';
import { above, circling, CLIMB, climbed, FIRST, only, START, told, type FlightLesson } from './lesson';

export const blue: FlightLesson = {
  ...told('blue'),
  keys: ['up', 'down', 'action', 'exit'],
  weather: 'blue',
  seed: 11,
  region: only(REGIONS.rhoen, 'streets'),
  style: 'circle',
  time: 0,
  start: (game) => above(game, FIRST - 1500, START),
  progress: (game) => climbed(game, START, CLIMB),
  end: () => FIRST + 1300,
  coach: (game, action) => {
    const { glider: g } = game.state;
    return circling(game, action)
      ?? (g.lift > 35 ? `Hier steigt es! ${action}: einkreisen` : g.x < FIRST ? 'Keine Wolke am Himmel. Siehst du die Bussarde kreisen? Flieg zu ihnen' : 'Du bist schon durch den Aufwind hindurch');
  },
};
