import { REGIONS } from '../config/regions';
import { above, circling, CLIMB, climbed, FIRST, only, START, told, type FlightLesson } from './lesson';

/** Platzhalter, bis die Lektion gebaut ist */
export const circle: FlightLesson = {
  ...told('circle'),
  keys: ['up', 'down', 'action', 'exit'],
  pace: 0.7,
  plane: { id: 'ask21' },
  weather: 'cumulus',
  seed: 7,
  region: only(REGIONS.heide, 'streets'),
  style: 'circle',
  time: 0,
  start: (game) => above(game, FIRST - 1500, START),
  progress: (game) => climbed(game, START, CLIMB),
  end: () => FIRST + 1300,
  coach: (game, action) => circling(game, action) ?? (game.state.glider.lift > 35 ? `Es steigt! ${action}: kreisen` : 'Flieg geradeaus, gleich steigt die Luft'),
};
