import { clamp, curve } from '../core/math';
import { hash } from '../core/random';

/**
 * Was wann erklingt, ganz ohne Web Audio. Alles steht in D-Dur und h-Moll: gleiche Töne,
 * aber mittags offen und hell, abends mollig und tief.
 */
export interface ScoreNote {
  kind: 'pad' | 'pluck';
  /** Sekunden ab Beginn der Phrase */
  at: number;
  midi: number;
  /** Haltedauer, bei Zupftönen die Zeitkonstante des Ausklangs */
  length: number;
  velocity: number;
}

export interface Phrase {
  chord: string;
  seconds: number;
  notes: ScoreNote[];
}

export interface Mood {
  loudness: number;
  /** Eckfrequenz des Klangs in Hz */
  brightness: number;
  /** Dauer einer Phrase */
  seconds: number;
  /** Zupftöne pro Phrase im Mittel */
  density: number;
  low: number;
  high: number;
}

export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export const moodAt = (hour: number): Mood => ({
  loudness: curve([[11, 0.75], [13.5, 0.8], [16, 1], [18.5, 0.9], [19.5, 0.6], [20, 0.3], [20.5, 0.15]], hour),
  brightness: curve([[11, 1100], [15, 800], [18.5, 520], [20.5, 350]], hour),
  seconds: curve([[11, 9.6], [15, 8.8], [18, 11], [19.5, 14], [20.5, 17]], hour),
  density: curve([[11, 2.6], [14, 3.2], [16, 5], [18, 3.4], [19.5, 2], [20.5, 0.5]], hour),
  low: Math.round(curve([[11, 59], [16, 57], [19, 54], [20.5, 50]], hour)),
  high: Math.round(curve([[11, 69], [16, 69], [18.5, 66], [20.5, 59]], hour)),
});

type Chords = Record<string, readonly number[]>;

const NOON: Chords = { Dadd9: [50, 57, 64], Asus2: [52, 57, 59], Gsus2: [50, 55, 57], E7sus4: [52, 57, 62] };
const AFTERNOON: Chords = { D: [50, 54, 57], G: [43, 50, 59], Em7: [52, 55, 62], A: [45, 52, 61], Bm7: [47, 54, 57] };
const SUNSET: Chords = { Bm: [47, 54, 62], Gmaj7: [43, 50, 54], Em: [40, 52, 55], 'F#m': [42, 49, 57], Bm7: [47, 50, 57] };
const NIGHT: Chords = { D5: [38, 45], B5: [47, 54] };

const PENTATONIC = new Set([2, 4, 6, 9, 11]);
const SLOTS = 16;
/** Betonte Schläge sind wahrscheinlicher, Summe über alle Plätze ist 14. */
const slotWeight = (slot: number) => (slot % 4 === 0 ? 1.7 : slot % 2 === 0 ? 1.1 : 0.35);

function chordsAt(hour: number): Chords {
  return hour < 14 ? NOON : hour < 17.3 ? AFTERNOON : hour < 19.4 ? SUNSET : NIGHT;
}

/** Kleine Sekunde oder None gegen einen Akkordton reibt sich. */
export const clashes = (a: number, b: number) => Math.abs(a - b) === 1 || Math.abs(a - b) === 13;

/** Dieselben Werte ergeben immer dieselbe Phrase. `previous` verhindert zweimal denselben Akkord. */
export function composePhrase(seed: number, index: number, hour: number, previous = ''): Phrase {
  const r = (channel: number) => hash(seed, index, 400 + channel);
  const mood = moodAt(hour);
  // Der Zufall verwischt die Grenzen zwischen den Tageszeiten.
  const pool = chordsAt(hour + r(0) - 0.5);
  const names = Object.keys(pool).filter((name) => name !== previous);
  const chord = names[Math.floor(r(1) * names.length)];
  const tones = pool[chord];
  const notes: ScoreNote[] = [];

  // Mittags und nachts bleibt manchmal nur Stille mit einzelnen Tönen.
  const rest = curve([[11, 0.25], [15, 0], [19, 0], [20, 0.35]], hour);
  if (index === 0 || r(2) >= rest) {
    tones.forEach((midi, i) =>
      notes.push({ kind: 'pad', at: i * (0.2 + 0.5 * r(3)), midi, length: mood.seconds, velocity: 1 - 0.15 * i }),
    );
  }

  const scale: number[] = [];
  for (let midi = mood.low; midi <= mood.high; midi++) {
    if (PENTATONIC.has(midi % 12) && !tones.some((tone) => clashes(tone, midi))) scale.push(midi);
  }
  let step = Math.floor(r(4) * scale.length);
  for (let slot = 0; slot < SLOTS; slot++) {
    if (r(10 + slot) >= (mood.density * slotWeight(slot)) / 14) continue;
    notes.push({
      kind: 'pluck',
      at: (slot * mood.seconds) / SLOTS + 0.04 * r(30 + slot),
      midi: scale[step],
      length: curve([[11, 0.4], [16, 0.5], [19, 0.8]], hour),
      velocity: 0.6 + 0.4 * r(50 + slot),
    });
    const leap = [-2, -1, -1, 1, 1, 2][Math.floor(r(70 + slot) * 6)];
    step = clamp(step + leap >= scale.length || step + leap < 0 ? step - leap : step + leap, 0, scale.length - 1);
  }
  notes.sort((a, b) => a.at - b.at);
  return { chord, seconds: mood.seconds, notes };
}
