import { curve } from '../../core/math';
import { hash } from '../../core/random';
import { clashes } from '../score';
import type { StyleMood, StyleNote, StylePhrase } from './types';

/**
 * „Akustisch“: gezupfte Saiten und ein Klavier, ganz ohne Web Audio. Zwei Takte je Akkord,
 * der Daumen spielt den Bass, die Finger zupfen ein Muster, darüber spannt sich alle zwei
 * Phrasen ein Melodiebogen: erst eine Frage aufwärts, dann die Antwort abwärts.
 */
export const acousticTempo = (hour: number) => curve([[11, 84], [15, 92], [18, 76], [19.5, 64], [20.5, 54]], hour);

export const acousticMood = (hour: number): StyleMood => ({
  loudness: curve([[11, 0.8], [13.5, 0.85], [16, 1], [18.5, 0.85], [19.5, 0.6], [20, 0.45], [20.5, 0.32]], hour),
  brightness: curve([[11, 1100], [15, 850], [18.5, 600], [20.5, 420]], hour),
});

/** Bass, dann drei Töne für die Finger */
type Chord = readonly [number, number, number, number];
const DAY: Record<string, Chord> = {
  D: [38, 54, 57, 62], G: [43, 55, 59, 62], A: [45, 52, 57, 61], Bm: [47, 54, 59, 62], Em: [40, 52, 55, 59],
};
const EVE: Record<string, Chord> = {
  Bm: [47, 54, 59, 62], G: [43, 50, 55, 59], Em: [40, 52, 55, 59], 'F#m': [42, 49, 54, 57], D: [38, 50, 54, 57],
};

/** Reihenfolge der drei Fingertöne auf den acht Achteln */
const PATTERNS = [
  [0, 1, 2, 1, 0, 1, 2, 1],
  [0, 2, 1, 2, 0, 2, 1, 2],
  [0, 1, 2, 1, 2, 1, 0, 1],
] as const;

const PENTATONIC = new Set([2, 4, 6, 9, 11]);
/** Umriss der Bögen als Stufen über dem Anfangston, mit den Zählzeiten */
const QUESTION = { beats: [0, 1, 2, 3, 4], steps: [0, 1, 2, 3, 2] } as const;
const ANSWER = { beats: [0, 1.5, 2, 3, 4], steps: [3, 2, 1, 1, 0] } as const;

export function composeAcoustic(seed: number, index: number, hour: number, previous = ''): StylePhrase {
  const r = (channel: number) => hash(seed, index, 500 + channel);
  const beat = 60 / acousticTempo(hour);
  const seconds = 8 * beat;
  const pool = hour + r(0) - 0.5 < 17.6 ? DAY : EVE;
  const names = Object.keys(pool).filter((name) => name !== previous);
  const chord = names[Math.floor(r(1) * names.length)];
  const [root, ...fingers] = pool[chord];
  const fifth = root + 7 > 52 ? root - 5 : root + 7;
  const notes: StyleNote[] = [];
  const add = (kind: string, beats: number, midi: number, length: number, velocity: number) =>
    notes.push({ kind, at: beats * beat, midi, length, velocity });

  add('bass', 0, root, 0.9, 1);
  if (hour < 19.6) add('bass', 4, fifth, 0.8, 0.8);

  // Abends nur noch Viertel, nachts bleiben Lücken.
  const pattern = PATTERNS[Math.floor(r(2) * PATTERNS.length)];
  const every = hour + r(3) - 0.5 < 18.5 ? 1 : 2;
  const skip = curve([[11, 0.12], [16, 0.04], [19, 0.15], [20.5, 0.55]], hour);
  for (let i = 0; i < 8; i += every) {
    if (i > 0 && r(10 + i) < skip) continue;
    // Jeder zweite Schlag etwas leiser, und nie ganz im Raster: So klingt es nach Hand.
    add('pick', i + 0.04 * r(20 + i), fingers[pattern[i]], 0.55, (i % 2 ? 0.7 : 0.9) + 0.1 * r(30 + i));
  }

  if (r(4) < curve([[11, 0.75], [15, 0.95], [18, 0.8], [19.5, 0.6], [20.5, 0.25]], hour)) {
    const low = hour < 17 ? 62 : hour < 19.4 ? 59 : 55;
    const scale: number[] = [];
    for (let midi = low; midi <= 69; midi++) {
      if (PENTATONIC.has(midi % 12) && !pool[chord].some((tone) => clashes(tone, midi))) scale.push(midi);
    }
    const shape = index % 2 ? ANSWER : QUESTION;
    const from = Math.floor(r(5) * Math.max(1, scale.length - 3));
    shape.steps.forEach((step, i) => {
      // Die Melodie setzt einen halben Schlag nach dem Bass ein, das hält beide auseinander.
      const last = i === shape.steps.length - 1;
      add('melody', shape.beats[i] + 0.5, scale[Math.min(scale.length - 1, from + step)], last ? 1.1 : 0.55, last ? 0.8 : 0.9 + 0.1 * r(40 + i));
    });
  }
  notes.sort((a, b) => a.at - b.at);
  return { chord, seconds, notes };
}
