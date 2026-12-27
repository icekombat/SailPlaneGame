import { curve } from '../../core/math';
import { hash } from '../../core/random';
import { clashes } from '../score';
import type { StyleMood, StyleNote, StylePhrase } from './types';

/**
 * „Elektronisch“: weicher Puls, Arpeggio und warmer Bass, ganz ohne Web Audio. Anders als die
 * anderen Stile laufen die Akkorde im festen Kreis, je zwei Takte, alles liegt genau im Raster.
 */
export const electronicTempo = (hour: number) => curve([[11, 100], [15, 106], [18, 92], [19.5, 76], [20.5, 66]], hour);

export const electronicMood = (hour: number): StyleMood => ({
  loudness: curve([[11, 0.78], [13.5, 0.85], [16, 1], [18.5, 0.88], [19.5, 0.62], [20, 0.34], [20.5, 0.18]], hour),
  brightness: curve([[11, 1000], [15, 900], [18.5, 620], [20.5, 420]], hour),
});

/** Basston, dann vier Töne für das Arpeggio von unten nach oben */
type Chord = readonly [number, readonly [number, number, number, number]];
const CHORDS: Record<string, Chord> = {
  D: [38, [54, 57, 62, 66]], A: [45, [52, 57, 61, 64]], Bm: [47, [54, 59, 62, 66]],
  G: [43, [55, 59, 62, 67]], Em: [40, [52, 55, 59, 64]],
};
const DAY = ['D', 'A', 'Bm', 'G'];
const EVE = ['Bm', 'G', 'D', 'Em'];

/** Reihenfolge der vier Töne, acht Schritte */
const ARPS = [
  [0, 1, 2, 3, 2, 1, 0, 1],
  [0, 2, 1, 3, 0, 2, 1, 3],
  [3, 2, 1, 0, 1, 2, 3, 2],
] as const;
/** Zählzeiten des Basses in zwei Takten */
const BASS_BEATS = [0, 1.5, 3, 4, 5.5, 7];

export function composeElectronic(seed: number, index: number, hour: number, previous = ''): StylePhrase {
  const r = (channel: number) => hash(seed, index, 600 + channel);
  const beat = 60 / electronicTempo(hour);
  const seconds = 8 * beat;
  const cycle = hour < 17.6 ? DAY : EVE;
  let step = (index + Math.floor(hash(seed, 0, 600) * cycle.length)) % cycle.length;
  // Beim Wechsel in den Abend nicht zweimal denselben Akkord
  if (cycle[step] === previous) step = (step + 1) % cycle.length;
  const chord = cycle[step];
  const [root, tones] = CHORDS[chord];
  const notes: StyleNote[] = [];
  const add = (kind: string, beats: number, midi: number, length: number, velocity: number) =>
    notes.push({ kind, at: beats * beat, midi, length, velocity });

  tones.slice(0, 3).forEach((midi, i) => add('wash', 0, midi, seconds, 1 - 0.12 * i));

  // Puls: mittags jeder Schlag, abends jeder zweite, nachts keiner.
  const gap = hour < 18 ? 1 : hour < 19.7 ? 2 : 0;
  if (gap) for (let b = 0; b < 8; b += gap) add('pulse', b, 38, 0.07, b % 4 ? 0.7 : 1);

  const bass = hour < 18.6 ? BASS_BEATS : [0, 4];
  for (const b of bass) {
    // Ab und zu springt der Bass eine Oktave hoch.
    const up = b % 4 !== 0 && root < 44 && r(10 + b * 2) < 0.3 ? 12 : 0;
    add('bass', b, root + up, hour < 18.6 ? 0.16 : 0.6, b % 4 ? 0.8 : 1);
  }

  // Mittags Achtel, abends Viertel, nachts nur noch ein paar Tupfer
  const every = hour + r(1) - 0.5 < 18.3 ? 1 : 2;
  const rest = curve([[11, 0.12], [16, 0], [19, 0.2], [20.5, 0.75]], hour);
  const order = ARPS[Math.floor(r(2) * ARPS.length)];
  for (let i = 0; i < 16; i += every) {
    if (r(30 + i) < rest) continue;
    const midi = tones[order[i % 8]];
    // Der höchste Ton reicht knapp bis unter das Band des Varios.
    if (midi > 69 || [root, ...tones].some((tone) => clashes(tone, midi))) continue;
    add('arp', i / 2, midi, 0.13, i % 4 ? 0.65 : 1);
  }
  notes.sort((a, b) => a.at - b.at);
  return { chord, seconds, notes };
}
