import { db, FLAT_Q } from '../levels';
import { filterNode, Glide } from '../param';
import { midiToHz } from '../score';
import { acousticMood, composeAcoustic } from './acoustic-score';
import { pluckSamples } from './karplus';
import type { Style } from './types';

/** Spitzenpegel in dB */
export const ACOUSTIC_LEVEL = { bass: -19.5, pick: -21.5, melody: -23 } as const;

/** Halbe übliche Rate: reicht für diese tiefen Töne und spart Speicher und Rechenzeit. */
const RATE = 24000;
const SECONDS = 2;
/** Grundton und wenige Obertöne, die hohen klingen schnell weg */
const PIANO = [[1, 0.8], [2.001, 0.16], [3.003, 0.04]] as const;

export const ACOUSTIC: Style = {
  compose: composeAcoustic,
  mood: acousticMood,
  build(ctx, out, voices) {
    const strings = filterNode(ctx, out, 'lowpass', 900, FLAT_Q);
    const piano = filterNode(ctx, out, 'lowpass', 900, FLAT_Q);
    const tone = new Glide(strings.frequency);
    // Jede Saite wird nur beim ersten Mal berechnet, es sind wenige verschiedene.
    const cache = new Map<number, AudioBuffer>();
    const string = (midi: number): AudioBuffer => {
      let buffer = cache.get(midi);
      if (!buffer) {
        const samples = pluckSamples(midiToHz(midi), RATE, SECONDS);
        buffer = ctx.createBuffer(1, samples.length, RATE);
        buffer.getChannelData(0).set(samples);
        cache.set(midi, buffer);
      }
      return buffer;
    };
    return {
      tone: (brightness, now) => tone.to(brightness, now, 1),
      play({ kind, midi, length, velocity }, time) {
        if (kind === 'melody') {
          voices.play(piano, { at: time, freq: midiToHz(midi), level: db(ACOUSTIC_LEVEL.melody) * velocity, attack: 0.008, hold: 0.03, decay: length * 0.6, layers: PIANO });
        } else {
          const level = db(kind === 'bass' ? ACOUSTIC_LEVEL.bass : ACOUSTIC_LEVEL.pick) * velocity;
          voices.sample(strings, string(midi), time, level, length);
        }
      },
    };
  },
};
