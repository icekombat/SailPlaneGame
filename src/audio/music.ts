import { gainNode, Glide } from './param';
import { STYLES, type StyleId } from './styles';
import type { Instrument, StyleNote } from './styles/types';
import type { Voices } from './voices';

/** So weit voraus planen, dass auch sehr niedrige Bildraten den Takt nicht stören. */
const AHEAD = 0.4;

/** Spielt einen Stil. Was wann erklingt, bestimmt der Stil selbst, siehe ./styles. */
export class Music {
  private readonly out: GainNode;
  private readonly bus: Glide;
  /** Jeder Stil baut seine Knoten nur einmal. */
  private readonly built = new Map<StyleId, Instrument>();
  private queue: Array<StyleNote & { time: number }> = [];
  private phraseEnd = -Infinity;
  private index = 0;
  private chord = '';
  private seed = 0;

  constructor(private readonly ctx: BaseAudioContext, out: AudioNode, private readonly voices: Voices, private style: StyleId | null = 'calm') {
    this.out = gainNode(ctx, out);
    this.bus = new Glide(this.out.gain);
  }

  private get instrument(): Instrument {
    const id = this.style!;
    let found = this.built.get(id);
    if (!found) this.built.set(id, (found = STYLES[id].build(this.ctx, this.out, this.voices)));
    return found;
  }

  /** `null` schaltet ab. */
  setStyle(style: StyleId | null, now: number): void {
    if (style === this.style) return;
    this.restart(this.seed, now);
    this.style = style;
  }

  /** Neue Runde, neues Stück. */
  restart(seed: number, now: number): void {
    this.halt(now, 0.4);
    this.seed = seed;
    this.index = 0;
    this.chord = '';
  }

  halt(now: number, fade: number): void {
    this.voices.stopAll(now, fade);
    this.queue = [];
    this.phraseEnd = -Infinity;
  }

  private compose(hour: number): void {
    const phrase = STYLES[this.style!].compose(this.seed, this.index++, hour, this.chord);
    const start = this.phraseEnd;
    this.chord = phrase.chord;
    this.queue.push(...phrase.notes.map((note) => ({ ...note, time: start + note.at })));
    this.phraseEnd = start + phrase.seconds;
  }

  private set(hour: number, duck: number, now: number): void {
    const mood = STYLES[this.style!].mood(hour);
    this.bus.to(mood.loudness * duck, now, 0.5);
    this.instrument.tone(mood.brightness, now);
  }

  private flush(until: number): void {
    while (this.queue.length && this.queue[0].time < until) {
      const note = this.queue.shift()!;
      this.instrument.play(note, note.time);
    }
  }

  update(hour: number, duck: number, now: number): void {
    if (!this.style) return;
    this.set(hour, duck, now);

    if (this.phraseEnd < now - 1) {
      this.queue = [];
      this.phraseEnd = now + 0.1;
    }
    if (this.phraseEnd < now + AHEAD) this.compose(hour);
    this.flush(now + AHEAD);
  }

  /** Alles für die nächsten Sekunden auf einmal planen, für Hörproben und zum Nachmessen. */
  schedule(hour: number, now: number, seconds: number): void {
    if (!this.style) return;
    this.halt(now, 0.05);
    this.set(hour, 1, now);
    this.out.gain.value = STYLES[this.style].mood(hour).loudness;
    this.phraseEnd = now + 0.1;
    while (this.phraseEnd < now + seconds) this.compose(hour);
    this.flush(now + seconds);
    this.queue = [];
  }
}
