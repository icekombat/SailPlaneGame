import type { WeatherKind } from '../../air/weather';
import type { Plane } from '../../config/planes';
import type { RegionId } from '../../config/regions';
import { airOver, veilOf } from '../atmosphere';
import { drawBackdrop } from '../backdrop';
import { Camera } from '../camera';
import { AZIMUTH, drawGlider, ELEVATION_SIN, type GliderPose } from '../glider';
import { paletteAt, type Palette } from '../palette';
import { lookOf, type Look } from '../shape';
import { drawSky } from '../sky';
import { GERMANY } from './germany-shape';
import { drawTree } from './ground';
import { drawPerson, drawTrailer, drawWindsock, type Dress } from './props';
import { rnd, Stage, type Eye, type V2, type V3 } from './stage';

/** Was draußen vor den Toren liegt */
export interface HallView {
  region: RegionId;
  weather: WeatherKind;
  hour: number;
  seed: number;
}

/** Freie Fläche des Bildschirms, in der die Flugzeuge stehen sollen */
export interface Room {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Stellplätze: Mitten in Metern und wie schräg die Flugzeuge stehen */
export interface Row {
  planes: readonly (Plane | null)[];
  centres: readonly number[];
}

/** Tiefe der Stellplätze, der Rückwand und der vorderen Kante, in Metern */
const PLANE_Z = 20;
const BACK = 27;
const FRONT = 9;
/** Länge eines Hallenfelds: abwechselnd Tor und Wand */
const BAY = 13;
const DOOR_HALF = 5.4;

/** Augenhöhe, Wand und Tor. In einer schmalen, hohen Fläche steht man höher und die Halle ist höher. */
const WIDE = { eye: 2.9, wall: 7.7, door: 5.9 };
const NARROW = { eye: 4.6, wall: 10.4, door: 8 };
export const isNarrow = (room: Room) => room.width < room.height * 1.6;

/** So schräg stehen die Flugzeuge: Nase nach vorn links. Im Hochformat stärker, damit sie größer werden. */
const turn = (narrow: boolean) => (narrow ? 1.05 : 0.62);
/** Anteil der Spannweite, den man so von vorn sieht */
export const seenSpan = (narrow: boolean) => Math.cos(turn(narrow));

class HallCamera extends Camera {
  line = 0;
  override get groundLine(): number {
    return this.line;
  }
}

const MECHANIC: Dress = { shirt: '#3f6f9a', trousers: '#2f4256', hair: '#4b3324', skin: '#d9a077' };
const PILOTS: readonly Dress[] = [
  { shirt: '#e8662d', trousers: '#33475a', hair: '#2f2420', skin: '#e2ae84', hat: '#f2e6c4' },
  { shirt: '#f4f1e6', trousers: '#5d6f5a', hair: '#a8692f', skin: '#f0c9a0' },
  { shirt: '#5f9450', trousers: '#3d5670', hair: '#8b8078', skin: '#c98f66', hat: '#cfd9df' },
];

/** Alles, was zum Zeichnen eines Bildes gebraucht wird */
interface Shot {
  s: Stage;
  /** Pixel je Meter in der Tiefe der Flugzeuge */
  ppm: number;
  floor: number;
  narrow: boolean;
  size: typeof WIDE;
  /** Kameraort in Metern */
  pos: number;
}

/** Die Halle von innen. Was stillsteht, wird nur gemalt, wenn sich der Blick ändert. */
export class Hall {
  private readonly cam = new HallCamera();
  private still: HTMLCanvasElement | null = null;
  private stillKey = '';
  private outside: HTMLCanvasElement | null = null;
  private outsideKey = '';
  private doors: Room[] = [];
  /** Pixel je Meter in der Tiefe der Flugzeuge, zum Wischen */
  ppm = 1;

  draw(ctx: CanvasRenderingContext2D, width: number, height: number, view: HallView, row: Row, room: Room, pos: number, clock: number): void {
    if (width < 2 || height < 2 || room.width < 2 || room.height < 2) return;
    const narrow = isNarrow(room);
    const size = narrow ? NARROW : WIDE;
    // Ein Maßstab für alle: So stimmen die Größen untereinander.
    const ppm = Math.min(room.width / (narrow ? 15.5 : 25), room.height / (narrow ? 11 : 9.2));
    this.ppm = ppm;
    // Unter den Rädern bleibt Platz für die vordere Flächenspitze und die Stellplatznummer.
    const floor = room.top + room.height - ppm * (narrow ? 2.8 : 2.3);
    const focal = ppm * PLANE_Z;
    const eye: Eye = { width, height, centre: room.left + room.width / 2, horizon: floor - size.eye * ppm, focal, level: size.eye };

    const ratio = ctx.canvas.width / width;
    const key = [width, height, ratio, ppm.toFixed(2), floor | 0, eye.centre | 0, view.region, view.weather, view.hour, pos.toFixed(3)].join();
    if (!this.still || key !== this.stillKey) {
      this.stillKey = key;
      this.still ??= document.createElement('canvas');
      if (this.still.width !== ctx.canvas.width || this.still.height !== ctx.canvas.height) {
        this.still.width = ctx.canvas.width;
        this.still.height = ctx.canvas.height;
      }
      const c = this.still.getContext('2d')!;
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      const day = airOver(view.region, paletteAt(view.hour));
      // Drinnen ist das Licht ruhiger als draußen.
      const inside = { ...day, tintAmount: day.tintAmount * 0.45 };
      this.paint({ s: new Stage(c, eye, inside), ppm, floor, narrow, size, pos }, day, view, row, ratio);
    }
    ctx.drawImage(this.still, 0, 0, width, height);
    this.alive(ctx, eye, view, ppm, clock);
  }

  private paint(shot: Shot, day: Palette, view: HallView, row: Row, ratio: number): void {
    const { s } = shot;
    const { ctx, eye } = s;
    ctx.fillStyle = s.c('#2a2f36');
    ctx.fillRect(0, 0, eye.width, eye.height);
    const reach = eye.width / eye.focal * BACK + BAY;
    const first = Math.floor((shot.pos - reach) / BAY);
    const last = Math.ceil((shot.pos + reach) / BAY);
    const bays = Array.from({ length: last - first + 1 }, (_, i) => first + i);

    roof(shot);
    backWall(shot, bays);
    this.lookOut(shot, bays.filter(isDoor), day, view, ratio);
    for (const n of bays) (isDoor(n) ? doorFrame : workshop)(shot, n);
    floorSlab(shot, bays);
    columns(shot, bays);
    trusses(shot, bays);
    this.fleet(shot, row);
    lamps(shot);
    vignette(shot);
  }

  /** Der Blick durch die offenen Tore: derselbe Himmel und dieselbe Ferne wie am Platz. */
  private lookOut(shot: Shot, doors: readonly number[], day: Palette, view: HallView, ratio: number): void {
    const { s, pos } = shot;
    const { ctx, eye } = s;
    this.doors = doors
      .map((n) => {
        const [x0, y0] = s.at(n * BAY - DOOR_HALF - pos, shot.size.door, BACK);
        const [x1, y1] = s.at(n * BAY + DOOR_HALF - pos, 0, BACK);
        return { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
      })
      .filter((d) => d.left < eye.width && d.left + d.width > 0);
    if (!this.doors.length) return;

    const key = [eye.width, eye.height, ratio, eye.horizon | 0, view.region, view.weather, view.hour].join();
    if (!this.outside || key !== this.outsideKey) {
      this.outsideKey = key;
      this.outside ??= document.createElement('canvas');
      this.outside.width = ctx.canvas.width;
      this.outside.height = ctx.canvas.height;
      const c = this.outside.getContext('2d')!;
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      const { cam } = this;
      cam.resize(eye.width, Math.max(eye.horizon * 1.25, 120));
      cam.line = eye.horizon;
      const clouds = view.weather !== 'blue';
      drawSky(c, cam, day, view.hour, clouds ? veilOf(view.region) : null, view.weather === 'showers' ? 0.35 : 0);
      drawBackdrop(c, cam, day, view.seed, view.hour, 0, view.region, clouds);
      meadow(new Stage(c, eye, day), view.region);
    }
    ctx.save();
    ctx.beginPath();
    for (const d of this.doors) ctx.rect(d.left, d.top, d.width, d.height);
    ctx.clip();
    ctx.drawImage(this.outside, 0, 0, eye.width, eye.height);
    ctx.restore();
  }

  private fleet(shot: Shot, row: Row): void {
    const { s, ppm, pos, floor } = shot;
    const { eye } = s;
    row.planes.forEach((plane, i) => {
      const look = lookOf(plane);
      const x = eye.centre + (row.centres[i] - pos) * ppm;
      const reach = (look.half + 3) * ppm;
      if (x + reach < 0 || x - reach > eye.width) return;
      stallMark(shot, row.centres[i] - pos, look, i);
      parked(shot, x, floor, look);
      // Ab und zu steht jemand dabei, an dem man die Größe abschätzen kann.
      if (i % 2 === 0) drawPerson(s, row.centres[i] - pos + 2.9, PLANE_Z - 2.2, PILOTS[(i / 2) % PILOTS.length], -1, i % 4 === 0 ? { point: true } : {});
    });
  }

  /** Staub im Sonnenlicht und draußen ein Segler, der kurbelt. */
  private alive(ctx: CanvasRenderingContext2D, eye: Eye, view: HallView, ppm: number, clock: number): void {
    if (!clock) return;
    const day = airOver(view.region, paletteAt(view.hour));
    ctx.save();
    if (this.doors.length) {
      ctx.beginPath();
      for (const d of this.doors) ctx.rect(d.left, d.top, d.width, Math.max(0, eye.horizon - d.top));
      ctx.clip();
      const angle = clock * 0.33;
      const door = this.doors.reduce((a, b) => (Math.abs(a.left + a.width / 2 - eye.centre) < Math.abs(b.left + b.width / 2 - eye.centre) ? a : b));
      const high = eye.horizon - door.top;
      const x = door.left + door.width * 0.68 + Math.cos(angle) * ppm * 0.9;
      const y = door.top + high * 0.42 - Math.sin(angle) * ppm * 0.25;
      drawGlider(ctx, x, y, ppm * 0.07, { heading: angle + Math.PI / 2, pitch: 0, bank: -0.5, brakes: 0, flex: 0.5 }, day);
    }
    ctx.restore();
    ctx.fillStyle = '#fff4d0';
    for (const [n, door] of this.doors.entries()) {
      for (let i = 0; i < 24; i++) {
        const k = n * 100 + i;
        const t = (rnd(k, 200) + clock * (0.006 + 0.008 * rnd(k, 201))) % 1;
        const x = door.left + door.width * (rnd(k, 202) * 1.1 - 0.15) - t * ppm * 1.5 + Math.sin(clock * 0.5 + i) * ppm * 0.15;
        const y = door.top + door.height * 0.15 + t * door.height * 1.5;
        ctx.globalAlpha = 0.55 * Math.sin(t * Math.PI) * (0.4 + 0.6 * rnd(k, 203));
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.7, ppm * 0.028 * (0.5 + rnd(k, 204))), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

const isDoor = (n: number) => ((n % 2) + 2) % 2 === 0;

/** Holzdach mit durchscheinenden Lichtbändern */
function roof(shot: Shot): void {
  const { s } = shot;
  const { ctx, eye } = s;
  const { wall } = shot.size;
  const wallTop = s.at(0, wall, BACK)[1];
  const g = ctx.createLinearGradient(0, 0, 0, wallTop);
  g.addColorStop(0, s.c('#2c241f'));
  g.addColorStop(1, s.c('#5d4a3b'));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, eye.width, Math.max(0, wallTop + 1));
  // Die Dachschalung läuft auf uns zu und steigt dabei an.
  const span = (eye.width / eye.focal) * BACK + 8;
  const at = (x: number, z: number): V3 => [x - shot.pos, wall + (BACK - z) * 0.12, z];
  for (let n = Math.floor((shot.pos - span) / 1.3); n * 1.3 < shot.pos + span; n++) {
    s.line(s.c(n % 3 ? '#453629' : '#6d5743', 0.8), 0.07, at(n * 1.3, BACK), at(n * 1.3, FRONT));
  }
  // Pfetten liegen quer und halten die Schalung.
  for (const z of [23.5, 19.5, 15.5]) {
    const y = wall - 0.15 + (BACK - z) * 0.12;
    s.line(s.c('#3b2b1e'), 0.26, [-span, y, z], [span, y, z]);
    s.line(s.c('#8a6239', 0.55), 0.06, [-span, y - 0.13, z], [span, y - 0.13, z]);
  }
  for (let n = Math.floor((shot.pos - span) / BAY); n * BAY < shot.pos + span; n++) {
    const x = n * BAY + BAY / 2;
    const light = [at(x - 1.3, BACK - 1), at(x + 1.3, BACK - 1), at(x + 1.3, 15), at(x - 1.3, 15)];
    s.fill(s.shade(at(x, BACK), at(x, 15), 'rgba(255,240,205,0.6)', 'rgba(255,240,205,0.25)'), ...light);
    for (const k of [-0.43, 0.43]) s.line(s.c('#5d4a3b'), 0.08, at(x + k, BACK - 1), at(x + k, 15));
  }
}

/** Rückwand: unten gestrichener Beton, oben Trapezblech, ganz oben ein Fensterband */
function backWall(shot: Shot, bays: readonly number[]): void {
  const { s, pos } = shot;
  const { wall: WALL } = shot.size;
  for (const n of bays) {
    const [x0, x1] = [n * BAY - BAY / 2 - pos, n * BAY + BAY / 2 - pos];
    s.wall(s.shade([x0, WALL, BACK], [x0, 0, BACK], s.c('#8f9a9a'), s.c('#d8d6c6')), x0, x1 + 0.05, 0, WALL, BACK);
    for (let x = x0; x < x1; x += 0.42) {
      s.line(s.c('#6d7b80', 0.3), 0.07, [x, 1.3, BACK], [x, WALL, BACK]);
      s.line(s.c('#ffffff', 0.18), 0.05, [x + 0.09, 1.3, BACK], [x + 0.09, WALL, BACK]);
    }
    s.wall(s.shade([x0, 1.3, BACK], [x0, 0, BACK], s.c('#6f8f9f'), s.c('#4f6c7c')), x0, x1 + 0.05, 0, 1.3, BACK);
    s.line(s.c('#e2b23f'), 0.1, [x0, 1.34, BACK], [x1, 1.34, BACK]);
    // Fensterband
    s.wall(s.c('#4d3c2e'), x0, x1 + 0.05, WALL - 1.45, WALL - 0.35, BACK);
    for (let x = x0 + 0.2; x < x1 - 1; x += 1.6) {
      s.wall(s.shade([x, WALL - 0.45, BACK], [x + 0.6, WALL - 1.35, BACK], '#f7fbf2', s.c('#a9cfe4')), x, x + 1.42, WALL - 1.33, WALL - 0.47, BACK);
      s.fill('rgba(255,255,255,0.55)', [x + 0.15, WALL - 1.33, BACK], [x + 0.45, WALL - 1.33, BACK], [x + 0.95, WALL - 0.47, BACK], [x + 0.65, WALL - 0.47, BACK]);
    }
  }
}

/** Wiese vor den Toren mit Rollweg, Bäumen, Windsack und Anhänger */
function meadow(s: Stage, region: RegionId): void {
  const { ctx, eye } = s;
  const g = ctx.createLinearGradient(0, eye.horizon, 0, eye.horizon + (eye.level * eye.focal) / BACK);
  g.addColorStop(0, s.c('#a9c987'));
  g.addColorStop(0.25, s.c('#8fbb63'));
  g.addColorStop(1, s.c('#5f9440'));
  ctx.fillStyle = g;
  ctx.fillRect(0, eye.horizon, eye.width, eye.height - eye.horizon);
  s.fill(s.c('#c9e39a', 0.55), [-200, 0, 80], [200, 0, 80], [200, 0, 52], [-200, 0, 52]);
  const reach = (z: number) => (eye.width / eye.focal) * z;
  for (let z = 150, k = 0; k < 2; k++, z -= 40) {
    for (let x = -reach(z), i = 0; x < reach(z); x += 9 + 9 * rnd(i, 210 + k), i++) drawTree(s, region, x, z, 4 + 4 * rnd(i, 212 + k), 300 + i + k * 100);
  }
  // Je Tor ein kleiner Blickfang
  for (let n = -4; n <= 4; n++) {
    const x = n * 26;
    if (n % 2) drawTrailer(s, x - 8, 56);
    else drawWindsock(s, x - 4, 48, 0.7, 1.3);
  }
}

/** Offenes Tor: Rahmen, zur Seite geschobene Flügel und Licht an den Kanten */
function doorFrame(shot: Shot, n: number): void {
  const { s, pos } = shot;
  const { door: high } = shot.size;
  const x = n * BAY - pos;
  const z = BACK - 0.15;
  for (const k of [-1, 1]) {
    const [a, b] = [x + k * DOOR_HALF, x + k * (DOOR_HALF + 1.05)].sort((p, q) => p - q);
    s.wall(s.shade([a, 0, z], [b, 0, z], s.c(k < 0 ? '#3f7096' : '#6d9dbd'), s.c(k < 0 ? '#6d9dbd' : '#3f7096')), a, b, 0, high + 0.1, z);
    for (let y = 1.3; y < high; y += 1.6) s.line(s.c('#2c5675'), 0.09, [a, y, z], [b, y, z]);
    s.line(s.c('#2c5675'), 0.09, [a, 1.3, z], [b, 2.9, z]);
    s.line(s.c('#2c5675'), 0.09, [a, 2.9, z], [b, 4.5, z]);
    s.line('rgba(255,248,220,0.9)', 0.09, [x + k * DOOR_HALF, 0, z], [x + k * DOOR_HALF, high, z]);
  }
  s.wall(s.c('#46555f'), x - DOOR_HALF - 1.3, x + DOOR_HALF + 1.3, high, high + 0.34, z);
  s.line(s.c('#aebbc2'), 0.06, [x - DOOR_HALF - 1.3, high + 0.34, z], [x + DOOR_HALF + 1.3, high + 0.34, z]);
}

/** Wand mit Werkbank, Leiter oder Regal */
function workshop(shot: Shot, n: number): void {
  const { s, pos } = shot;
  const x = n * BAY - pos;
  const kind = (((n - 1) / 2) % 3 + 3) % 3;
  extinguisher(s, x - 5.2);
  if (kind === 0) bench(s, x + 0.4);
  else if (kind === 1) ladder(s, x + 0.6);
  else shelf(s, x + 0.3);
}

const Z = BACK - 0.2;

function disc(s: Stage, color: string, x: number, y: number, r: number, z = Z): void {
  const [px, py] = s.at(x, y, z);
  s.ctx.fillStyle = color;
  s.ctx.beginPath();
  s.ctx.arc(px, py, r * s.scale(z), 0, Math.PI * 2);
  s.ctx.fill();
}

function extinguisher(s: Stage, x: number): void {
  s.wall(s.c('#f4f1e6'), x - 0.3, x + 0.3, 1.95, 2.55, Z);
  s.wall(s.c('#d9402c'), x - 0.23, x + 0.23, 2.02, 2.48, Z);
  s.line(s.c('#ffffff'), 0.07, [x, 2.1, Z], [x, 2.4, Z]);
  s.wall(s.shade([x - 0.2, 0, Z], [x + 0.2, 0, Z], s.c('#a92b20'), s.c('#ef5a42')), x - 0.2, x + 0.2, 0.55, 1.5, Z);
  disc(s, s.c('#d9402c'), x, 1.5, 0.2);
  s.line(s.c('#20262b'), 0.11, [x, 1.6, Z], [x, 1.78, Z]);
  s.line(s.c('#20262b'), 0.07, [x, 1.75, Z], [x + 0.28, 1.68, Z], [x + 0.3, 0.9, Z]);
}

/** Uhr an der Wand, sie zeigt kurz vor zwölf. */
function clockFace(s: Stage, x: number, y: number): void {
  disc(s, s.c('#2c3a44'), x, y, 0.62);
  disc(s, s.c('#fdfbf0'), x, y, 0.52);
  s.line(s.c('#20262b'), 0.08, [x, y, Z], [x - 0.12, y + 0.28, Z]);
  s.line(s.c('#20262b'), 0.05, [x, y, Z], [x + 0.36, y + 0.2, Z]);
}

function bench(s: Stage, x: number): void {
  // Werkzeugbrett
  s.wall(s.c('#7d5633'), x - 2.7, x + 1.7, 1.85, 3.95, Z);
  s.wall(s.c('#c99a62'), x - 2.6, x + 1.6, 1.95, 3.85, Z);
  const tool = s.c('#2f3b44');
  for (let i = 0; i < 6; i++) {
    const at = x - 2.25 + i * 0.42;
    const long = 0.95 - i * 0.08;
    s.line(tool, 0.09, [at, 3.55, Z], [at, 3.55 - long, Z]);
    disc(s, tool, at, 3.6, 0.12);
    disc(s, s.c('#c99a62'), at, 3.67, 0.05);
  }
  // Säge und Hammer
  s.fill(s.c('#aab6bd'), [x + 0.35, 3.55, Z], [x + 1.4, 3.3, Z], [x + 1.4, 3.05, Z], [x + 0.35, 3.05, Z]);
  s.wall(s.c('#d9502c'), x + 0.15, x + 0.42, 3, 3.6, Z);
  s.line(s.c('#8f6238'), 0.1, [x + 0.7, 2.75, Z], [x + 0.7, 2.1, Z]);
  s.line(tool, 0.18, [x + 0.5, 2.75, Z], [x + 0.95, 2.75, Z]);
  disc(s, tool, x + 1.3, 2.4, 0.27);
  disc(s, s.c('#c99a62'), x + 1.3, 2.4, 0.17);
  // Bank mit Schraubstock und rotem Kasten
  s.contact(x - 0.5, Z - 0.3, 3, 0.5, 0.35);
  for (const at of [x - 2.6, x - 0.6, x + 1.5]) s.line(s.c('#4a5861'), 0.16, [at, 0, Z - 0.5], [at, 1.05, Z - 0.5]);
  s.wall(s.c('#59676f'), x - 2.6, x + 1.5, 0.35, 0.5, Z - 0.5);
  s.wall(s.shade([x, 1.3, Z], [x, 1, Z], s.c('#c28f57'), s.c('#8f6238')), x - 2.85, x + 1.75, 1.04, 1.25, Z - 0.55);
  s.wall(s.c('#d9402c'), x - 2.3, x - 1.25, 1.25, 1.72, Z - 0.55);
  s.line(s.c('#f4a08f'), 0.05, [x - 2.3, 1.55, Z - 0.55], [x - 1.25, 1.55, Z - 0.55]);
  s.line(s.c('#2f3b44'), 0.08, [x - 2, 1.72, Z - 0.55], [x - 2, 1.9, Z - 0.55], [x - 1.55, 1.9, Z - 0.55], [x - 1.55, 1.72, Z - 0.55]);
  s.wall(s.c('#40515c'), x + 0.9, x + 1.4, 1.25, 1.6, Z - 0.55);
  s.line(s.c('#aab6bd'), 0.05, [x + 0.75, 1.5, Z - 0.55], [x + 1.55, 1.5, Z - 0.55]);
  drawPerson(s, x - 0.2, Z - 1, MECHANIC, 1, { point: true });
  clockFace(s, x + 3.3, 4.3);
  map(s, x + 3.3, 2.6);
}

/** Karte von Deutschland mit Fähnchen */
function map(s: Stage, x: number, y: number): void {
  const { ctx } = s;
  s.wall(s.c('#7d5633'), x - 0.95, x + 0.95, y - 1.05, y + 1.05, Z);
  s.wall(s.c('#dcecd0'), x - 0.85, x + 0.85, y - 0.95, y + 0.95, Z);
  s.path(GERMANY.map(([u, v]) => s.at(x + u * 0.65, y + v * 0.75, Z)));
  ctx.fillStyle = s.c('#fbf6e3');
  ctx.fill();
  ctx.strokeStyle = s.c('#5b7f4e');
  ctx.lineWidth = Math.max(0.8, 0.05 * s.scale(Z));
  ctx.stroke();
  for (const [a, b] of [[-0.2, 0.35], [0.25, -0.1], [-0.05, -0.55]] as const) disc(s, s.c('#d9402c'), x + a, y + b, 0.08);
}

function ladder(s: Stage, x: number): void {
  // Ersatzfläche an Haken
  s.fill(s.c('#eef1f2'), [x - 4.2, 4.75, Z], [x + 2.6, 4.6, Z], [x + 3, 4.35, Z], [x + 2.6, 4.2, Z], [x - 4.2, 3.95, Z]);
  s.wall(s.c('#e2412f'), x - 4.2, x - 3.5, 3.95, 4.74, Z);
  s.line(s.c('#9aa7b0'), 0.05, [x - 4.1, 4.15, Z], [x + 2.7, 4.32, Z]);
  for (const at of [x - 2.8, x + 1.4]) s.line(s.c('#4a5861'), 0.12, [at, 5.2, Z], [at, 3.9, Z], [at + 0.35, 3.9, Z]);
  s.contact(x + 1, Z - 0.6, 1.4, 0.4, 0.35);
  for (const k of [-0.55, 0.55]) s.line(s.c('#b98955'), 0.15, [x + 1 + k, 0, Z - 0.7], [x + 1.7 + k * 0.75, 3.55, Z]);
  for (let i = 1; i < 10; i++) {
    const t = i / 10;
    s.line(s.c('#8f6238'), 0.09, [x + 0.45 + 0.84 * t, 3.55 * t, Z - 0.7 * (1 - t)], [x + 1.55 + 0.57 * t, 3.55 * t, Z - 0.7 * (1 - t)]);
  }
  clockFace(s, x - 3, 2.6);
  // Fässchen und Besen
  s.wall(s.shade([x + 3.2, 0, Z], [x + 4.2, 0, Z], s.c('#2f6fa3'), s.c('#66a6d6')), x + 3.2, x + 4.2, 0, 1.15, Z - 0.3);
  for (const y of [0.3, 0.85]) s.line(s.c('#1d455f'), 0.07, [x + 3.2, y, Z - 0.3], [x + 4.2, y, Z - 0.3]);
  s.line(s.c('#b98955'), 0.08, [x - 1.6, 0.25, Z - 0.3], [x - 1.2, 2.3, Z]);
  s.fill(s.c('#d8b25a'), [x - 1.95, 0, Z - 0.3], [x - 1.3, 0, Z - 0.3], [x - 1.45, 0.4, Z - 0.3], [x - 1.75, 0.4, Z - 0.3]);
}

/** Regal mit Fallschirmen, daneben ein Plakat */
function shelf(s: Stage, x: number): void {
  s.contact(x - 0.6, Z - 0.3, 2.6, 0.4, 0.35);
  for (const at of [x - 2.6, x + 1.4]) s.line(s.c('#4a5861'), 0.13, [at, 0, Z - 0.3], [at, 3.7, Z - 0.3]);
  const colors = ['#e8662d', '#3f7fae', '#5f9450', '#c94a3d', '#e2b23f'];
  [0.45, 1.75, 3.05].forEach((y, level) => {
    s.line(s.c('#8f6238'), 0.14, [x - 2.7, y, Z - 0.35], [x + 1.5, y, Z - 0.35]);
    for (let i = 0; i < 4; i++) {
      const at = x - 2.45 + i * 0.98;
      const k = level * 4 + i;
      const high = 0.6 + 0.3 * rnd(k, 220);
      const [px, py] = s.at(at, y + 0.07 + high, Z - 0.4);
      const m = s.scale(Z - 0.4);
      s.ctx.fillStyle = s.c(colors[(k * 3) % colors.length]);
      s.ctx.beginPath();
      s.ctx.roundRect(px, py, m * 0.8, m * high, m * 0.18);
      s.ctx.fill();
      s.line(s.c('#2f3b44'), 0.05, [at + 0.22, y + 0.07, Z - 0.4], [at + 0.22, y + 0.07 + high, Z - 0.4]);
      s.line('rgba(255,255,255,0.35)', 0.06, [at + 0.12, y + high - 0.04, Z - 0.4], [at + 0.66, y + high - 0.04, Z - 0.4]);
    }
  });
  // Plakat: ein Segler unter der Wolke
  const px = x + 3.3;
  s.wall(s.c('#f4f1e6'), px - 1.1, px + 1.1, 1.8, 4.6, Z);
  s.wall(s.shade([px, 4.5, Z], [px, 1.9, Z], s.c('#3a86cf'), s.c('#bfe0ee')), px - 0.98, px + 0.98, 1.92, 4.48, Z);
  for (const [a, b, r] of [[-0.3, 3.8, 0.28], [0.05, 3.95, 0.4], [0.42, 3.8, 0.26]] as const) disc(s, s.c('#ffffff'), px + a, b, r);
  s.line(s.c('#ffffff'), 0.09, [px - 0.8, 2.75, Z], [px, 2.9, Z], [px + 0.8, 3.05, Z]);
  s.line(s.c('#ffffff'), 0.13, [px - 0.15, 2.75, Z], [px + 0.3, 2.98, Z]);
  s.line(s.c('#e2412f'), 0.08, [px - 0.2, 2.72, Z], [px - 0.22, 3.03, Z]);
  s.wall(s.c('#6f9a55'), px - 0.98, px + 0.98, 1.92, 2.25, Z);
}

/** Betonboden: Platten, Linien und das Licht, das durch die Tore fällt */
function floorSlab(shot: Shot, bays: readonly number[]): void {
  const { s, pos } = shot;
  const { ctx, eye } = s;
  const back = s.at(0, 0, BACK)[1];
  const g = ctx.createLinearGradient(0, back, 0, eye.height);
  g.addColorStop(0, s.c('#a8a498'));
  g.addColorStop(0.3, s.c('#8f8d85'));
  g.addColorStop(1, s.c('#5a5c5c'));
  ctx.fillStyle = g;
  ctx.fillRect(0, back, eye.width, eye.height - back);
  // Nahe Kante so wählen, dass der Boden bis unten reicht.
  const near = Math.max(3, (eye.level * eye.focal) / Math.max(1, eye.height - eye.horizon));
  // Betonplatten, jede etwas anders
  const span = (eye.width / eye.focal) * BACK + 8;
  const rows = [BACK, 23, 19, 15.5, 12.5, 10, 8, 6, 4.5, near].filter((z, i, all) => z >= near && (i === 0 || z < all[i - 1]));
  for (let n = Math.floor((pos - span) / 5); n * 5 < pos + span; n++) {
    rows.slice(1).forEach((z, i) => {
      const tone = rnd(n * 31 + i, 230);
      s.fill(s.c(tone > 0.5 ? '#ffffff' : '#20262b', Math.abs(tone - 0.5) * 0.12), [n * 5 - pos, 0, rows[i]], [n * 5 + 5 - pos, 0, rows[i]], [n * 5 + 5 - pos, 0, z], [n * 5 - pos, 0, z]);
    });
    s.line(s.c('#3f4446', 0.55), 0.035, [n * 5 - pos, 0, BACK], [n * 5 - pos, 0, near]);
  }
  for (const z of rows) s.line(s.c('#3f4446', 0.45), 0.025, [-span, 0, z], [span, 0, z]);
  // Flecken und Reifenspuren
  for (let n = Math.floor((pos - span) / 3.1); n * 3.1 < pos + span; n++) {
    const z = 12 + 13 * rnd(n, 231);
    s.contact(n * 3.1 + 3 * rnd(n, 232) - pos, z, 0.25 + 0.8 * rnd(n, 233) ** 3, 0.2, 0.22);
  }
  // Licht durch die Tore: ein heller Fleck, der nach vorn links ausläuft
  for (const n of bays.filter(isDoor)) {
    const x = n * BAY - pos;
    for (const [grow, alpha] of [[0.5, 0.12], [0, 0.16], [-0.55, 0.14]] as const) {
      const h = DOOR_HALF + grow;
      s.fill(s.shade([x, 0, BACK], [x - 4, 0, 14], `rgba(255,238,190,${alpha * 1.7 * s.sun})`, 'rgba(255,238,190,0)'),
        [x - h, 0, BACK], [x + h, 0, BACK], [x + h - 4.6, 0, 12], [x - h - 4.6, 0, 12]);
    }
    // Spiegelung der hellen Öffnung im glatten Boden
    for (let i = 0; i < 5; i++) {
      const a = x - DOOR_HALF + 1 + i * 2.2;
      s.fill(s.shade([a, 0, BACK], [a, 0, 19], 'rgba(220,240,250,0.2)', 'rgba(220,240,250,0)'), [a, 0, BACK], [a + 1, 0, BACK], [a + 0.9, 0, 19], [a + 0.1, 0, 19]);
    }
  }
  // Streifen aus Sonnenlicht von den Lichtbändern im Dach
  for (let n = Math.floor((pos - span) / BAY); n * BAY < pos + span; n++) {
    const x = n * BAY + BAY / 2 - pos - 1.5;
    for (const [from, wide, alpha] of [[0, 1.1, 0.2], [1.7, 0.4, 0.14]] as const) {
      s.fill(`rgba(255,240,200,${alpha * s.sun})`, [x + from, 0, 24], [x + from + wide, 0, 24], [x + from + wide - 7, 0, near], [x + from - 7, 0, near]);
    }
  }
  // Gelbe Rolllinie vor den Toren
  s.fill(s.c('#e2b23f', 0.85), [-span, 0, 24.7], [span, 0, 24.7], [span, 0, 24.35], [-span, 0, 24.35]);
  // Weicher Schatten am Fuß der Wand
  const foot = ctx.createLinearGradient(0, back, 0, back + s.scale(BACK) * 0.9);
  foot.addColorStop(0, 'rgba(20,28,34,0.35)');
  foot.addColorStop(1, 'rgba(20,28,34,0)');
  for (const n of bays.filter((b) => !isDoor(b))) {
    const [x0] = s.at(n * BAY - BAY / 2 - pos, 0, BACK);
    ctx.fillStyle = foot;
    ctx.fillRect(x0, back, BAY * s.scale(BACK), s.scale(BACK) * 0.9);
  }
}

/** Holzstützen zwischen den Feldern */
function columns(shot: Shot, bays: readonly number[]): void {
  const { s, pos } = shot;
  const { wall: WALL } = shot.size;
  const z = BACK - 0.8;
  for (const n of bays) {
    const x = n * BAY + BAY / 2 - pos;
    s.contact(x, z, 0.9, 0.35, 0.45);
    s.wall(s.shade([x - 0.28, 0, z], [x + 0.28, 0, z], s.c('#6d4a2b'), s.c('#b98955')), x - 0.28, x + 0.28, 0, WALL, z);
    s.wall(s.c('#4a5861'), x - 0.4, x + 0.4, 0, 0.5, z);
    for (let y = 0.5; y < 1.5; y += 0.34) s.fill(s.c('#2f3b44'), [x - 0.28, y, z], [x + 0.28, y + 0.17, z], [x + 0.28, y + 0.34, z], [x - 0.28, y + 0.17, z]);
    s.line(s.rim(0.35), 0.06, [x + 0.24, 1.6, z], [x + 0.24, WALL, z]);
  }
}

/** Holzbinder, die von den Stützen über unsere Köpfe laufen */
function trusses(shot: Shot, bays: readonly number[]): void {
  const { s, pos } = shot;
  const { wall: WALL } = shot.size;
  for (const n of bays) {
    const x = n * BAY + BAY / 2 - pos;
    const up = (z: number): number => WALL + (BACK - z) * 0.12;
    const zs = [BACK - 0.8, 23, 19.5, 16.5, 13.5, 11, FRONT];
    const low = (z: number): V3 => [x, WALL - 1.5 + (BACK - z) * 0.02, z];
    const top = (z: number): V3 => [x, up(z), z];
    for (let i = 0; i < zs.length - 1; i++) {
      s.line(s.c('#5a3d25'), 0.16, low(zs[i]), top(zs[i + 1]));
      s.line(s.c('#5a3d25'), 0.13, low(zs[i]), top(zs[i]));
    }
    for (const chord of [low, top]) {
      for (let i = 0; i < zs.length - 1; i++) {
        s.line(s.c('#8a6239'), 0.34, chord(zs[i]), chord(zs[i + 1]));
        s.line(s.c('#c99a62', 0.65), 0.07, chord(zs[i]), chord(zs[i + 1]));
      }
    }
    // Kopfstreben
    for (const k of [-1, 1]) s.line(s.c('#7a5231'), 0.22, [x, WALL - 2.7, BACK - 0.8], [x + k * 1.7, WALL - 1.45, BACK - 0.8]);
  }
  // Pfette quer über der Rückwand
  const span = (s.eye.width / s.eye.focal) * BACK + 8;
  s.line(s.c('#6d4a2b'), 0.34, [-span, WALL + 0.05, BACK - 0.5], [span, WALL + 0.05, BACK - 0.5]);
  s.line(s.c('#b98955', 0.7), 0.07, [-span, WALL + 0.2, BACK - 0.5], [span, WALL + 0.2, BACK - 0.5]);
}

/** Hängelampen mit warmem Schein */
function lamps(shot: Shot): void {
  const { s, pos } = shot;
  const { ctx, eye } = s;
  const z = 22;
  const span = (eye.width / eye.focal) * z;
  for (let n = Math.floor((pos - span) / (BAY / 2)); n * (BAY / 2) < pos + span; n++) {
    if (!(n % 2)) continue;
    const x = n * (BAY / 2) - pos + 1.2;
    const y = shot.size.wall - 1.8;
    s.line(s.c('#20262b'), 0.03, [x, 11, z], [x, y + 0.3, z]);
    s.glow(s.at(x, y - 0.3, z), s.scale(z) * 3.2, '255,212,140', 0.22 + 0.35 * s.dusk);
    s.fill(s.shade([x - 0.6, y, z], [x + 0.6, y, z], s.c('#2f5c4a'), s.c('#4f8a70')), [x - 0.6, y - 0.1, z], [x + 0.6, y - 0.1, z], [x + 0.2, y + 0.38, z], [x - 0.2, y + 0.38, z]);
    const [px, py] = s.at(x, y - 0.12, z);
    ctx.fillStyle = '#fff2c4';
    ctx.beginPath();
    ctx.ellipse(px, py, s.scale(z) * 0.45, s.scale(z) * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Gelbe Markierung mit Stellplatznummer */
function stallMark(shot: Shot, x: number, look: Look, i: number): void {
  const { s } = shot;
  const { ctx } = s;
  const half = look.half * seenSpan(shot.narrow);
  const z = 16.4;
  for (const k of [-1, 1]) {
    s.line(s.c('#f0c552', 0.9), 0.09, [x + k * half, 0, z + 1], [x + k * half, 0, z], [x + k * (half - 1), 0, z]);
  }
  const [px, py] = s.at(x, 0, z - 0.3);
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(1, 0.62);
  ctx.fillStyle = s.c('#f0c552', 0.85);
  ctx.font = `800 ${s.scale(z) * 1.05}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(i + 1), 0, 0);
  ctx.restore();
}

/** Ein abgestelltes Flugzeug mit Schatten, Rad, Heckkuller und Flächenbock */
function parked(shot: Shot, x: number, floor: number, look: Look): void {
  const { s, ppm, narrow } = shot;
  const { ctx } = s;
  const pose: GliderPose = { heading: AZIMUTH - Math.PI / 2 - turn(narrow), pitch: 0, bank: 0, brakes: 0, flex: -0.45 };
  const high = 0.95;
  const y = floor - high * 0.94 * ppm;
  // Dieselbe Sicht wie drawGlider: vorn, links, oben in Metern
  const [ch, sh, ca, sa] = [Math.cos(pose.heading), Math.sin(pose.heading), Math.cos(AZIMUTH), Math.sin(AZIMUTH)];
  const at = (a: number, b: number, c: number): V2 => {
    const [wx, wz] = [ch * a - sh * b, sh * a + ch * b];
    return [x + (wx * ca + wz * sa) * ppm, y - (c * Math.sqrt(1 - ELEVATION_SIN ** 2) + (-wx * sa + wz * ca) * ELEVATION_SIN) * ppm];
  };
  const trace = (points: readonly V2[]) => {
    s.path(points);
    ctx.fill();
  };
  const { half, ribs, stretch, forward } = look;
  // Schatten in der Form des Flugzeugs, weich durch zwei Lagen
  for (const [grow, alpha] of [[1.5, 0.13], [1, 0.2]] as const) {
    ctx.fillStyle = `rgba(12,24,30,${alpha})`;
    for (const side of [-1, 1]) {
      trace([
        ...ribs.map((r) => at(r[1] * grow + forward * r[0], side * r[0] * half, -high)),
        ...[...ribs].reverse().map((r) => at(r[2] * grow + forward * r[0], side * r[0] * half, -high)),
      ]);
    }
    trace([at(3.1 * stretch, 0, -high), at(1.2, 0.5 * grow, -high), at(-3.9 * stretch, 0.15 * grow, -high), at(-3.9 * stretch, -0.15 * grow, -high), at(1.2, -0.5 * grow, -high)]);
    trace([at(-3.5 * stretch, 1.4, -high), at(-3.5 * stretch, -1.4, -high), at(-4.1 * stretch, -1.4, -high), at(-4.1 * stretch, 1.4, -high)]);
  }
  const stroke = (color: string, wide: number, ...points: V2[]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.8, wide * ppm);
    ctx.lineCap = 'round';
    s.path(points, false);
    ctx.stroke();
  };
  const wheel = ([px, py]: V2, r: number) => {
    for (const [color, part] of [[s.c('#20262b'), 1], [s.c('#c5ced3'), 0.55], [s.c('#6d7b84'), 0.2]] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, r * part * ppm, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  // Bock unter der Fläche, die uns zugewandt ist
  const tip = 0.86 * half;
  const wing = 0.28 + 0.86 ** 2 * 0.1 * (half / 9);
  const [bx, by] = at(forward * 0.86, tip, wing - 0.1);
  const [gx, gy] = at(forward * 0.86, tip, -high);
  stroke(s.c('#8f6238'), 0.09, [gx - 0.45 * ppm, gy], [bx, by], [gx + 0.45 * ppm, gy]);
  stroke(s.c('#8f6238'), 0.08, [(gx - 0.45 * ppm + bx) / 2, (gy + by) / 2], [(gx + 0.45 * ppm + bx) / 2, (gy + by) / 2]);
  stroke(s.c('#d9402c'), 0.16, [bx - 0.28 * ppm, by], [bx + 0.28 * ppm, by]);
  // Heckkuller
  stroke(s.c('#4a5861'), 0.1, at(-3.6 * stretch, 0, 0.05), at(-3.6 * stretch, 0, -high + 0.2));
  const [tx, ty] = at(-3.6 * stretch, 0, -high + 0.17);
  stroke(s.c('#d9402c'), 0.11, [tx - 0.42 * ppm, ty], [tx + 0.42 * ppm, ty]);
  wheel([tx - 0.42 * ppm, ty + 0.03 * ppm], 0.15);
  wheel([tx + 0.42 * ppm, ty + 0.03 * ppm], 0.15);
  stroke(s.c('#4a5861'), 0.07, [tx + 0.42 * ppm, ty], [tx + 1.15 * ppm, ty - 0.2 * ppm]);
  // Hauptrad
  wheel(at(0.35, 0, -high + 0.34), 0.34);
  drawGlider(ctx, x, y, ppm, pose, s.p, look);
}

/** Oben und an den Seiten wird es dunkler, das lenkt den Blick zur Mitte. */
function vignette(shot: Shot): void {
  const { ctx, eye } = shot.s;
  const { width: w, height: h } = eye;
  const top = ctx.createLinearGradient(0, 0, 0, Math.max(1, eye.horizon * 0.7));
  top.addColorStop(0, 'rgba(14,18,24,0.55)');
  top.addColorStop(1, 'rgba(14,18,24,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, w, h);
  const side = ctx.createLinearGradient(0, 0, w, 0);
  side.addColorStop(0, 'rgba(14,18,24,0.42)');
  side.addColorStop(0.2, 'rgba(14,18,24,0)');
  side.addColorStop(0.8, 'rgba(14,18,24,0)');
  side.addColorStop(1, 'rgba(14,18,24,0.42)');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, w, h);
}
