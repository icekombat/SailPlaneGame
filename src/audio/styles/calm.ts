import { db, FLAT_Q, LEVEL } from '../levels';
import { filterNode, gainNode, Glide } from '../param';
import { composePhrase, midiToHz, moodAt } from '../score';
import type { Style } from './types';

/** Zwei leicht verstimmte Stimmen schweben sanft gegeneinander. */
const PAD_LAYERS = [[0.9986, 0.5], [1.0014, 0.5]] as const;

/** „Ruhig“: weiche Flächen und einzelne Zupftöne mit Echo, die Musik von Anfang an. */
export const CALM: Style = {
  compose: composePhrase,
  mood: moodAt,
  build(ctx, out, voices) {
    const pads = filterNode(ctx, out, 'lowpass', 800, FLAT_Q);
    const tone = new Glide(pads.frequency);
    const plucks = filterNode(ctx, out, 'lowpass', 1200, FLAT_Q);

    const echo = ctx.createDelay(1);
    echo.delayTime.value = 0.43;
    echo.connect(gainNode(ctx, echo, 0.3));
    echo.connect(gainNode(ctx, out, 0.35));
    plucks.connect(echo);

    return {
      tone: (brightness, now) => tone.to(brightness, now, 1),
      play({ kind, midi, length, velocity }, time) {
        const freq = midiToHz(midi);
        if (kind === 'pad') {
          voices.play(pads, {
            at: time, freq, level: db(LEVEL.pad) * velocity, attack: 1.1, hold: length, decay: 1.1, wave: 'triangle', layers: PAD_LAYERS,
          });
        } else {
          voices.play(plucks, { at: time, freq, level: db(LEVEL.pluck) * velocity, attack: 0.004, decay: length, wave: 'triangle' });
        }
      },
    };
  },
};
