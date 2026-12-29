import { REGIONS } from '../config/regions';
import { NO_CONTROLS } from '../core/state';
import { above, calm, told, type FlightLesson } from './lesson';

/** Platzhalter, wird noch gebaut. */
export const schauer: FlightLesson = {
  ...told('schauer'),
  keys: ['up', 'down'],
  weather: 'cumulus',
  seed: 7,
  region: calm(REGIONS.heide),
  style: 'own',
  time: 0,
  start: (game) => above(game, 0, 700),
  progress: () => 0,
  end: () => 6000,
  pilot: () => () => NO_CONTROLS,
  coach: () => 'Flieg ruhig geradeaus',
};
