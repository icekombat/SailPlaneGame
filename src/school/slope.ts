import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { NO_CONTROLS } from '../core/state';
import { ridgeOnLeg } from '../world/ridges';
import { above, aloneSince, only, told, type FlightLesson } from './lesson';

const ridge = (game: Game) => ridgeOnLeg(game.world, 0)!;
const agl = ({ world, state: { glider: g } }: Game) => g.alt - world.heightAt(g.x);
/** Ende der Übung: Dahinter läuft der Berg aus. */
const finish = (game: Game) => ridge(game).to - 900;
/** Darüber trägt der Wind kaum noch, darunter kräftig, noch tiefer wird es eng. */
export const HIGH = 260;
export const NEAR = 200;
export const LOW = 80;

/** Hang: Der Wind muss über den Berg, bleib dicht dran. */
export const slope: FlightLesson = {
  ...told('slope'),
  // Kreisen bleibt gesperrt: Am Hang führt es nur in den Berg.
  keys: ['up', 'down'],
  pace: 0.65,
  weather: 'windy',
  seed: 5,
  // Keine Bärte und keine Wolken, hier trägt nur der Berg.
  region: { ...only(REGIONS.teuto, 'ridges'), thermals: 0 },
  style: 'own',
  time: 2 * TUNING.day.secondsPerHour,
  start: (game) => above(game, ridge(game).from - 100, 260),
  steps: [
    { say: 'Der Wind bläst gegen den Berg. Er muss nach oben, und du darfst mit.', wait: 'ok' },
    {
      say: 'Es steigt! Halte {up} und schau, was weiter oben passiert.', key: 'up', spot: 'vario', wait: 'key',
      wrong: 'Fast! Diesmal brauchst du {up}.',
      when: (game) => game.state.glider.vario > 40 && agl(game) < NEAR + 40,
      until: (game, s) => s > 1 && agl(game) > HIGH && game.state.glider.vario < 14,
    },
    {
      say: 'Hier oben trägt es kaum noch. Halte {down} und geh näher ran.', key: 'down', spot: 'vario', wait: 'key',
      // Meist hält man noch {up}, wenn das Spiel anhält.
      wrong: 'Lass {up} los und halte {down}.',
      until: (game) => agl(game) < NEAR,
    },
    { say: 'Lass los. Dicht am Berg trägt dich der Wind wieder kräftig.', spot: 'alt', wait: 'ok' },
  ],
  marks: (game) => {
    const { from } = ridge(game);
    const x = from + 700;
    const end = { kind: 'arrow' as const, x: finish(game), alt: game.world.heightAt(finish(game)) + 40, text: 'Bis hier' };
    if (game.state.glider.x > from + 500) return [end];
    return [{ kind: 'arrow' as const, x, alt: game.world.heightAt(x) + 30, text: 'Hier muss der Wind hoch' }, end];
  },
  progress: (game) => {
    const { from } = ridge(game);
    // Geschafft ist man erst, wenn auch alles gesagt ist.
    return clamp((game.state.glider.x - from) / (finish(game) - from), 0, aloneSince(game) === null ? 0.99 : 1);
  },
  // Wer bis hier nie nahe an den Berg kam, übt noch einmal.
  end: (game) => (aloneSince(game) === null ? finish(game) : Infinity),
  longest: 45,
  success: 'Der Wind und der Berg haben dich die ganze Strecke getragen.',
  failures: {
    past: 'Du bist oben geblieben. Halte {down}, bis du nah am Berg bist.',
    ground: 'Zu nah am Berg! Wird es eng, halte {up}.',
    late: 'Das hat lange gedauert. Flieg ruhig am Berg entlang weiter.',
  },
  coach: (game) => {
    const h = agl(game);
    if (h < LOW) return 'Sehr tief! Halte {up}.';
    if (game.state.glider.x < ridge(game).from + 300) return 'Voraus trifft der Wind auf den Berg.';
    if (h > HIGH) return 'Hier oben trägt es kaum. Halte kurz {down}.';
    return 'Gut so: Der Wind trägt dich. Bleib nah am Berg.';
  },
  pilot: (game) => () => {
    // Vorausschauen und das Gelände mit ruhiger Hand nachfliegen.
    const g = game.state.glider;
    const h = g.alt - Math.max(game.world.heightAt(g.x), game.world.heightAt(g.x + 450));
    return { ...NO_CONTROLS, stick: h < 130 ? 1 : h > 230 ? -0.4 : 0 };
  },
};
