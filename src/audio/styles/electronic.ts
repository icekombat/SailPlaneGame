import { db } from '../levels';
import { filterNode, Glide } from '../param';
import { midiToHz } from '../score';
import { composeElectronic, electronicMood } from './electronic-score';
import type { Style } from './types';

/** Spitzenpegel in dB */
export const ELECTRONIC_LEVEL = { wash: -40.5, bass: -26.5, arp: -33.5, pulse: -22.5 } as const;

const WASH = [[0.996, 0.5], [1.004, 0.5]] as const;
/** Die Obertöne machen den Bass auch auf kleinen Lautsprechern hörbar. */
const BASS = [[1, 0.7], [2, 0.24], [3, 0.06]] as const;

export const ELECTRONIC: Style = {
  compose: composeElectronic,
  mood: electronicMood,
  build(ctx, out, voices) {
    // Etwas Resonanz an der Eckfrequenz gibt dem Arpeggio den Synthesizerklang.
    const lead = filterNode(ctx, out, 'lowpass', 900, 3);
    const soft = filterNode(ctx, out, 'lowpass', 500, 0);
    const tone = new Glide(lead.frequency);
    return {
      tone: (brightness, now) => tone.to(brightness, now, 1),
      play({ kind, midi, length, velocity }, time) {
        const freq = midiToHz(midi);
        const at = time;
        if (kind === 'arp') {
          voices.play(lead, { at, freq, level: db(ELECTRONIC_LEVEL.arp) * velocity, attack: 0.008, hold: 0.06, decay: length, wave: 'square' });
        } else if (kind === 'wash') {
          voices.play(soft, { at, freq, level: db(ELECTRONIC_LEVEL.wash) * velocity, attack: 0.7, hold: length, decay: 0.7, wave: 'sawtooth', layers: WASH });
        } else if (kind === 'bass') {
          voices.play(soft, { at, freq, level: db(ELECTRONIC_LEVEL.bass) * velocity, attack: 0.012, hold: length, decay: 0.09, layers: BASS });
        } else {
          // Ein Tupfer, dessen Tonhöhe rasch absinkt, wie ein gedämpfter Trommelschlag
          voices.play(out, { at, freq: 130, slideTo: 55, level: db(ELECTRONIC_LEVEL.pulse) * velocity, attack: 0.006, hold: 0.02, decay: length });
        }
      },
    };
  },
};
