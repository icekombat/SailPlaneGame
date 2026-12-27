import { cloudBase } from '../air/day';
import { streetOnLeg } from '../air/streets';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { only, told, type FlightLesson } from './lesson';

const path = (game: Game) => streetOnLeg(game.world, 0)!;

export const street: FlightLesson = {
  ...told('street'),
  keys: ['up', 'down', 'action', 'exit'],
  weather: 'cumulus',
  seed: 3,
  region: only(REGIONS.heide, 'streets'),
  style: 'straight',
  time: 2 * TUNING.day.secondsPerHour,
  start: (game) => ({ x: path(game).from - 300, alt: cloudBase(13, game.world.region) * 0.82 }),
  progress: (game) => {
    const { from, to } = path(game);
    return clamp((game.state.glider.x - from) / (to - 500 - from), 0, 1);
  },
  end: () => Infinity,
  floor: (game) => cloudBase(13, game.world.region) * TUNING.street.lowest,
  coach: (game) => {
    const { glider: g, phase, hour } = game.state;
    if (phase === 'circling') return 'Kreisen ist hier nicht nötig. Flieg weiter geradeaus';
    if (g.alt < cloudBase(hour, game.world.region) * TUNING.street.fullFrom) return 'Du wirst tief. Weiter oben trägt die Straße besser: Nimm die Nase hoch';
    return g.lift > 20 ? 'Die ganze Reihe trägt: Einfach geradeaus bleiben' : 'Voraus beginnt die Wolkenstraße. Bleib hoch';
  },
};
