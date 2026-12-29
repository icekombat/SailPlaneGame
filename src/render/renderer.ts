import { cloudAt } from '../air/clouds';
import { cloudBase } from '../air/day';
import type { Aids } from '../config/levels';
import type { Plane } from '../config/planes';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { approach, clamp, lerp } from '../core/math';
import { buffet } from '../flight/stall';
import { cheer } from './airfields';
import { Airfield, type BaseView } from './base/airfield';
import type { Film } from './base/takeoff';
import { Camera } from './camera';
import { drawClouds } from './clouds';
import { drawThermalHints, drawThermalRing, Dust, Trail } from './effects';
import { Fog } from './fog';
import { drawLandingFields } from './landing';
import { drawRescues } from './rescue';
import type { Mark } from '../school/marks';
import { drawMarks } from './marks';
import { GhostPlane, type GhostView, type Label } from './ghost';
import { Companion } from './companions';
import type { Racer } from '../race/race';
import { drawHorizon } from './horizon';
import { drawGlider, ELEVATION_SIN } from './glider';
import { lit, paletteAt, type Palette } from './palette';
import type { GhostTrack } from '../meta/ghost';
import { Quality } from './quality';
import { drawCloudShadows } from './shadows';
import { CLUB_LOOK, lookOf, type Look } from './shape';
import { drawShowers } from './showers';
import { drawRidgeWind, drawTerrain } from './terrain';
import { drawWaves, waveCeiling } from './waves';

/** Der gezeichnete Kreis ist größer als der geflogene, sonst sähe man ihn kaum. */
const RING_X = 78;

export class Renderer {
  camera = new Camera();
  private film: Film | null = null;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly trail = new Trail();
  private readonly dust = new Dust();
  private readonly ghost = new GhostPlane(RING_X);
  /** Wer im selben Rennen fliegt, außer dem Flugzeug in der Mitte */
  private companions: Companion[] = [];
  private readonly fog = new Fog();
  readonly airfield = new Airfield();
  private readonly quality = new Quality();
  private game!: Game;
  private aids!: Aids;
  private look: Look = CLUB_LOOK;
  private ghostLook: Look = CLUB_LOOK;
  private previous = { x: 0, alt: 0 };
  /** Abstand des gezeichneten Flugzeugs von seiner echten Position, in Pixeln */
  private offset = { x: 0, y: 0 };
  /** Wo das Flugzeug zuletzt gezeichnet wurde, für die Anzeige darüber */
  readonly planeAt = { x: 0, y: 0 };
  private ring = 0;
  private flex = 0;
  private shake = 0;
  private clock = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    // Meldet auch, wenn ein anfangs unsichtbares Fenster seine erste Größe bekommt.
    new ResizeObserver(() => this.resize()).observe(document.documentElement);
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => this.quality.restart());
  }

  private resize(): void {
    // Nie gröber als ein Bildpunkt je Pixel, sonst wird es auf großen Bildschirmen unscharf.
    const full = Math.min(2, devicePixelRatio || 1);
    const ratio = Math.max(Math.min(1, full), full * this.quality.scale);
    this.canvas.width = Math.round(innerWidth * ratio);
    this.canvas.height = Math.round(innerHeight * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.camera.resize(innerWidth, innerHeight);
  }

  /** Zeichen in der Landschaft, solange eine Übung welche hat */
  marks: ((game: Game) => readonly Mark[]) | null = null;

  attach(game: Game, aids: Aids): void {
    this.game = game;
    this.marks = null;
    this.aids = aids;
    this.look = lookOf(game.plane);
    this.trail.clear();
    this.ghost.reset();
    this.companions = [];
    this.fog.reset();
    this.offset = { x: 0, y: 0 };
    this.remember();
    game.events.on('touchdown', ({ result }) => {
      const g = game.state.glider;
      const crash = result.kind === 'crash';
      const p = paletteAt(game.state.hour);
      this.shake = crash ? 1 : result.soft ? 0.08 : 0.3;
      if (result.soft && result.surface === 'airfield') cheer(game.world, g.x);
      this.dust.burst(this.camera.sx(g.x), this.camera.sy(g.alt), crash ? 40 : 14, lit(crash ? '#8d7a62' : '#d8cfae', p), crash ? 210 : 90);
    });
  }

  /** Geist, der in dieser Runde mitfliegt, ohne Angabe im selben Muster. */
  setGhost(track: GhostTrack | null, plane: Plane | null = this.game.plane): void {
    this.ghostLook = lookOf(plane);
    this.ghost.setTrack(track);
  }

  setCompanions(others: readonly Racer[]): void {
    this.companions = others.map((r) => new Companion(r, RING_X));
  }

  /** Vor jedem Simulationsschritt aufrufen, damit dazwischen interpoliert werden kann. */
  remember(): void {
    this.previous.x = this.game.state.glider.x;
    this.previous.alt = this.game.state.glider.alt;
    for (const one of this.companions) one.remember();
  }

  /** Der Flugplatz hinter den Menüs */
  drawBase(view: BaseView, dt: number): void {
    this.clock += dt;
    if (devicePixelRatio > 1 && this.quality.note(dt)) this.resize();
    this.airfield.draw(this.ctx, innerWidth, innerHeight, view, this.clock, dt);
  }

  /** Uhr aller Bewegungen im Bild */
  get time(): number {
    return this.clock;
  }

  /** Richtet eine Kamera auf das Flugzeug an dieser Stelle. */
  aim(cam: Camera, x: number, velocity: number, alt: number, hour: number, dt: number): void {
    const { world } = this.game;
    const base = cloudBase(hour, world.regionAt(x));
    cam.follow(x, velocity, alt, this.game.air.sky.waves ? waveCeiling(world, x, base) : base, dt);
  }

  planeSize(cam: Camera = this.camera): number {
    return 9.5 * cam.ui * clamp(0.75 + cam.scale * 0.65, 0.85, 1.15);
  }

  /** Ein Bild der Fahrt vom Platz in die Flugansicht. Das Spiel ruht dabei noch. */
  drawFilm(film: Film, dt: number): void {
    const own = this.camera;
    this.camera = film.camera;
    this.film = film;
    this.draw(dt, 0);
    this.camera = own;
    this.film = null;
  }

  draw(dt: number, alpha: number): void {
    const { ctx, camera: cam, game, film } = this;
    const s = game.state;
    const g = s.glider;
    this.clock += dt;
    // Ohne sichtbare Fläche gibt es nichts zu zeichnen, und die Kamera würde durch 0 teilen.
    if (cam.width < 1 || cam.height < 1) return;
    if (devicePixelRatio > 1 && this.quality.note(dt)) this.resize();
    const x = lerp(this.previous.x, g.x, alpha);
    const alt = lerp(this.previous.alt, g.alt, alpha);
    const circle = s.circle;
    const moving = s.phase === 'flying' || s.phase === 'launch' || s.phase === 'rollout';
    const hour = film?.hour ?? s.hour;
    const { sky } = game.air;
    const waving = sky.waves;
    if (!film) this.aim(cam, circle ? circle.cx : x, moving ? g.speed * Math.cos(g.pitch) : 0, alt, hour, dt);

    this.shake *= Math.exp(-5 * dt);
    ctx.save();
    ctx.translate(Math.sin(this.clock * 71) * this.shake * 14, Math.cos(this.clock * 83) * this.shake * 14);
    const cover = film ? film.cover(game.air.cover(s.time)) : game.air.cover(s.time);
    const p = drawHorizon({ ctx, cam, world: game.world, x: circle ? circle.cx : x, light: paletteAt(hour), seed: s.seed, hour, clock: this.clock, clouds: sky.clouds, puffs: sky.clouds && !game.rules.lanes, cover });
    // Was der Platz noch nicht zeigt, kommt während der Fahrt weich dazu.
    ctx.globalAlpha = film?.air ?? 1;
    drawClouds(ctx, cam, p, game.air, s.seed, s.time, hour, g.lane);
    if (waving) drawWaves(ctx, cam, p, game.world, s.seed, hour, this.clock, this.aids.air);
    if (sky.showers) drawShowers(ctx, cam, game.world, p, s.seed, s.time, hour, sky.showers);
    drawThermalHints(ctx, cam, p, game.air, game.world, s.seed, s.time, hour, this.aids.air, g.lane);
    ctx.globalAlpha = 1;
    drawTerrain(ctx, cam, game.world, p, s.seed, this.clock);
    drawCloudShadows(ctx, cam, p, game);
    drawRescues(ctx, cam, p, game.air, s.time, this.clock, hour);
    if (this.aids.arrival && !film) drawLandingFields(ctx, cam, game, this.clock);
    if (this.aids.air) drawRidgeWind(ctx, cam, game.world, p, s.seed, this.clock);
    // Ohne direkte Sonne liegt alles in mattem Licht.
    if (cover > 0) {
      ctx.fillStyle = `rgba(58,72,92,${0.2 * cover * (film?.air ?? 1)})`;
      ctx.fillRect(-20, -20, cam.width + 40, cam.height + 40);
    }
    const marks = this.marks?.(game) ?? [];
    drawMarks(ctx, cam, marks, this.clock, 'behind');
    film?.ground(ctx, p);
    if (s.phase === 'launch') this.drawCable(p, x, alt);
    if (this.ghost.active) this.drawGhost(p, x, alt, alpha, dt);
    const labels: Label[] = [];
    // Am Platz steht man allein, erst an der Winde sind die anderen dabei.
    if (!film) for (const one of this.companions) one.draw(ctx, cam, p, this.viewOf(x, alt, alpha), alpha, labels, g.lane ?? 0);
    const cloud = cloudAt(game.air, s.seed, x, alt, s.time, s.glider.lane);
    this.fog.behind(ctx, cam, p, cloud, cam.sx(x) + this.offset.x, cam.sy(alt) + this.offset.y, x, alt, this.clock, dt);
    this.drawPlane(p, x, alt, dt);
    drawMarks(ctx, cam, marks, this.clock, 'front');
    this.fog.before(ctx, cam, p, cloud, x, alt, this.clock);
    this.dust.draw(ctx, dt, cam.ui);
    ctx.restore();
  }

  private drawGhost(p: Palette, x: number, alt: number, alpha: number, dt: number): void {
    this.ghost.draw(this.ctx, this.camera, p, this.game.world, this.viewOf(x, alt, alpha), dt);
  }

  private viewOf(x: number, alt: number, alpha: number): GhostView {
    const { camera: cam, game } = this;
    const { time, phase } = game.state;
    return {
      // Derselbe Augenblick zwischen zwei Schritten, in dem auch das eigene Flugzeug gezeichnet wird.
      time: time - (1 - alpha) * TUNING.step,
      phase,
      x,
      px: cam.sx(x) + this.offset.x,
      py: cam.sy(alt) + this.offset.y,
      size: this.planeSize(),
      look: this.ghostLook,
    };
  }

  private drawPlane(p: Palette, x: number, alt: number, dt: number): void {
    const { ctx, camera: cam, game } = this;
    const s = game.state;
    const g = s.glider;
    const circle = s.circle;
    this.ring += ((circle ? 1 : 0) - this.ring) * approach(7, dt);

    if (circle) {
      const R = TUNING.circle.radius;
      // Ein enger Kreis sieht auch enger aus.
      const wide = (circle.radius ?? R) / R;
      const grow = clamp(circle.time / 0.45, 0, 1);
      const rx = lerp(R * cam.scale, RING_X * cam.ui * wide, grow * grow * (3 - 2 * grow));
      const ry = rx * ELEVATION_SIN;
      const cx = cam.sx(circle.cx);
      const cy = cam.sy(alt) - (circle.cz - R) * cam.scale * ELEVATION_SIN - R * cam.scale * ELEVATION_SIN;
      const px = cx + Math.sin(circle.angle) * rx;
      // Rechtsherum läuft der Kreis gespiegelt.
      const turn = circle.turn ?? 1;
      const py = cy + Math.cos(circle.angle) * ry * turn;
      // Beim Eindrehen weich aus der Geradeausposition in den Kreis übergehen.
      this.offset.x = px - cam.sx(x);
      this.offset.y = py - cam.sy(alt) - (1 - grow) * (cy + ry * turn - cam.sy(alt));
      if (this.aids.ring) drawThermalRing(ctx, cx, cy, rx, ry * turn, circle.samples, circle.angle, cam.ui, this.ring);
    } else {
      const fade = 1 - approach(4, dt);
      this.offset.x *= fade;
      this.offset.y *= fade;
    }

    // Vor dem Strömungsabriss schüttelt sich das Flugzeug.
    const rattle = game.rules.stall && s.phase === 'flying' ? buffet(g) * 2.2 * cam.ui : 0;
    const film = this.film?.plane;
    const px = film?.x ?? cam.sx(x) + this.offset.x + Math.sin(this.clock * 83) * rattle;
    const size = film?.size ?? this.planeSize();
    const grounded = s.phase === 'ready' || s.phase === 'rollout' || s.phase === 'finished';
    const py = film?.y ?? cam.sy(alt) + this.offset.y - (grounded || s.phase === 'launch' ? size * 0.45 : 0) + Math.sin(this.clock * 97) * rattle;

    if (s.phase === 'flying' || s.phase === 'circling') this.trail.add(cam.toWorldX(px), cam.toAlt(py), this.aids.trail ? g.reading : 0, this.clock);
    this.trail.draw(ctx, cam, this.clock);

    // Der Schatten am Boden macht die Höhe greifbar.
    const agl = Math.max(0, alt - game.world.heightAt(x));
    ctx.fillStyle = `rgba(20,30,40,${0.3 * (1 - clamp(agl / 700, 0, 1)) * (this.film?.air ?? 1)})`;
    ctx.beginPath();
    // Am Hang liegt er schräg, sonst schwebt eine Seite in der Luft.
    const reach = (size * 3) / cam.scale;
    const [behind, ahead] = [game.world.heightAt(x - reach), game.world.heightAt(x + reach)];
    const tilt = Math.atan2(behind - ahead, reach * 2);
    ctx.ellipse(px, (film?.ground ?? cam.sy(Math.min(game.world.heightAt(x), (behind + ahead) / 2))) + 4 * cam.ui, size * 4 * (this.look.half / 9), size * 0.55, tilt, 0, Math.PI * 2);
    ctx.fill();

    // Während der Fahrt hängen die Flächen wie am Boden. Von dort biegen sie sich beim Start nach oben.
    this.flex = film ? -0.3 : this.flex + (clamp(g.lift / 140, -0.4, 1.1) - this.flex) * approach(6, dt);
    this.planeAt.x = px;
    this.planeAt.y = py;
    drawGlider(ctx, px, py, size, { heading: g.heading, pitch: g.pitch, bank: g.bank, brakes: g.brakes, flex: film?.flex ?? (grounded ? -0.3 : this.flex) }, this.brighter(p), this.look);
  }

  private bright: { from: Palette; to: Palette } | null = null;
  /** Das Flugzeug muss auch in der Dämmerung gut zu sehen sein. */
  private brighter(p: Palette): Palette {
    if (this.bright?.from !== p) this.bright = { from: p, to: { ...p, tintAmount: p.tintAmount * 0.5 } };
    return this.bright!.to;
  }

  private drawCable(p: Palette, x: number, alt: number): void {
    const { ctx, camera: cam } = this;
    const winch = TUNING.world.startX + TUNING.launch.length * 1.35;
    ctx.strokeStyle = lit('#46505a', p, 0.7);
    ctx.lineWidth = 1.1 * cam.ui;
    ctx.beginPath();
    ctx.moveTo(cam.sx(x), cam.sy(alt));
    ctx.lineTo(cam.sx(winch), cam.sy(this.game.world.heightAt(winch)));
    ctx.stroke();
  }
}
