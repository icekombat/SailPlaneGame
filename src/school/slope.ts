import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { ridgeOnLeg } from '../world/ridges';
import { above, only, told, type FlightLesson } from './lesson';

const ridge = (game: Game) => ridgeOnLeg(game.world, 0)!;

export const slope: FlightLesson = {
  ...told('slope'),
  keys: ['up', 'down', 'action', 'exit'],
  weather: 'windy',
  seed: 5,
  region: only(REGIONS.rhoen, 'ridges'),
  style: 'slope',
  time: 2 * TUNING.day.secondsPerHour,
  start: (game) => above(game, ridge(game).from - 500, 330),
  progress: (game) => {
    const { from, to } = ridge(game);
    return clamp((game.state.glider.x - from) / (to - 900 - from), 0, 1);
  },
  end: () => Infinity,
  coach: (game) => {
    const { glider: g, phase } = game.state;
    const agl = g.alt - game.world.heightAt(g.x);
    if (phase === 'circling') return 'Am langen Hang brauchst du nicht zu kreisen. Flieg weiter geradeaus';
    if (g.x < ridge(game).from + 400) return 'Voraus trifft der Wind auf den Hang und muss nach oben';
    if (agl < 90) return 'Vorsicht, sehr tief! Nase hoch';
    return agl > 330 ? 'Zu hoch: Dichter am Hang trägt der Wind besser' : 'Der Wind trägt dich. Folge dem Gelände';
  },
};
