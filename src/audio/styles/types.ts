import type { Voices } from '../voices';

/** Die Stile, deren Musik im Spiel selbst entsteht */
export type StyleId = 'calm' | 'acoustic' | 'electronic';

export interface StyleNote {
  /** Welches Instrument des Stils spielt */
  kind: string;
  /** Sekunden ab Beginn der Phrase */
  at: number;
  midi: number;
  /** Haltedauer oder Zeitkonstante des Ausklangs, je nach Instrument */
  length: number;
  velocity: number;
}

export interface StylePhrase {
  chord: string;
  seconds: number;
  notes: StyleNote[];
}

export interface StyleMood {
  loudness: number;
  /** Eckfrequenz des Klangs in Hz */
  brightness: number;
}

export interface Instrument {
  tone(brightness: number, now: number): void;
  play(note: StyleNote, time: number): void;
}

export interface Style {
  compose(seed: number, index: number, hour: number, previous: string): StylePhrase;
  mood(hour: number): StyleMood;
  /** Baut die dauerhaften Knoten des Stils, einmal je Ausgang */
  build(ctx: BaseAudioContext, out: AudioNode, voices: Voices): Instrument;
}
