import type { Game } from '../core/game';
import type { Place } from '../render/base/layout';
import { AirfieldSound, type Where } from './airfield';
import { Ambience } from './ambience';
import { db, LEVEL, LIMITER, LIMITER_MAKEUP } from './levels';
import { Music } from './music';
import { gainNode, Glide } from './param';
import { Signals } from './signals';
import { sinkAmount, Vario } from './vario';
import { Voices } from './voices';

const VOLUME = db(LEVEL.master - LIMITER_MAKEUP);
/** Zeitkonstante, mit der bei Pause alles verstummt */
const PAUSE_FADE = 0.03;

interface Graph {
  ctx: AudioContext;
  volume: Glide;
  /** Bei Pause zu, vor allen Schichten */
  open: Glide;
  vario: Vario;
  ambience: Ambience;
  music: Music;
  signals: Signals;
  effects: Voices;
  airfield: AirfieldSound;
}

/** Der ganze Ton des Spiels, direkt im Browser erzeugt. */
export class Sound {
  private graph: Graph | null = null;
  private game: Game | null = null;
  private audible = false;
  muted = false;
  /** Zuletzt gemeldeter Stand am Flugplatz */
  private field: { where: Where; hour: number; hot: Place | null } = { where: 'away', hour: 12, hot: null };

  /** Browser erlauben Ton erst nach einer Eingabe. */
  unlock(): void {
    this.graph ??= this.build();
    this.resume();
  }

  private resume(): void {
    this.graph?.ctx.resume().catch(() => {});
  }

  private build(): Graph {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    const volume = gainNode(ctx, ctx.destination, this.muted ? 0 : VOLUME);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = LIMITER.threshold;
    limiter.knee.value = 0;
    limiter.ratio.value = LIMITER.ratio;
    limiter.attack.value = LIMITER.attack;
    limiter.release.value = LIMITER.release;
    limiter.connect(volume);
    const open = gainNode(ctx, limiter);

    const noise = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const effects = new Voices(ctx, noise);
    const music = new Music(ctx, open, new Voices(ctx, noise));
    music.restart(this.game?.state.seed ?? 0, ctx.currentTime);
    this.audible = false;
    return {
      ctx,
      volume: new Glide(volume.gain),
      open: new Glide(open.gain),
      vario: new Vario(ctx, open),
      ambience: new Ambience(ctx, open, effects, noise),
      music,
      signals: new Signals(ctx, open, effects),
      effects,
      airfield: new AirfieldSound(ctx, open, noise),
    };
  }

  /** Wird für jede Runde aufgerufen. Frühere Runden bleiben danach stumm. */
  attach(game: Game): void {
    this.game = game;
    if (this.graph) this.graph.music.restart(game.state.seed, this.graph.ctx.currentTime);
    const signals = () => (this.game === game ? this.graph?.signals : undefined);
    game.events.on('released', ({ quality }) => signals()?.released(quality));
    game.events.on('tap', ({ quality }) => signals()?.tap(quality));
    game.events.on('stall', () => signals()?.stall());
    game.events.on('airfieldPassed', () => signals()?.airfieldPassed());
    game.events.on('touchdown', ({ result }) => signals()?.touchdown(result));
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.graph) this.graph.volume.to(this.muted ? 0 : VOLUME, this.graph.ctx.currentTime, 0.02);
    return this.muted;
  }

  /** Vor `update` aufrufen: ob man den Flugplatz sieht, wie spät es dort ist und worauf man zeigt. */
  base(where: Where, hour: number, hot: Place | null): void {
    this.field = { where, hour, hot };
  }

  update(game: Game, dt: number, running: boolean): void {
    if (!this.graph) return;
    const { ctx, vario, ambience, music, airfield } = this.graph;
    const now = ctx.currentTime;
    const audible = running && !document.hidden;
    if (audible !== this.audible) this.setAudible(audible, now);
    const { glider: g, phase, hour } = game.state;
    const airborne = phase === 'flying' || phase === 'circling';
    vario.update(g.reading, audible && airborne, now, dt);
    if (!audible) return;

    const { where, hour: fieldHour, hot } = this.field;
    airfield.update(where, fieldHour, hot, now);
    ambience.update(game, now, where === 'away');
    // Im Kreis und bei starkem Sinken zählt das Vario, die Musik macht Platz.
    const duck = phase === 'circling' ? 0.6 : airborne ? 1 - 0.4 * sinkAmount(g.reading) : 1;
    music.update(hour, duck, now);
  }

  private setAudible(audible: boolean, now: number): void {
    const { ctx, open, music, effects, airfield } = this.graph!;
    this.audible = audible;
    open.to(audible ? 1 : 0, now, PAUSE_FADE);
    if (audible) return this.resume();
    music.halt(now, PAUSE_FADE);
    effects.stopAll(now, PAUSE_FADE);
    airfield.halt(now, PAUSE_FADE);
    // Nach dem Ausblenden ganz anhalten, das spart Strom im Hintergrund.
    setTimeout(() => {
      if (!this.audible && ctx.state === 'running') ctx.suspend().catch(() => {});
    }, 400);
  }
}
