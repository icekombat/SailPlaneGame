import { db, FLAT_Q, LEVEL } from './levels';
import { filterNode, gainNode, Glide } from './param';
import { composePhrase, midiToHz, moodAt, type ScoreNote } from './score';
import type { Voices } from './voices';

/** So weit voraus planen, dass auch sehr niedrige Bildraten den Takt nicht stören. */
const AHEAD = 0.4;
/** Zwei leicht verstimmte Stimmen schweben sanft gegeneinander. */
const PAD_LAYERS = [[0.9986, 0.5], [1.0014, 0.5]] as const;

export class Music {
  private readonly bus: Glide;
  private readonly tone: Glide;
  private readonly pads: BiquadFilterNode;
  private readonly plucks: BiquadFilterNode;
  private queue: Array<ScoreNote & { time: number }> = [];
  private phraseEnd = -Infinity;
  private index = 0;
  private chord = '';
  private seed = 0;

  constructor(ctx: AudioContext, out: AudioNode, private readonly voices: Voices) {
    const bus = gainNode(ctx, out);
    this.bus = new Glide(bus.gain);
    this.pads = filterNode(ctx, bus, 'lowpass', 800, FLAT_Q);
    this.tone = new Glide(this.pads.frequency);
    this.plucks = filterNode(ctx, bus, 'lowpass', 1200, FLAT_Q);

    const echo = ctx.createDelay(1);
    echo.delayTime.value = 0.43;
    echo.connect(gainNode(ctx, echo, 0.3));
    echo.connect(gainNode(ctx, bus, 0.35));
    this.plucks.connect(echo);
  }

  /** Neue Runde, neues Stück. */
  restart(seed: number, now: number): void {
    this.halt(now, 0.4);
    this.seed = seed;
    this.index = 0;
  }

  halt(now: number, fade: number): void {
    this.voices.stopAll(now, fade);
    this.queue = [];
    this.phraseEnd = -Infinity;
  }

  update(hour: number, duck: number, now: number): void {
    const mood = moodAt(hour);
    this.bus.to(mood.loudness * duck, now, 0.5);
    this.tone.to(mood.brightness, now, 1);

    if (this.phraseEnd < now - 1) {
      this.queue = [];
      this.phraseEnd = now + 0.1;
    }
    if (this.phraseEnd < now + AHEAD) {
      const phrase = composePhrase(this.seed, this.index++, hour, this.chord);
      const start = this.phraseEnd;
      this.chord = phrase.chord;
      this.queue.push(...phrase.notes.map((note) => ({ ...note, time: start + note.at })));
      this.phraseEnd = start + phrase.seconds;
    }
    while (this.queue.length && this.queue[0].time < now + AHEAD) this.play(this.queue.shift()!);
  }

  private play({ kind, time, midi, length, velocity }: ScoreNote & { time: number }): void {
    const freq = midiToHz(midi);
    if (kind === 'pad') {
      this.voices.play(this.pads, {
        at: time, freq, level: db(LEVEL.pad) * velocity, attack: 1.1, hold: length, decay: 1.1, wave: 'triangle', layers: PAD_LAYERS,
      });
    } else {
      this.voices.play(this.plucks, { at: time, freq, level: db(LEVEL.pluck) * velocity, attack: 0.004, decay: length, wave: 'triangle' });
    }
  }
}
