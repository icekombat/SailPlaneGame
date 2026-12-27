import { cloudBase } from '../air/day';
import { streetClouds, streetOnLeg } from '../air/streets';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { aloneSince, only, told, type FlightLesson } from './lesson';

const path = (game: Game) => streetOnLeg(game.world, 0)!;
const base = (game: Game) => cloudBase(game.state.hour, game.world.region);
/** Ende der Übung, kurz vor der letzten Wolke */
const finish = (game: Game) => path(game).to - 500;
const startAlt = (game: Game) => cloudBase(13, game.world.region) * 0.8;

/** Straße: nicht kreisen, geradeaus steigen. Mehr nicht. */
export const street: FlightLesson = {
  ...told('street'),
  keys: ['up', 'down', 'action', 'exit'],
  pace: 0.7,
  weather: 'cumulus',
  seed: 3,
  region: only(REGIONS.heide, 'streets'),
  style: 'straight',
  time: 2 * TUNING.day.secondsPerHour,
  start: (game) => ({ x: path(game).from - 200, alt: startAlt(game) }),
  steps: [
    { say: 'Siehst du die Wolken? Sie stehen hintereinander wie an einer Schnur.', wait: 'ok' },
    {
      say: 'Es steigt, aber diesmal kreist du nicht. Bleib einfach geradeaus.', spot: 'vario', wait: 'ok',
      when: ({ state: { glider: g } }) => g.lift > 40 && g.vario > 0,
    },
    {
      say: 'Schau auf die Höhe: geradeaus, und trotzdem hoch. So fliegst du weiter.', spot: 'alt', wait: 'ok',
      // Erst wenn man den Gewinn wirklich sieht
      when: (game) => game.state.glider.alt > startAlt(game) + 60,
    },
  ],
  marks: (game) => {
    const clouds = streetClouds(path(game));
    const low = base(game) - 130;
    const end = { kind: 'arrow' as const, x: finish(game), alt: low, text: 'Bis hier' };
    // Am Anfang zeigt der Lehrer auf die Schnur aus Wolken.
    if (game.state.glider.x > path(game).from) return [end];
    return [...clouds.slice(0, 3).map((x, i) => ({ kind: 'arrow' as const, x, alt: low, text: `${i + 1}` })), end];
  },
  progress: (game) => {
    const { from } = path(game);
    // Geschafft ist man erst, wenn auch alles gesagt ist.
    return clamp((game.state.glider.x - from) / (finish(game) - from), 0, aloneSince(game) === null ? 0.99 : 1);
  },
  end: (game) => (aloneSince(game) === null ? finish(game) : Infinity),
  floor: (game) => cloudBase(13, game.world.region) * TUNING.street.lowest,
  longest: 45,
  success: (game) => {
    const gain = Math.round((game.state.glider.alt - startAlt(game)) / 10) * 10;
    return gain >= 40 ? `Ohne einen Kreis bist du ${gain} m höher als beim Start.` : 'Die ganze Reihe geradeaus, ohne einen einzigen Kreis. Gut gemacht!';
  },
  failures: {
    past: 'Die Reihe ist zu Ende. Lass {down} los, dann steigst du höher.',
    low: 'Du bist zu tief geraten. Lass {down} los, dann trägt dich die Straße.',
    ground: 'Unten angekommen. Lass {down} los und bleib unter den Wolken.',
    late: 'Kreisen hält dich auf der Stelle. Drück {exit} und flieg geradeaus.',
  },
  coach: (game) => {
    const { glider: g, phase } = game.state;
    if (phase === 'circling') return 'Kreisen brauchst du hier nicht. Drück {exit} und flieg geradeaus.';
    if (g.alt < base(game) * TUNING.street.fullFrom) return 'Du wirst tief: Lass {down} los oder halte {up}.';
    if (g.alt > base(game) - 90) return 'Ganz oben! Gleich steckst du in der Wolke. Halte kurz {down}.';
    if (g.vario < -10) return 'Du sinkst. Lass los, dann trägt die Straße wieder.';
    return 'Bleib einfach geradeaus unter den Wolken.';
  },
};
