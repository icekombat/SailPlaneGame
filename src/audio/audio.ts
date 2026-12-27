import type { Game } from '../core/game';
import type { Place } from '../render/base/layout';
import { AirfieldSound, type Where } from './airfield';
import { Ambience } from './ambience';
import { db, LEVEL, LIMITER, LIMITER_MAKEUP } from './levels';
import { Music } from './music';
import { Library, OWN_GAIN, OwnPlayer } from './own-music';
import { gainNode, Glide } from './param';
import { loadAudio, saveAudio, sliderGain, varioGain, type AudioSettings } from './settings';
import { Signals } from './signals';
import type { StyleId } from './styles';
import { sinkAmount, Vario } from './vario';
import { Voices } from './voices';

const VOLUME = db(LEVEL.master - LIMITER_MAKEUP);
/** Zeitkonstante, mit der bei Pause alles verstummt */
const PAUSE_FADE = 0.03;
/** So lange dauert eine Hörprobe in Sekunden. */
export const PREVIEW = 10;
/** Zu dieser Stunde klingt die Hörprobe, abends wäre kaum etwas zu hören. */
const PREVIEW_HOUR = 14.5;
const styleOf = ({ choice }: AudioSettings): StyleId | null => (choice === 'own' || choice === 'off' ? null : choice);

interface Graph {
  ctx: AudioContext;
  volume: Glide;
  /** Bei Pause zu, vor allen Schichten */
  open: Glide;
  /** Die Regler: erzeugte Musik, Vario, übrige Geräusche, eigene Dateien, Hörprobe */
  faders: Record<'music' | 'vario' | 'effects' | 'own' | 'preview', Glide>;
  vario: Vario;
  ambience: Ambience;
  music: Music;
  preview: Music;
  previewFade: GainNode;
  /** Eigene Dateien, hier wird geduckt */
  ownBus: GainNode;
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
  readonly settings = loadAudio();
  readonly own = new OwnPlayer(new Library());
  /** Bis zu diesem Zeitpunkt der Audiouhr läuft die Hörprobe. */
  private previewUntil = -Infinity;
  private previewTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.own.shuffle = this.settings.shuffle;
  }

  /** Browser erlauben Ton erst nach einer Eingabe. */
  unlock(): void {
    this.graph ??= this.build();
    this.resume();
    this.own.unblock();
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
    const { choice, music: musicAt, effects: effectsAt } = this.settings;
    const musicBus = gainNode(ctx, open, sliderGain(musicAt));
    const varioBus = gainNode(ctx, open, varioGain(effectsAt));
    const effectsBus = gainNode(ctx, open, sliderGain(effectsAt));
    // Eigene Dateien und Hörproben laufen an der Pause vorbei, sonst wäre das Radio dort stumm.
    const ownLevel = gainNode(ctx, limiter, sliderGain(musicAt) * OWN_GAIN);
    const ownBus = gainNode(ctx, ownLevel, 1);
    const previewBus = gainNode(ctx, limiter, sliderGain(musicAt));
    const previewFade = gainNode(ctx, previewBus, 0);
    const music = new Music(ctx, musicBus, new Voices(ctx, noise), styleOf(this.settings));
    music.restart(this.game?.state.seed ?? 0, ctx.currentTime);
    this.audible = false;
    if (choice === 'own') this.connectOwn(ctx, ownBus);
    return {
      ctx,
      volume: new Glide(volume.gain),
      open: new Glide(open.gain),
      faders: {
        music: new Glide(musicBus.gain),
        vario: new Glide(varioBus.gain),
        effects: new Glide(effectsBus.gain),
        own: new Glide(ownLevel.gain),
        preview: new Glide(previewBus.gain),
      },
      vario: new Vario(ctx, varioBus),
      ambience: new Ambience(ctx, effectsBus, effects, noise),
      music,
      preview: new Music(ctx, previewFade, new Voices(ctx, noise), null),
      previewFade,
      ownBus,
      signals: new Signals(ctx, effectsBus, effects),
      effects,
      airfield: new AirfieldSound(ctx, effectsBus, noise),
    };
  }

  private connectOwn(ctx: AudioContext, out: AudioNode): void {
    this.own.attach((element) => ctx.createMediaElementSource(element).connect(out));
  }

  /** Neue Reglerstellung oder Wahl im Radio übernehmen und merken */
  set(change: Partial<AudioSettings>): void {
    Object.assign(this.settings, change);
    saveAudio(this.settings);
    if (change.shuffle !== undefined) {
      this.own.shuffle = change.shuffle;
      this.own.reorder();
    }
    if (!this.graph) return;
    const { ctx, faders, music, ownBus } = this.graph;
    const now = ctx.currentTime;
    const { music: musicAt, effects } = this.settings;
    faders.music.to(sliderGain(musicAt), now, 0.03);
    faders.preview.to(sliderGain(musicAt), now, 0.03);
    faders.own.to(sliderGain(musicAt) * OWN_GAIN, now, 0.03);
    faders.effects.to(sliderGain(effects), now, 0.03);
    faders.vario.to(varioGain(effects), now, 0.03);
    if (change.choice !== undefined) {
      music.setStyle(styleOf(this.settings), now);
      if (change.choice === 'own') this.connectOwn(ctx, ownBus);
      else this.own.want(false);
    }
  }

  get previewing(): boolean {
    return !!this.graph && this.graph.ctx.currentTime < this.previewUntil;
  }

  /** Etwa zehn Sekunden des gewählten Stils, auch während der Pause. */
  playPreview(): void {
    this.stopPreview();
    this.unlock();
    const { ctx, preview, previewFade } = this.graph!;
    const { choice } = this.settings;
    if (choice === 'off') return;
    const now = ctx.currentTime;
    this.previewUntil = now + PREVIEW;
    if (choice === 'own') this.own.want(true);
    else {
      preview.setStyle(choice, now);
      previewFade.gain.cancelScheduledValues(now);
      previewFade.gain.setTargetAtTime(1, now, 0.05);
      previewFade.gain.setTargetAtTime(0, now + PREVIEW - 1.5, 0.35);
      preview.schedule(PREVIEW_HOUR, now, PREVIEW - 1);
    }
    this.previewTimer = setTimeout(() => this.stopPreview(), PREVIEW * 1000);
  }

  stopPreview(): void {
    if (this.previewTimer === undefined) return;
    clearTimeout(this.previewTimer);
    this.previewTimer = undefined;
    this.previewUntil = -Infinity;
    const { ctx, preview, previewFade } = this.graph!;
    const now = ctx.currentTime;
    previewFade.gain.cancelScheduledValues(now);
    previewFade.gain.setTargetAtTime(0, now, 0.08);
    preview.halt(now, 0.08);
    if (!this.audible) {
      this.own.want(false);
      this.suspendSoon();
    }
  }

  /** Wird für jede Runde aufgerufen. Frühere Runden bleiben danach stumm. */
  attach(game: Game): void {
    this.game = game;
    if (this.graph) this.graph.music.restart(game.state.seed, this.graph.ctx.currentTime);
    const signals = () => (this.game === game ? this.graph?.signals : undefined);
    game.events.on('released', ({ quality }) => signals()?.released(quality));
    game.events.on('tap', ({ quality }) => signals()?.tap(quality));
    game.events.on('stall', () => signals()?.stall());
    game.events.on('lane', ({ allowed }) => signals()?.lane(allowed));
    game.events.on('flap', ({ flap }) => signals()?.width(flap === 1 ? 1 : flap === 0 ? 0 : -1));
    game.events.on('turn', () => signals()?.lane(true));
    game.events.on('width', ({ width }) => signals()?.width(width));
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
    const { ctx, vario, ambience, music, ownBus, airfield } = this.graph;
    const now = ctx.currentTime;
    const audible = running && !document.hidden;
    if (document.hidden) this.stopPreview();
    if (audible !== this.audible) this.setAudible(audible, now);
    const previewing = this.previewing;
    if (this.settings.choice === 'own') this.own.want((audible || previewing) && !document.hidden);
    const { glider: g, phase, hour } = game.state;
    const airborne = phase === 'flying' || phase === 'circling';
    vario.update(g.reading, audible && airborne, now, dt);
    // Im Kreis und bei starkem Sinken zählt das Vario, die Musik macht Platz.
    const duck = phase === 'circling' ? 0.6 : airborne ? 1 - 0.4 * sinkAmount(g.reading) : 1;
    ownBus.gain.setTargetAtTime(previewing ? 1 : duck, now, 0.5);
    if (!audible) return;

    const { where, hour: fieldHour, hot } = this.field;
    airfield.update(where, fieldHour, hot, now);
    ambience.update(game, now, where === 'away');
    // Während der Hörprobe schweigt die übrige Musik.
    music.update(hour, previewing ? 0 : duck, now);
  }

  private setAudible(audible: boolean, now: number): void {
    const { open, music, effects, airfield } = this.graph!;
    this.audible = audible;
    open.to(audible ? 1 : 0, now, PAUSE_FADE);
    if (audible) return this.resume();
    if (!this.previewing) this.own.want(false);
    music.halt(now, PAUSE_FADE);
    effects.stopAll(now, PAUSE_FADE);
    airfield.halt(now, PAUSE_FADE);
    this.suspendSoon();
  }

  /** Nach dem Ausblenden ganz anhalten, das spart Strom im Hintergrund. */
  private suspendSoon(): void {
    setTimeout(() => {
      const ctx = this.graph?.ctx;
      if (!this.audible && !this.previewing && ctx?.state === 'running') ctx.suspend().catch(() => {});
    }, 400);
  }
}
