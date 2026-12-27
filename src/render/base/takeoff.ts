/*
 * Start ohne Schnitt: Die Schilder gehen, das Seil strafft sich, das Flugzeug rollt an,
 * und die Kamera fährt zurück in die Seitenansicht. Das Spiel ruht, bis sie dort ist.
 */
import { TUNING } from '../../config/tuning';
import type { Game } from '../../core/game';
import { lerp, smoothstep } from '../../core/math';
import { Camera } from '../camera';
import { lit, type Palette } from '../palette';
import type { Renderer } from '../renderer';
import { PAN, SCENERY_DEEP, spotOn, type BaseView } from './airfield';
import { Stage } from './stage';

/** Dauer der Fahrt und der bloßen Überblendung in Sekunden */
export const DURATION = 1.5;
export const CALM = 0.25;

export interface Plan {
  done: boolean;
  /** Deckkraft der Schilder und des letzten Bildes vom Platz */
  signs: number;
  still: number;
  /** Seil: sichtbar und straff, je 0..1 */
  cable: number;
  taut: number;
  /** Kamerafahrt, 0 = Platz, 1 = Flugansicht */
  camera: number;
  /** Anrollen, 0..1 */
  roll: number;
  /** Deckkraft von Gebäuden und Wiese, Vordergrund und dem, was am Himmel dazukommt */
  field: number;
  grass: number;
  air: number;
}

/** Der Ablauf zur Zeit t. Bei ruhiger Darstellung steht gleich die Flugansicht da. */
export function planAt(t: number, calm = false): Plan {
  if (calm) {
    const still = 1 - smoothstep(0, CALM, t);
    return { done: t >= CALM, signs: still, still, cable: 1, taut: 1, camera: 1, roll: 1, field: 0, grass: 0, air: 1 };
  }
  const camera = smoothstep(0.25, DURATION, t);
  const signs = 1 - smoothstep(0, 0.25, t);
  return {
    done: t >= DURATION,
    signs,
    still: signs,
    cable: smoothstep(0, 0.2, t),
    taut: smoothstep(0.1, 0.45, t),
    camera,
    roll: smoothstep(0.2, DURATION, t),
    field: 1 - smoothstep(0.2, 0.66, camera),
    grass: 1 - smoothstep(0, 0.3, camera),
    air: smoothstep(0.15, 0.9, camera),
  };
}

/** Was der Renderer für ein Bild der Fahrt braucht */
export interface Film {
  camera: Camera;
  hour: number;
  air: number;
  cover(flight: number): number;
  plane: { x: number; y: number; size: number; ground: number; flex: number };
  /** Platz und Seil, hinter dem Flugzeug */
  ground(ctx: CanvasRenderingContext2D, p: Palette): void;
}

class FilmCamera extends Camera {
  line = 0;
  override get groundLine(): number {
    return this.line;
  }
}

interface Run {
  game: Game;
  view: BaseView;
  go: () => void;
  time: number;
  calm: boolean;
  /** Das letzte Bild vom Platz */
  still: HTMLCanvasElement;
  scenery: HTMLCanvasElement | null;
  size: string;
}

export class Takeoff {
  private run: Run | null = null;
  private readonly camera = new FilmCamera();
  private readonly end = new Camera();
  /** Nur beim Entwickeln: hält die Fahrt an diesem Zeitpunkt an. */
  hold: number | null = null;

  constructor(private readonly renderer: Renderer, private readonly canvas: HTMLCanvasElement, private readonly title: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (!this.run || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pause überspringt auch, darf danach aber wirken.
      if (e.code === 'Escape' || e.code === 'KeyP') return this.finish();
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      // Dieser Druck gehört der Fahrt und klinkt nichts aus.
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) this.finish();
    }, true);
    addEventListener('pointerdown', (e) => {
      if (!this.run) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.finish();
    }, true);
    // Wer wegschaut, findet das Spiel wie bei jedem Start pausiert vor.
    addEventListener('blur', () => this.finish());
    document.addEventListener('visibilitychange', () => document.hidden && this.finish());
    if (import.meta.env.DEV) Object.assign(window, { takeoff: this });
  }

  get running(): boolean {
    return this.run !== null;
  }

  /** `go` startet das Spiel, wenn die Fahrt vorbei ist. */
  begin(game: Game, view: BaseView, go: () => void): void {
    const still = document.createElement('canvas');
    still.width = this.canvas.width;
    still.height = this.canvas.height;
    still.getContext('2d')!.drawImage(this.canvas, 0, 0);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.run = { game, view, go, time: 0, calm, still, scenery: null, size: '' };
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.title.hidden = false;
    this.title.classList.add('leaving');
  }

  /** Verwirft die Fahrt, ohne zu starten. */
  cancel(): void {
    if (!this.run) return;
    this.run = null;
    this.title.hidden = true;
    this.title.classList.remove('leaving');
    this.title.style.opacity = '';
  }

  private finish(): void {
    const run = this.run;
    if (!run) return;
    this.cancel();
    // Die eigene Kamera steht sofort dort, wo die Fahrt endet.
    this.renderer.camera.snap();
    run.go();
  }

  /** Zeichnet das nächste Bild. false, wenn nichts (mehr) läuft und das Spiel selbst dran ist. */
  tick(dt: number): boolean {
    const run = this.run;
    if (!run) return false;
    // Der Ruckler beim Malen des Platzes im ersten Bild soll nichts überspringen. Danach zählt die echte Zeit, sonst zöge es sich auf langsamen Geräten.
    run.time = this.hold ?? run.time + Math.min(dt, run.time < 0.1 ? 0.05 : 0.1);
    const plan = planAt(run.time, run.calm);
    if (plan.done && this.hold === null) {
      this.finish();
      return false;
    }
    this.title.style.opacity = String(plan.signs);
    this.draw(run, plan, dt);
    return true;
  }

  private draw(run: Run, plan: Plan, dt: number): void {
    const { renderer, camera, end } = this;
    const { game, view } = run;
    const width = innerWidth;
    const height = innerHeight;
    if (width < 1 || height < 1) return;
    const g = game.state.glider;
    const hour = game.state.hour;
    const u = plan.camera;
    const spot = spotOn(width, height);

    // Hier endet die Fahrt: genau das erste Bild des Windenstarts.
    end.resize(width, height);
    end.snap();
    renderer.aim(end, g.x, 0, g.alt, hour, 0);
    const size = renderer.planeSize(end);
    const rest = { x: end.sx(g.x), ground: end.sy(g.alt) };

    camera.resize(width, height);
    camera.snap();
    renderer.aim(camera, g.x - PAN * (1 - u), 0, g.alt, hour, 0);
    camera.scale = lerp(0.4, end.scale, u);
    camera.spread = lerp(1, end.spread, u);
    camera.line = lerp(spot.line, end.groundLine, u);

    // Größe im Verhältnis, so wirkt das Zurückfahren gleichmäßig.
    const now = spot.size * (size / spot.size) ** u;
    const x = lerp(spot.x, rest.x, u) + Math.sin(Math.PI * u) * width * 0.04;
    const ground = lerp(spot.ground, rest.ground, u);
    const y = ground - now * lerp((spot.ground - spot.y) / spot.size, 0.45, u);

    const key = `${width}x${height}`;
    if (plan.field > 0 && run.size !== key) {
      run.size = key;
      run.scenery = renderer.airfield.scenery(view, width, height, Math.min(this.canvas.width / width, 1.25), renderer.time);
    }

    const film: Film = {
      camera,
      hour: lerp(view.hour, hour, u),
      air: plan.air,
      cover: (flight) => lerp(view.weather === 'showers' ? 0.35 : 0, flight, u),
      plane: { x, y, size: now, ground, flex: lerp(-0.35, -0.3, u) },
      ground: (ctx, p) => {
        const zoom = now / spot.size;
        // Der Boden des Platzes kippt mit dem Horizont in die Seitenansicht.
        const horizon = camera.line - (spot.line - spot.horizon) * zoom;
        const flat = Math.max(0.02, (ground - horizon) / (spot.ground - spot.horizon));
        const place = (rolled: number) => {
          ctx.translate(x, ground);
          ctx.scale(zoom, flat);
          ctx.translate(-spot.x - rolled, -spot.ground);
        };
        if (plan.field > 0 && run.scenery) {
          ctx.save();
          ctx.globalAlpha = plan.field;
          place(plan.roll * width * 0.55);
          ctx.drawImage(run.scenery, -width, 0, width * 3, height * SCENERY_DEEP);
          ctx.restore();
        }
        if (u < 1) {
          ctx.save();
          ctx.globalAlpha = 1 - u;
          place(0);
          renderer.airfield.planeShadow(new Stage(ctx, spot.eye, p), spot.layout, view);
          ctx.restore();
        }
        this.cable(ctx, p, plan, { x, ground, size: now, zoom }, spot.ground, end, width);
      },
    };
    renderer.drawFilm(film, dt);

    const ctx = this.canvas.getContext('2d')!;
    renderer.airfield.alive(ctx, view, width, height, renderer.time, 1 - smoothstep(0, 0.3, u), plan.grass);
    if (plan.still > 0) {
      ctx.globalAlpha = plan.still;
      ctx.drawImage(run.still, 0, 0, width, height);
      ctx.globalAlpha = 1;
    }
  }

  /** Das Seil liegt erst locker im Gras und spannt sich dann zur Winde. */
  private cable(ctx: CanvasRenderingContext2D, p: Palette, plan: Plan, plane: { x: number; ground: number; size: number; zoom: number }, from: number, end: Camera, width: number): void {
    const { x, ground, size } = plane;
    const u = plan.camera;
    const winch = TUNING.world.startX + TUNING.launch.length * 1.35;
    const [ax, ay] = [x + size * 2.6 * (1 - u), ground - size * 0.5 * (1 - u)];
    const bx = lerp(width * 1.1, end.sx(winch), u);
    const by = lerp(from, end.sy(this.run!.game.world.heightAt(winch)), u);
    const slack = (1 - plan.taut) * 46 * plane.zoom;
    ctx.save();
    ctx.globalAlpha = plan.cable;
    ctx.strokeStyle = lit('#46505a', p, lerp(0.85, 0.7, u));
    ctx.lineWidth = lerp(2.2, 1.1, u) * end.ui;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.bezierCurveTo(lerp(ax, bx, 0.15), ay + slack * 1.4, lerp(ax, bx, 0.6), by + slack * 1.2, bx, by);
    ctx.stroke();
    ctx.restore();
  }
}
