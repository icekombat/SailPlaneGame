import type { RegionId } from '../config/regions';
import { drawClubhouse, drawHangar } from './base/buildings';
import { drawTree } from './base/ground';
import { drawTrailer } from './base/props';
import { box, rnd, Stage, type V2, type V3 } from './base/stage';
import type { AirfieldLook, Variant } from './airfield-looks';
import { drawGlider } from './glider';
import type { Palette } from './palette';
import { CLUB_LOOK, lookOf } from './shape';
import { PLANES } from '../config/planes';

/*
 * Malt die Gebäude eines Platzes einmal auf eine Leinwand, in Metern wie beim Startbildschirm.
 * Das Auge steht weit weg, dadurch bleibt es fast eine Seitenansicht wie das Gelände.
 */

/** Ausschnitt in Metern: links und rechts der Mitte, über und unter dem Boden */
export const PLOT = { half: 56, up: 17, down: 3 };
/** Abstand des Auges und Höhe, aus der es schaut */
const FAR = 200;
const LEVEL = 9;
/** So weit hinten stehen die Häuser */
const BACK = 3;

export interface Painted {
  /** Warme Fenster und Lampen, in Metern von der Mitte aus, nach oben */
  lamps: V2[];
  /** Hier stehen Menschen, in Metern von der Mitte aus */
  people: number[];
  /** Mast mit Fahne, in Metern von der Mitte aus */
  mast: number;
  /** Namensschild an der Halle: Mitte und Höhe in Metern */
  sign: number;
}

const SILVER = [CLUB_LOOK, lookOf(PLANES.grunau), CLUB_LOOK] as const;

/** Wo was steht. Rein gerechnet, damit es auch ohne Leinwand prüfbar ist. */
export function planOf(v: Variant): { house: number; hangar: number; gliders: number[]; cars: number; tower: number | null } & Pick<Painted, 'people' | 'mast' | 'sign'> {
  const k = v.mirrored ? -1 : 1;
  const at = (x: number) => x * k;
  return {
    // Die Häuser werden von links gemessen, gespiegelt also von ihrer anderen Seite.
    house: v.mirrored ? 25 : -36,
    hangar: at(-7),
    gliders: Array.from({ length: v.gliders }, (_, i) => at(14 + i * 13)),
    cars: at(v.gliders > 1 ? 45 : 31),
    tower: v.tower ? at(-44) : null,
    people: [at(-23), at(-20.5), at(8), at(24)],
    mast: at(-47),
    sign: at(-7),
  };
}

export function paintField(ctx: CanvasRenderingContext2D, px: number, p: Palette, look: AirfieldLook, v: Variant, region: RegionId, home: boolean): Painted {
  const focal = px * FAR;
  const s = new Stage(ctx, { width: PLOT.half * 2 * px, height: (PLOT.up + PLOT.down) * px, horizon: (PLOT.up - LEVEL) * px, centre: PLOT.half * px, focal, level: LEVEL }, p);
  // Die Ebene z = FAR liegt maßstäblich, alles dahinter rückt etwas höher.
  const z = FAR + BACK;
  const plan = planOf(v);
  const lamps: V2[] = [];
  const metres = ([x, y]: V2): V2 => [(x - PLOT.half * px) / px, (PLOT.up * px - y) / px];

  // Bäume hinter den Häusern geben ihnen Halt.
  [-49, -40, -22, 11, 23, 39, 51].forEach((spot, i) => {
    if (rnd(v.seed + i, 2) < 0.25) return;
    const x = (spot + (rnd(v.seed + i, 1) - 0.5) * 5) * (v.mirrored ? -1 : 1);
    drawTree(s, region, x, FAR + 24, 7.5 + 4 * rnd(v.seed + i, 3), v.seed + i);
  });

  if (plan.tower !== null) tower(s, plan.tower, z + 4, look, lamps, metres);

  const looks = SILVER;
  // Der Startplatz sieht so aus wie auf dem gemalten Bild.
  if (home) drawHangar(s, plan.hangar, z + 2, looks);
  else hangar(s, plan.hangar, z + 2, look, v, lamps, metres);

  if (home) lamps.push(...drawClubhouse(s, plan.house, z).lamps.map(metres));
  else house(s, plan.house, z, look, v, lamps, metres);

  if (v.trailer) drawTrailer(s, plan.cars - (v.mirrored ? 7 : 6), FAR + 1);
  else {
    car(s, plan.cars - 3.5, FAR + 1, ['#b23a2c', '#e8e4da', '#3f7fae'][v.seed % 3]);
    car(s, plan.cars + 2.5, FAR + 1.4, ['#56616b', '#d9a02f', '#5f8a57'][v.seed % 3]);
  }

  // Abgestellte Segler, eine Fläche liegt im Gras.
  plan.gliders.forEach((x, i) => {
    const gz = FAR - 0.5 + i;
    s.contact(x, gz, 3.6, 0.6, 0.24);
    const [gx, gy] = s.at(x, 0.75, gz);
    const which = (v.seed + i) % 3 === 0 ? lookOf(PLANES.grunau) : CLUB_LOOK;
    drawGlider(ctx, gx, gy, s.scale(gz) * 0.8, { heading: (i % 2 ? -0.35 : 0.3) * (v.mirrored ? -1 : 1), pitch: 0, bank: i % 2 ? -0.16 : 0.16, brakes: 0, flex: -0.35 }, p, which);
  });

  return { lamps, people: plan.people, mast: plan.mast, sign: plan.sign };
}

/** Halle mit offenem Tor, darin ein Flugzeug */
function hangar(s: Stage, x: number, z: number, look: AirfieldLook, v: Variant, lamps: V2[], metres: (at: V2) => V2): void {
  const [half, wall, top, deep] = [11.5, look.barn ? 4.6 : 4.3, 8.4, 14];
  const [x0, x1] = [x - half, x + half];
  const outline: V3[] = look.barn
    ? [[x0 - 0.5, wall - 0.1, z], [x - 3, top - 0.6, z], [x, top, z], [x + 3, top - 0.6, z], [x1 + 0.5, wall - 0.1, z]]
    : Array.from({ length: 19 }, (_, i) => {
      const a = Math.PI * (1 - i / 18);
      return [x + Math.cos(a) * half, wall + Math.sin(a) * (top - wall), z] as V3;
    });
  s.cast([...box(x0, x1, wall, z, z + deep), [x, top, z], [x, top, z + deep]], 0.3);
  const back = outline.map(([a, b]): V3 => [a, b, z + deep]);
  for (let i = 0; i < outline.length - 1; i++) {
    s.fill(s.c(look.hangarRoof), outline[i], outline[i + 1], back[i + 1], back[i]);
    // Die Seite zur Sonne ist heller.
    if (i >= outline.length / 2 - 1) s.fill('rgba(255,255,255,0.18)', outline[i], outline[i + 1], back[i + 1], back[i]);
  }
  s.fill(s.c(look.hangarWall), [x0, 0, z], ...outline, [x1, 0, z]);
  const step = look.barn ? 1.15 : 0.8;
  for (let a = x0 + step; a < x1; a += step) s.line(s.c('#3a3028', 0.16), 0.1, [a, 0, z], [a, wall, z]);

  // Innenraum mit Licht und Flugzeug
  const [open, high] = [8.2, 4.2];
  s.wall(s.shade([x, high, z], [x, 0, z], s.c('#1c2a35'), s.c('#3d4a52')), x - open, x + open, 0, high, z);
  s.wall(s.c('#8d8670'), x - open, x + open, 0, 0.6, z);
  for (const lx of [-4.5, 0, 4.5]) {
    const at = s.at(x + lx, high - 0.6, z);
    s.glow(at, s.scale(z) * 3.2, '255,205,130', 0.5);
    lamps.push(metres(at));
  }
  const [gx, gy] = s.at(x + 0.6, 1.15, z);
  drawGlider(s.ctx, gx, gy, s.scale(z) * 0.82, { heading: 0.3, pitch: 0, bank: 0.04, brakes: 0, flex: -0.4 }, s.p, v.seed % 4 === 1 ? lookOf(PLANES.grunau) : CLUB_LOOK);

  // Aufgeschobene Tore
  const door = look.doors[v.door % look.doors.length];
  for (const [a, b] of [[x0 + 0.2, x - open], [x + open, x1 - 0.2]] as const) {
    s.wall(s.c(door), a, b, 0, high, z - 0.2);
    s.line(s.c('#10202c', 0.4), 0.14, [a, 0, z - 0.2], [b, high, z - 0.2]);
    s.line(s.c('#ffffff', 0.55), 0.14, [a, high, z - 0.2], [b, high, z - 0.2]);
  }
  s.wall(s.c('#46525a'), x0 + 0.2, x1 - 0.2, high, high + 0.35, z - 0.3);
  s.line(s.c('#2d3a44', 0.85), 0.34, ...outline);
  s.line(s.rim(0.75), 0.16, ...outline.slice(Math.floor(outline.length / 2)));
}

/** Fenster mit Rahmen, abends warm erleuchtet */
function pane(s: Stage, a: number, b: number, y0: number, y1: number, z: number, frame: string, lamps: V2[], metres: (at: V2) => V2): void {
  s.wall(s.c(frame), a - 0.22, b + 0.22, y0 - 0.22, y1 + 0.22, z - 0.05);
  s.wall(s.c('#4c7690'), a, b, y0, y1, z - 0.06);
  s.wall(s.c('#a8cfe6'), a, b, (y0 + y1) / 2, y1, z - 0.07);
  if (s.dusk > 0) {
    s.wall(`rgba(255,206,110,${0.95 * s.dusk})`, a, b, y0, y1, z - 0.08);
    lamps.push(metres(s.at((a + b) / 2, (y0 + y1) / 2, z)));
  }
  s.line(s.c(frame), 0.14, [(a + b) / 2, y0, z - 0.09], [(a + b) / 2, y1, z - 0.09]);
}

function flowers(s: Stage, a: number, b: number, y: number, z: number): void {
  s.wall(s.c('#6b4428'), a, b, y - 0.3, y, z - 0.2);
  for (let i = 0; a + i * 0.45 <= b; i++) {
    const [px, py] = s.at(a + i * 0.45, y + 0.1, z - 0.2);
    s.ctx.fillStyle = s.c(['#d8402c', '#ef6a35', '#d8402c', '#4d7a40'][i % 4]);
    s.ctx.beginPath();
    s.ctx.arc(px, py, s.scale(z) * 0.27, 0, Math.PI * 2);
    s.ctx.fill();
  }
}

/** Vereinsheim, 13 m breit, je nach Gegend anders gebaut */
function house(s: Stage, x: number, z: number, look: AirfieldLook, v: Variant, lamps: V2[], metres: (at: V2) => V2): void {
  const { house: kind } = look;
  const tall = kind === 'holz' || kind === 'fachwerk' || kind === 'schiefer';
  const [w, wall, ridge] = [11.5, kind === 'walm' ? 3 : tall ? 5.2 : 3.6, kind === 'walm' ? 9 : tall ? 8.4 : 7.2];
  const [x0, x1] = [x, x + w];
  const zm = z + 4;
  const over = kind === 'walm' ? 1.6 : kind === 'holz' ? 1.5 : 0.7;
  s.cast([...box(x0, x1, wall, z, z + 8), [x0, ridge, zm], [x1, ridge, zm]], 0.3);

  s.wall(s.c(look.wall), x0, x1, 0, wall, z);
  if (kind === 'klinker' || kind === 'stein') {
    // Fugen und einzelne dunklere Steine
    const row = kind === 'klinker' ? 0.42 : 0.62;
    const long = kind === 'klinker' ? 0.9 : 1.4;
    for (let r = 0; r * row < wall; r++) {
      s.line(s.c('#f2e8d8', kind === 'klinker' ? 0.28 : 0.4), 0.06, [x0, r * row, z], [x1, r * row, z]);
      for (let a = x0 + ((r % 2) * long) / 2; a < x1 - long; a += long) {
        if (rnd(v.seed + r * 31 + Math.round(a * 3), 4) < 0.28) s.wall(s.c('#2a1c18', 0.16), a, a + long * 0.9, r * row, Math.min(wall, (r + 1) * row), z);
      }
    }
  }
  if (kind === 'fachwerk') {
    for (const y of [0.35, 2.7, wall - 0.1]) s.line(s.c(look.trim), 0.26, [x0, y, z], [x1, y, z]);
    for (let i = 0; i <= 6; i++) s.line(s.c(look.trim), 0.26, [x0 + (w * i) / 6, 0, z], [x0 + (w * i) / 6, wall, z]);
    for (const [i, up] of [[0, true], [5, false], [2, false], [3, true]] as const) {
      const [a, b] = [x0 + (w * i) / 6, x0 + (w * (i + 1)) / 6];
      s.line(s.c(look.trim), 0.2, [a, up ? 2.7 : wall, z], [b, up ? wall : 2.7, z]);
    }
  }
  if (kind === 'schiefer') {
    s.wall(s.c(look.roof), x0, x1, 2.7, wall, z);
    for (let y = 3; y < wall; y += 0.35) s.line(s.c('#9fb0bd', 0.35), 0.05, [x0, y, z], [x1, y, z]);
  }
  if (kind === 'holz' || kind === 'walm') {
    // Obergeschoss oder ganze Wand aus Brettern
    const from = kind === 'holz' ? 2.6 : 0;
    s.wall(s.c(look.trim === '#f1e3c4' ? look.wall : look.trim), x0, x1, from, wall, z);
    for (let a = x0 + 0.6; a < x1; a += 0.6) s.line(s.c('#2c1c10', 0.22), 0.07, [a, from, z], [a, wall, z]);
  }
  s.wall(s.c('#6e6a62'), x0, x1, 0, 0.3, z - 0.02);

  const frame = kind === 'klinker' || kind === 'holz' || kind === 'walm' || kind === 'schiefer' ? '#fbf6ea' : look.trim;
  for (const a of [x0 + 0.9, x0 + 3.9]) {
    pane(s, a, a + 1.9, 0.9, 2.2, z, frame, lamps, metres);
    if (kind === 'putz' || kind === 'klinker') flowers(s, a - 0.1, a + 2, 0.75, z);
    if (tall) pane(s, a + 0.2, a + 1.6, 3.35, 4.5, z, frame, lamps, metres);
  }
  pane(s, x1 - 1.9, x1 - 0.7, 0.9, 2.2, z, frame, lamps, metres);
  s.wall(s.c(frame), x0 + 6.75, x0 + 8.45, 0, 2.55, z - 0.05);
  s.wall(s.c('#7a3f28'), x0 + 6.95, x0 + 8.25, 0, 2.35, z - 0.06);
  if (tall) pane(s, x0 + 7, x0 + 8.3, 3.35, 4.5, z, frame, lamps, metres);

  if (kind === 'holz') {
    // Balkon mit Geländer und Geranien
    s.wall(s.c('#5a371f'), x0 - 0.4, x1 + 0.4, 2.6, 2.95, z - 0.5);
    for (let a = x0 - 0.2; a <= x1 + 0.2; a += 0.55) s.line(s.c(look.trim), 0.16, [a, 2.9, z - 0.5], [a, 3.8, z - 0.5]);
    s.line(s.c('#5a371f'), 0.22, [x0 - 0.4, 3.85, z - 0.5], [x1 + 0.4, 3.85, z - 0.5]);
    flowers(s, x0, x1, 4.05, z - 0.4);
  }

  // Schornstein hinter der Dachfläche
  s.wall(s.c('#8a5446'), x0 + 2.2, x0 + 3.2, wall + 1.2, ridge + 0.9, zm + 0.5);
  s.wall(s.c('#e8dcc4'), x0 + 2.05, x0 + 3.35, ridge + 0.9, ridge + 1.2, zm + 0.5);

  const hip = kind === 'walm' ? 3 : kind === 'klinker' ? 1.6 : 0;
  const eave = wall - (kind === 'walm' ? 0.5 : 0.2);
  const roof: V3[] = [[x0 - over, eave, z - over], [x1 + over, eave, z - over], [x1 + over - hip, ridge, zm], [x0 - over + hip, ridge, zm]];
  s.fill(s.c(look.roof), ...roof);
  s.fill(s.shade([x0, ridge, zm], [x1, eave, z], 'rgba(0,0,0,0.16)', 'rgba(255,240,210,0.2)'), ...roof);
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    const inset = -over + (over * 2 + hip) * t - over * t;
    s.line(s.c('#1c1210', 0.25), 0.1, [x0 + inset, eave + (ridge - eave) * t, z - over + (4 + over) * t], [x1 - inset, eave + (ridge - eave) * t, z - over + (4 + over) * t]);
  }
  s.line(s.c('#2c201c', 0.8), 0.3, roof[3], roof[2]);
  s.line(s.rim(0.7), 0.14, roof[1], roof[2]);
  // Weiße oder helle Traufe trennt Dach und Wand.
  s.line(s.c(kind === 'holz' || kind === 'walm' ? '#4a2f1d' : '#f5ead0'), 0.32, roof[0], roof[1]);

  // Bank und Sonnenschirm davor
  const k = s.scale(z - 3);
  const [px, py] = s.at(x0 + 2, 0, z - 3);
  s.ctx.fillStyle = s.c('#f0eee4');
  s.ctx.fillRect(px - k * 0.08, py - k * 2.7, k * 0.16, k * 2.7);
  s.ctx.fillStyle = s.c(look.doors[v.door % look.doors.length]);
  s.ctx.beginPath();
  s.ctx.ellipse(px, py - k * 2.6, k * 1.7, k * 0.8, 0, Math.PI, 0);
  s.ctx.fill();
  s.ctx.fillStyle = s.c('#8f6238');
  s.ctx.fillRect(px - k * 1.4, py - k * 0.8, k * 2.8, k * 0.22);
}

/** Kleiner Turm der Flugleitung mit verglaster Kanzel */
function tower(s: Stage, x: number, z: number, look: AirfieldLook, lamps: V2[], metres: (at: V2) => V2): void {
  s.wall(s.c(look.hangarWall), x - 1.6, x + 1.6, 0, 8, z);
  s.wall('rgba(10,24,34,0.18)', x - 1.6, x - 0.4, 0, 8, z);
  s.wall(s.c('#33434d'), x - 2.5, x + 2.5, 8, 10.4, z - 0.5);
  pane(s, x - 2.1, x + 2.1, 8.4, 10, z - 0.6, '#dfe5e6', lamps, metres);
  s.wall(s.c(look.roof), x - 2.9, x + 2.9, 10.4, 11.2, z - 0.7);
  s.line(s.c('#4b5860'), 0.2, [x + 1.4, 11.2, z], [x + 1.4, 14, z]);
}

function car(s: Stage, x: number, z: number, color: string): void {
  const { ctx } = s;
  const k = s.scale(z);
  const [px, py] = s.at(x, 0, z);
  s.contact(x + 2, z, 2.6, 0.5, 0.45);
  const shape = (fill: string, ...points: V2[]) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    points.forEach(([a, b]) => ctx.lineTo(px + a * k, py - b * k));
    ctx.fill();
  };
  shape(s.c(color), [0, 0.4], [0.1, 1.05], [0.8, 1.1], [1.3, 1.7], [2.9, 1.7], [3.6, 1.1], [4.3, 0.95], [4.35, 0.4]);
  shape(s.c('#b9d8ea'), [1.05, 1.15], [1.4, 1.56], [2.1, 1.56], [2.1, 1.15]);
  shape(s.c('#b9d8ea'), [2.3, 1.15], [2.3, 1.56], [2.85, 1.56], [3.3, 1.15]);
  ctx.fillStyle = s.c('#20262b');
  for (const a of [0.9, 3.4]) {
    ctx.beginPath();
    ctx.arc(px + a * k, py - 0.36 * k, 0.4 * k, 0, Math.PI * 2);
    ctx.fill();
  }
}
