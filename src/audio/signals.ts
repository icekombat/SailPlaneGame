import type { TapQuality } from '../core/events';
import type { RunResult } from '../core/state';
import { db, LEVEL } from './levels';
import type { Voices } from './voices';

/** Glockiger Klang mit unharmonischem Oberton, damit kein Signal wie ein Vario-Piepton wirkt. */
const BELL = [[1, 0.85], [2.76, 0.15]] as const;

const D5 = 587.3;
const FS5 = 740;
const A5 = 880;
const D6 = 1174.7;
const FS6 = 1480;
const A6 = 1760;
const D7 = 2349.3;
const FS7 = 2960;
const A7 = 3520;

/** Kurze Rückmeldungen, alle in D-Dur wie die Musik. */
export class Signals {
  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode, private readonly voices: Voices) {}

  /** Töne als [Versatz in Sekunden, Frequenz] */
  private bells(notes: ReadonlyArray<readonly [number, number]>, decay = 0.12, level = 1): void {
    for (const [offset, freq] of notes) {
      this.voices.play(this.out, { at: this.ctx.currentTime + offset, freq, level: db(LEVEL.signal) * level, decay, layers: BELL });
    }
  }

  private knock(offset: number, freq: number, slideTo: number, decay: number): void {
    this.voices.play(this.out, {
      at: this.ctx.currentTime + offset, freq, slideTo, level: db(LEVEL.signal) * 1.3, decay, wave: 'triangle',
    });
  }

  private burst(freq: number, level: number, decay: number): void {
    this.voices.burst(this.out, this.ctx.currentTime, 'bandpass', freq, db(level), decay);
  }

  /** Das Seil klackt immer, je besser der Zeitpunkt, desto höher steigt die Melodie. */
  released(quality: number): void {
    this.burst(1400, -30, 0.02);
    this.knock(0, 220, 130, 0.05);
    const notes = [[0.06, D5], [0.15, A5], [0.24, D6]] as const;
    this.bells(notes.slice(0, quality > 0.8 ? 3 : quality > 0.4 ? 2 : 1), 0.15);
  }

  /** Gelungenes klingt hell und liegt über dem Vario, Misslungenes stumpf darunter. */
  tap(quality: TapQuality): void {
    switch (quality) {
      case 'perfect':
        return this.bells([[0, A6], [0.08, D7]]);
      case 'good':
      case 'even':
        return this.bells([[0, A6]], 0.09);
      case 'centred':
        return this.bells([[0, D7], [0.06, FS7], [0.12, A7]], 0.16, 0.8);
      case 'bad':
        this.knock(0, 247, 185, 0.05);
        return this.knock(0.11, 208, 150, 0.06);
      case 'nolift':
        // Luft, die ins Leere geht
        return this.burst(650, -31, 0.09);
    }
  }

  /** Dumpfes Flattern, wenn die Strömung abreißt */
  stall(): void {
    for (const [i, freq] of [196, 175, 147].entries()) this.knock(i * 0.09, freq, freq * 0.7, 0.06);
  }

  /** Ein Wischen durch die Luft beim Wechsel der Reihe, stumpf, wenn es nicht geht */
  lane(allowed: boolean): void {
    if (!allowed) return this.knock(0, 208, 150, 0.06);
    this.burst(520, -30, 0.14);
    this.voices.burst(this.out, this.ctx.currentTime + 0.12, 'bandpass', 900, db(-33), 0.18);
  }

  /** Eng klingt höher, weit tiefer. */
  width(width: -1 | 0 | 1): void {
    this.knock(0, [660, 520, 400][width + 1], [560, 440, 340][width + 1], 0.05);
  }

  airfieldPassed(): void {
    this.bells([[0, A5], [0.12, A5]], 0.07);
    this.bells([[0.26, D6], [0.26, FS6]], 0.28, 0.8);
  }

  touchdown({ kind, soft }: RunResult): void {
    if (kind === 'crash') return this.thud();
    this.burst(300, -28, 0.05);
    if (kind === 'airfield') {
      this.bells([[0.15, D5], [0.29, FS5], [0.43, A5], [0.57, D6]], 0.22);
      if (soft) this.bells([[0.75, D7]], 0.3, 0.6);
    } else {
      this.bells([[0.15, A5], [0.37, D5]], 0.25);
    }
  }

  private thud(): void {
    const at = this.ctx.currentTime;
    this.voices.play(this.out, { at, freq: 130, slideTo: 45, level: db(LEVEL.thud), decay: 0.12, wave: 'triangle' });
    this.voices.burst(this.out, at, 'lowpass', 500, db(-24), 0.1);
    this.voices.burst(this.out, at + 0.09, 'bandpass', 1100, db(-34), 0.06);
  }
}
