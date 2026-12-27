import { crestsOnLeg } from '../air/waves';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { peaksOf, ridgeOnLeg } from '../world/ridges';
import { climbed, told, type FlightLesson } from './lesson';

const ridge = (game: Game) => ridgeOnLeg(game.world, 0)!;
const crest = (game: Game) => crestsOnLeg(game.world, 0)[0];
/** Der letzte Gipfel vor der Welle. Dahinter drückt der Wind nach unten. */
const summit = (game: Game) => peaksOf(game.world, ridge(game)).at(-1)!;
const WAVE_GOAL = 2150;
const WAVE_START = 1150;
/** Höhe über dem Meer beim Start, knapp hinter dem Gipfel */
const START_ALT = 1150;
/** So hoch über Grund muss man an der Welle ankommen */
const FELT = 520;

/** Welle: Hinter dem Berg schwingt die Luft, erst hinab, dann ruhig hinauf. */
export const wave: FlightLesson = {
  ...told('wave'),
  keys: ['up', 'down', 'action', 'exit'],
  pace: 0.7,
  weather: 'windy',
  seed: 3,
  // Praktisch keine Thermik. Ein Rest bleibt, damit unten Haufenwolken stehen, über die man steigen kann.
  region: { ...REGIONS.alpen, thermals: 0.001 },
  style: 'wave',
  time: 2 * TUNING.day.secondsPerHour,
  start: (game) => ({ x: summit(game).x - 250, alt: START_ALT }),
  steps: [
    // Erst erleben: Gleich hinter dem Gipfel zeigt das Vario nach unten.
    // Kein „zügig hindurch“: Wer drückt, taucht tiefer ins Sinken und verliert mehr als er spart.
    {
      say: 'Hinter dem Berg geht es erst hinunter. Keine Angst, flieg geradeaus hindurch.', spot: 'vario', wait: 'ok',
      when: ({ state: { glider: g } }) => g.lift < -40,
    },
    // Erst hier ist die Linsenwolke auch auf dem Handy im Bild. Ohne „Verstanden“ bleibt die Blase flach genug, um sie nicht zu verdecken.
    {
      say: 'Es stürmt, aber die glatte Wolke steht ganz still. Darunter liegt die Welle.',
      when: (game) => game.state.glider.x > crest(game).x - 1500,
      until: (game) => game.state.glider.x > crest(game).x - 250,
    },
    {
      say: 'Merkst du, wie ruhig das ist? Drück {action}.', key: 'action', spot: 'vario', wait: 'key', wrong: 'Fast! Diesmal brauchst du {action}.',
      // Erst nahe an der Mitte trägt der Kreis wirklich
      when: (game) => game.state.glider.lift > 35 && game.state.glider.x > crest(game).x - 250,
    },
    { say: 'Bleib einfach im Kreis. Die Welle trägt dich über die Wolken.', until: (_, s) => s > 3.5 },
  ],
  marks: (game) => {
    const { x } = crest(game);
    return game.state.glider.x < x - 500 ? [{ kind: 'arrow', x, alt: 1500, text: 'Hier steigt es' }] : [];
  },
  progress: (game) => climbed(game, WAVE_START, WAVE_GOAL),
  end: (game) => crest(game).x + 1500,
  // Tiefer unten ist von der Welle nichts zu spüren.
  floor: (game) =>
    game.state.phase === 'flying' && game.state.glider.x > crest(game).x - 250 ? game.world.heightAt(game.state.glider.x) + FELT : 0,
  longest: 60,
  success: 'Ganz ohne Sonne, nur vom Wind: Du bist über den Wolken.',
  failures: {
    ground: 'Unten gelandet. Im Sinken nicht kreisen, sondern geradeaus weiterfliegen.',
    low: 'Zu tief für die Welle. Lass {down} los und flieg geradeaus.',
    past: 'Die Welle liegt hinter dir. Drück {action}, sobald es kräftig steigt.',
    late: 'Das dauerte lange. Kreise erst, wenn es kräftig steigt.',
  },
  coach: (game, action) => {
    const { glider: g, phase } = game.state;
    if (phase === 'circling') return g.lift > 40 ? 'Ruhig wie Seide: Einfach weiterkreisen.' : 'Hier trägt es nicht. Drück {exit} und flieg weiter.';
    if (g.lift > 60) return `Jetzt! ${action}: Kreise in der Welle.`;
    if (g.x > crest(game).x) return 'Du bist schon hinter der Welle.';
    if (g.lift < -30) return 'Es sinkt, das ist hier normal. Lass los und flieg weiter.';
    return 'Flieg weiter zur glatten Wolke.';
  },
};
