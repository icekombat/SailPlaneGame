import type { WeatherKind } from '../../air/weather';
import type { Level } from '../../config/levels';
import type { Plane } from '../../config/planes';
import type { RegionId } from '../../config/regions';
import { TUNING } from '../../config/tuning';
import { airOver, veilOf } from '../atmosphere';
import { drawBackdrop } from '../backdrop';
import { Camera } from '../camera';
import { drawGlider } from '../glider';
import { css, mix, paletteAt, type Palette } from '../palette';
import { lookOf } from '../shape';
import { drawSky } from '../sky';
import { drawClubhouse, drawHangar } from './buildings';
import { drawForeground, drawGrass, drawPath, drawTree, drawTreeline } from './ground';
import { layoutFor, type Layout, type Place } from './layout';
import { drawKeepsakes, drawStickers, PhotoBoard, type Memories } from './memories';
import { drawMapTable, drawMast, drawPerson, drawTaskBoard, drawTrailer, drawWindsock, type Dress } from './props';
import { drawRadio } from './radio';
import { Stage, type V2 } from './stage';

export interface BaseView {
  region: RegionId;
  weather: WeatherKind;
  /** Starker Wind, auch wenn die Wetterlage sonst eine andere ist */
  gusty?: boolean;
  hour: number;
  seed: number;
  level: Level;
  /** Startbereites Flugzeug, dahinter die Flugzeuge in der Halle */
  plane: Plane | null;
  parked: readonly Plane[];
  /** Anteil der verdienten Abzeichen, 0..1 */
  badges: number;
  memories: Memories;
  /** Ort unter Maus oder Tastaturfokus */
  hot: Place | null;
}

export interface Area {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** So viel höher als der Schirm ist das Bild des Platzes für die Fahrt beim Start */
export const SCENERY_DEEP = 1.5;

/** So weit fährt die Kamera beim Start die Ferne entlang */
export const PAN = 240;

/** Blick übers Land hinter dem Platz, der Horizont liegt auf Augenhöhe. */
class BaseCamera extends Camera {
  line = 0;
  override get groundLine(): number {
    return this.line;
  }
  constructor() {
    super();
    // Die Ferne liegt so, dass die Fahrt beim Start nur ein Stück weiterziehen muss.
    this.follow(TUNING.world.startX - PAN, 0, 0, 0, 0);
    this.scale = 0.4;
    this.spread = 1;
  }
}

/** Wo das startbereite Flugzeug im Bild steht und wo die Ferne beginnt */
export function spotOn(width: number, height: number) {
  const { eye, layout } = layoutFor(width, height);
  const { x, z } = layout.fly;
  const s = eye.focal / z;
  return {
    eye, layout,
    x: eye.centre + x * s,
    y: eye.horizon + (eye.level - 0.75) * s,
    ground: eye.horizon + eye.level * s,
    size: s * 0.86,
    horizon: eye.horizon,
    line: eye.horizon + (eye.level * eye.focal) / 118,
  };
}

const TEACHER: Dress = { shirt: '#e8662d', trousers: '#33475a', hair: '#8b8078', skin: '#e2ae84', hat: '#f2e6c4' };
const PILOT: Dress = { shirt: '#f4f1e6', trousers: '#5d6f5a', hair: '#4b3324', skin: '#efc09a', hat: '#cfd9df' };
const LISTENER: Dress = { shirt: '#3f7fae', trousers: '#3b4149', hair: '#2f2420', skin: '#c98f66', headset: true };
const GUEST: Dress = { shirt: '#5f9450', trousers: '#3d5670', hair: '#a8692f', skin: '#f0c9a0' };
const HELPER: Dress = { shirt: '#ffd36b', trousers: '#41566b', hair: '#2f2420', skin: '#a8714a' };

/** Der Flugplatz als Startbildschirm. Was stillsteht, wird nur einmal gemalt. */
export class Airfield {
  private readonly cam = new BaseCamera();
  private still: HTMLCanvasElement | null = null;
  private stillKey = '';
  private readonly photos = new PhotoBoard();
  private light: Palette | null = null;
  private bright: Palette | null = null;
  private lamps: V2[] = [];
  private glowing = 0;
  private hot: Place | null = null;

  draw(ctx: CanvasRenderingContext2D, width: number, height: number, view: BaseView, clock: number, dt: number): void {
    if (width < 1 || height < 1) return;
    const { eye, layout } = layoutFor(width, height);
    const { cam } = this;
    cam.resize(width, height);
    cam.line = spotOn(width, height).line;
    const p = airOver(view.region, paletteAt(view.hour));
    const cover = view.weather === 'showers' ? 0.35 : 0;
    drawSky(ctx, cam, p, view.hour, view.weather !== 'blue' ? veilOf(view.region) : null, cover);
    drawBackdrop(ctx, cam, p, view.seed, view.hour, clock, view.region, view.weather !== 'blue');

    this.circling(ctx, width, height, eye.horizon, p, clock);

    const ratio = ctx.canvas.width / width;
    const key = [width, height, ratio, view.region, JSON.stringify(view.memories)].join();
    if (!this.still || key !== this.stillKey || p !== this.light) {
      this.stillKey = key;
      this.light = p;
      // Das startbereite Flugzeug soll auch in der Dämmerung leuchten.
      this.bright = { ...p, tintAmount: p.tintAmount * 0.55 };
      this.still ??= document.createElement('canvas');
      this.still.width = ctx.canvas.width;
      this.still.height = ctx.canvas.height;
      const c = this.still.getContext('2d')!;
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      const painter = new Stage(c, eye, p);
      this.paint(painter, layout, view);
      this.photos.paint(painter, layout.photos.x, layout.photos.z, view.memories.sights, ratio);
    }
    ctx.drawImage(this.still, 0, 0, width, height);

    const s = new Stage(ctx, eye, p);
    this.moving(s, layout, view, clock);
    this.highlight(s, layout, view.hot, dt);
    this.photos.draw(ctx);
    this.start(s, layout, view, clock);
    drawForeground(s, clock);
  }

  private moving(s: Stage, l: Layout, view: BaseView, clock: number): void {
    drawWindsock(s, l.sock.x, l.sock.z, view.gusty || view.weather === 'windy' ? 0.95 : view.weather === 'blue' ? 0.35 : 0.6, clock);
    drawMast(s, l.badges.x, l.badges.z, view.badges, clock);
    for (const lamp of this.lamps) s.glow(lamp, s.scale(l.school.z) * 0.9, '255,205,120', 0.25 + 0.6 * s.dusk);
  }

  /**
   * Der Platz ohne Himmel und ohne das startbereite Flugzeug, für die Fahrt beim Start.
   * Das Bild ist dreimal so breit wie der Schirm, damit beim Zurückfahren keine Kante erscheint.
   */
  scenery(view: BaseView, width: number, height: number, ratio: number, clock: number): HTMLCanvasElement {
    const { eye, layout } = layoutFor(width, height);
    const p = airOver(view.region, paletteAt(view.hour));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * 3 * ratio);
    canvas.height = Math.round(height * SCENERY_DEEP * ratio);
    const c = canvas.getContext('2d')!;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    // Erst die Baumreihe für die Ränder
    const outer = new Stage(c, { ...eye, width: width * 3, centre: eye.centre + width }, p);
    // Unter dem Bildrand geht die Wiese weiter, sonst sähe man beim Zurückfahren ihre Kante.
    c.fillStyle = outer.c('#4f8138');
    c.fillRect(0, height - 1, width * 3, height * (SCENERY_DEEP - 1) + 1);
    drawTreeline(outer, view.region, layout.hangar);
    // In der Mitte stehen gleich die bekannten Bäume, die fremden laufen dorthin aus.
    const soft = c.createLinearGradient(width, 0, width * 2, 0);
    for (const [at, alpha] of [[0, 0], [0.06, 1], [0.94, 1], [1, 0]] as const) soft.addColorStop(at, `rgba(0,0,0,${alpha})`);
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = soft;
    c.fillRect(width, 0, width, height);
    c.globalCompositeOperation = 'source-over';
    // Darauf genau das Bild, das gerade zu sehen war
    c.translate(width, 0);
    const s = new Stage(c, eye, p);
    this.paint(s, layout, view);
    this.moving(s, layout, view, clock);
    this.photos.draw(c);
    this.people(s, layout, view, clock);
    c.translate(-width, 0);
    // Nach unten weich auslaufen
    const fade = c.createLinearGradient(0, height * 0.95, 0, height * SCENERY_DEEP);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(1, '#000');
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = fade;
    c.fillRect(0, height * 0.95, width * 3, height);
    // Das Standbild gehört danach neu gemalt, samt seiner Lampen.
    this.stillKey = '';
    return canvas;
  }

  /** Was am Himmel und ganz vorn noch lebt */
  alive(ctx: CanvasRenderingContext2D, view: BaseView, width: number, height: number, clock: number, sky: number, grass: number): void {
    const { eye } = layoutFor(width, height);
    const p = airOver(view.region, paletteAt(view.hour));
    ctx.save();
    if (sky > 0.01) {
      ctx.globalAlpha = sky;
      this.circling(ctx, width, height, eye.horizon, p, clock);
    }
    if (grass > 0.01) {
      ctx.globalAlpha = grass;
      ctx.translate(0, (1 - grass) * height * 0.22);
      drawForeground(new Stage(ctx, eye, p), clock);
    }
    ctx.restore();
  }

  /** Hoch über dem Wald kurbelt schon jemand, dazu ein paar Schwalben. */
  private circling(ctx: CanvasRenderingContext2D, width: number, height: number, horizon: number, p: Palette, clock: number): void {
    const unit = Math.min(height / 720, width / 700);
    const angle = clock * 0.34;
    const [x, y] = [width * 0.53 + Math.cos(angle) * 46 * unit, horizon * 0.42 - Math.sin(angle) * 13 * unit];
    drawGlider(ctx, x, y, 3.1 * unit, { heading: angle + Math.PI / 2, pitch: 0, bank: -0.5, brakes: 0, flex: 0.5 }, p);
    ctx.strokeStyle = css(mix(p.hillNear, [20, 34, 54], 0.6), 0.75);
    ctx.lineWidth = 1.5 * unit;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const bx = ((clock * (17 + i * 2) + i * 41 + width * 0.6) % (width + 200)) - 100;
      const by = horizon * (0.6 + 0.05 * Math.sin(i * 2.1 + clock * 0.5)) + i * 5;
      const flap = 2.6 + 2.2 * Math.sin(clock * 9 + i * 1.7);
      ctx.moveTo(bx - 6 * unit, by - flap * unit);
      ctx.quadraticCurveTo(bx - 2 * unit, by - flap * 0.7 * unit, bx, by);
      ctx.quadraticCurveTo(bx + 2 * unit, by - flap * 0.7 * unit, bx + 6 * unit, by - flap * unit);
    }
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  private paint(s: Stage, l: Layout, view: BaseView): void {
    drawTreeline(s, view.region, l.hangar);
    drawGrass(s, l.runway);
    const { school, hangar, tour, runway } = l;
    drawPath(s, [[hangar.x, hangar.z, 6.5], [hangar.x - 1, hangar.z - 6, 5], [hangar.x - 3, (hangar.z + runway.far) / 2, 3], [l.fly.x - 1, runway.far, 2.4]]);
    drawHangar(s, hangar.x, hangar.z, view.parked.map(lookOf));
    drawTree(s, view.region, school.x + 1.4, school.z + 13, 11, 71);
    this.lamps = drawClubhouse(s, school.x, school.z).lamps;
    drawKeepsakes(s, school.x, school.z, view.memories);
    drawTrailer(s, tour.x, tour.z);
    drawStickers(s, tour.x, tour.z, view.memories.stages);
    drawMapTable(s, l.free.x, l.free.z);
    drawTaskBoard(s, l.daily.x, l.daily.z);
    drawRadio(s, l.radio.x, l.radio.z);
  }

  /** Warmer Lichtfleck unter dem Ort, auf den man zeigt */
  private highlight(s: Stage, l: Layout, hot: Place | null, dt: number): void {
    if (hot) this.hot = hot;
    this.glowing += ((hot ? 1 : 0) - this.glowing) * (1 - Math.exp(-9 * dt));
    if (!this.hot || this.glowing < 0.02) return;
    const { x, z, half } = this.footprint(l, this.hot);
    const [px, py] = s.at(x, 0, z);
    const k = s.scale(z);
    s.ctx.save();
    s.ctx.translate(px, py);
    s.ctx.scale(1, 0.24);
    s.glow([0, 0], half * k * 1.7, '255,240,170', 0.75 * this.glowing);
    s.ctx.restore();
  }

  private footprint(l: Layout, place: Place): { x: number; z: number; half: number } {
    const { x, z } = l[place];
    if (place === 'school') return { x: x + 5.5, z: z - 4, half: 6.5 };
    if (place === 'tour') return { x: x + 7, z, half: 7.5 };
    return { x, z, half: { hangar: 11, badges: 4, daily: 2, free: 2.4, fly: 5, level: 1.8, radio: 1.2 }[place] };
  }

  /** Startbereites Flugzeug und die Menschen darum herum */
  private start(s: Stage, l: Layout, view: BaseView, clock: number): void {
    const { fly } = l;
    const size = s.scale(fly.z) * 0.86;
    const [px, py] = s.at(fly.x, 0.75, fly.z);
    this.planeShadow(s, l, view);
    drawGlider(s.ctx, px, py, size, { heading: 0, pitch: 0, bank: 0, brakes: 0, flex: -0.35 + Math.sin(clock * 1.7) * 0.02 }, this.bright!, lookOf(view.plane));
    this.people(s, l, view, clock);
  }

  /** Schatten der langen Flächen, schräg wie sie selbst */
  planeShadow(s: Stage, l: Layout, view: BaseView): void {
    const { fly } = l;
    const { half } = lookOf(view.plane);
    const size = s.scale(fly.z) * 0.86;
    s.ctx.save();
    const [gx, gy] = s.at(fly.x - 0.7, 0, fly.z);
    s.ctx.translate(gx, gy);
    s.ctx.fillStyle = `rgba(12,34,42,${0.26 * s.sun})`;
    s.ctx.beginPath();
    s.ctx.ellipse(0, 0, half * size * 0.5, size * 0.42, -0.66, 0, Math.PI * 2);
    s.ctx.fill();
    s.ctx.beginPath();
    s.ctx.ellipse(-size * 0.3, size * 0.1, size * 3.7, size * 0.42, 0.13, 0, Math.PI * 2);
    s.ctx.fill();
    s.ctx.restore();
  }

  private people(s: Stage, l: Layout, view: BaseView, clock: number): void {
    const { level, daily, free } = l;
    drawPerson(s, free.x + 2.5, free.z + 0.4, GUEST, -1, { point: true });
    drawPerson(s, daily.x + 1.95, daily.z - 0.2, HELPER, -1);
    const wave = Math.sin(clock * 5);
    if (view.level === 'easy') {
      drawPerson(s, level.x - 0.75, level.z, TEACHER, 1, { wave });
      drawPerson(s, level.x + 0.5, level.z + 0.2, PILOT, -1);
    } else drawPerson(s, level.x, level.z, view.level === 'pilot' ? PILOT : LISTENER, 1, view.level === 'pilot' ? { point: true } : {});
  }

  /** Flächen auf dem Bildschirm, die man anklicken kann */
  static areas(width: number, height: number): Record<Place, Area> {
    const { eye, layout: l } = layoutFor(width, height);
    const of = (x0: number, x1: number, high: number, z: number, low = 0): Area => {
      const k = eye.focal / z;
      return {
        left: eye.centre + x0 * k, width: (x1 - x0) * k,
        top: eye.horizon + (eye.level - high) * k, height: (high - low) * k,
      };
    };
    return {
      hangar: of(l.hangar.x - 11.5, l.hangar.x + 11.5, 8.1, l.hangar.z),
      school: of(l.school.x, l.school.x + 11, 6.4, l.school.z),
      badges: of(l.badges.x - 2.6, l.badges.x + 2.6, 12.2, l.badges.z),
      tour: of(l.tour.x, l.tour.x + 14, 2.2, l.tour.z),
      daily: of(l.daily.x - 1.6, l.daily.x + 1.6, 3, l.daily.z),
      free: of(l.free.x - 2.2, l.free.x + 2.2, 1.9, l.free.z),
      fly: of(l.fly.x - 3.4, l.fly.x + 3.4, 2.4, l.fly.z),
      level: of(l.level.x - 1.7, l.level.x + 1.5, 2, l.level.z),
      radio: of(l.radio.x - 1.3, l.radio.x + 1.3, 2.4, l.radio.z),
    };
  }
}
