import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp } from '../core/math';

/** Vario, Windgeräusch und kurze Signale, alles direkt im Browser erzeugt. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private varioOsc!: OscillatorNode;
  private varioGain!: GainNode;
  private windGain!: GainNode;
  private windFilter!: BiquadFilterNode;
  private winchGain!: GainNode;
  private winchOsc!: OscillatorNode;
  private beat = 0;
  muted = false;

  /** Browser erlauben Ton erst nach einer Eingabe. */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(ctx.destination);

    this.varioOsc = ctx.createOscillator();
    this.varioOsc.type = 'triangle';
    this.varioGain = ctx.createGain();
    this.varioGain.gain.value = 0;
    this.varioOsc.connect(this.varioGain).connect(this.master);
    this.varioOsc.start();

    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const wind = ctx.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
    wind.start();

    this.winchOsc = ctx.createOscillator();
    this.winchOsc.type = 'sawtooth';
    this.winchOsc.frequency.value = 70;
    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 320;
    this.winchGain = ctx.createGain();
    this.winchGain.gain.value = 0;
    this.winchOsc.connect(soften).connect(this.winchGain).connect(this.master);
    this.winchOsc.start();
  }

  attach(game: Game): void {
    game.events.on('released', ({ quality }) => this.notes(quality > 0.8 ? [523, 784, 1047] : [440, 587], 0.08));
    game.events.on('tap', ({ quality }) => {
      if (quality === 'perfect') this.notes([784, 1175], 0.06);
      if (quality === 'good') this.notes([659], 0.06);
      if (quality === 'centred') this.notes([1047, 1319, 1568], 0.05);
      if (quality === 'bad' || quality === 'nolift') this.notes([196], 0.1);
    });
    game.events.on('airfieldPassed', () => this.notes([523, 659, 784], 0.1));
    game.events.on('touchdown', ({ result }) => {
      if (result.kind === 'crash') this.notes([110, 82, 65], 0.12);
      else this.notes(result.kind === 'airfield' ? [523, 659, 784, 1047] : [392, 523], 0.13);
    });
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  private notes(freqs: number[], gap: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    freqs.forEach((f, i) => {
      const at = ctx.currentTime + i * gap;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.22, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.35);
      osc.connect(gain).connect(this.master);
      osc.start(at);
      osc.stop(at + 0.4);
    });
  }

  update(game: Game, dt: number, running: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const { glider: g, phase, launchAngle } = game.state;
    const airborne = running && (phase === 'flying' || phase === 'circling');

    const ratio = g.speed / TUNING.flight.bestSpeed;
    const wind = running && (airborne || phase === 'launch' || phase === 'rollout') ? clamp(0.035 * ratio * ratio, 0, 0.2) + g.brakes * 0.07 : 0;
    this.windGain.gain.setTargetAtTime(wind, now, 0.08);
    this.windFilter.frequency.setTargetAtTime(260 + 520 * ratio, now, 0.08);

    const winch = running && phase === 'launch';
    this.winchGain.gain.setTargetAtTime(winch ? 0.1 : 0, now, 0.05);
    this.winchOsc.frequency.setTargetAtTime(60 + 55 * Math.sin(Math.min(launchAngle, Math.PI / 2)), now, 0.05);

    // Steigen: hoch und in schnellen Pieptönen. Starkes Sinken: tiefer Dauerton.
    let volume = 0;
    let pitch = 300;
    if (airborne && g.vario > 4) {
      const n = clamp(g.vario / 130, 0, 1);
      pitch = 480 + 900 * n;
      this.beat = (this.beat + dt * (2.5 + 7 * n)) % 1;
      volume = this.beat < 0.55 ? 0.13 : 0;
    } else if (airborne && g.vario < -45) {
      pitch = clamp(300 + g.vario * 0.7, 150, 280);
      volume = 0.035;
      this.beat = 0;
    }
    this.varioOsc.frequency.setTargetAtTime(pitch, now, 0.012);
    this.varioGain.gain.setTargetAtTime(volume, now, 0.008);
  }
}
