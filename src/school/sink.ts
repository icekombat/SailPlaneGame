import { REGIONS } from '../config/regions';
import { clamp } from '../core/math';
import { above, FIRST, only, told, type FlightLesson } from './lesson';

const FROM = FIRST - 1500;
const TO = FIRST + 700;

/** Platzhalter, bis die Lektion gebaut ist */
export const sink: FlightLesson = {
  ...told('sink'),
  keys: ['up', 'down'],
  pace: 0.6,
  plane: { id: 'ask21' },
  weather: 'cumulus',
  seed: 7,
  region: only(REGIONS.heide, 'streets'),
  style: 'straight',
  time: 0,
  start: (game) => above(game, FROM, 700),
  progress: (game) => clamp((game.state.glider.x - FROM) / (TO - FROM), 0, 1),
  end: () => Infinity,
  coach: () => 'Achte auf den Ton: Wird er heller, steigst du',
};
