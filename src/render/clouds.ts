import type { Air, ThermalStage } from '../air/air';
import { cloudBase, thermalPower } from '../air/day';
import { streetClouds, streetOnLeg } from '../air/streets';
import { TUNING } from '../config/tuning';
import { clamp, lerp, smoothstep } from '../core/math';
import { hash } from '../core/random';
import type { Camera } from './camera';
import { css, mix, type Palette, type RGB } from './palette';
import { sunPosition } from './sky';

type Ctx = CanvasRenderingContext2D;

interface Puff {
  /** -1..1 quer, 0..1 hoch */
  u: number;
  v: number;
  r: number;
}

export interface CloudLook {
  id: number;
  x: number;
  /** Halbe Breite und Höhe in Metern */
  w: number;
  h: number;
  fray: number;
  alpha: number;
}

const shapes = new Map<string, Puff[]>();

/** Zwei bis drei Türme auf einer breiten, flachen Unterseite. */
function shape(seed: number, id: number): Puff[] {
  const name = `${seed}:${id}`;
  let puffs = shapes.get(name);
  if (!puffs) {
    if (shapes.size > 200) shapes.clear();
    puffs = [];
    const r = (i: number, c: number) => hash(seed, id * 64 + i, 400 + c);
    const main = (r(0, 5) - 0.5) * 0.5;
    const towers = [
      { u: main, w: 0.62, h: 1 },
      { u: main + (r(1, 5) < 0.5 ? -1 : 1) * (0.42 + 0.2 * r(2, 5)), w: 0.46, h: 0.45 + 0.35 * r(3, 5) },
      { u: (r(4, 5) - 0.5) * 1.3, w: 0.4, h: 0.3 + 0.3 * r(5, 5) },
    ];
    const dome = (u: number) => Math.max(0.05 * (1 - u * u), ...towers.map((t) => t.h * Math.max(0, 1 - ((u - t.u) / t.w) ** 2) * (1 - Math.abs(u) ** 3)));
    for (let i = 0; i < 24; i++) {
      const u = (((i * 7) % 24) / 23) * 1.8 - 0.9 + (r(i, 0) - 0.5) * 0.1;
      const top = dome(u);
      const v = top * (i < 13 ? 0.72 + 0.2 * r(i, 1) : 0.15 + 0.5 * r(i, 1));
      puffs.push({ u, v, r: (0.1 + 0.15 * Math.sqrt(top)) * (0.8 + 0.45 * r(i, 2)) });
    }
    // Eine Reihe flacher Ballen schließt die Unterseite.
    for (let i = 0; i < 9; i++) {
      const u = (i / 8) * 2 - 1;
      puffs.push({ u: u * 0.86, v: 0.03, r: 0.2 * (1 - 0.5 * u * u) });
    }
    // Von oben nach unten, damit jeder Ballen den Schatten des oberen überdeckt.
    puffs.sort((a, b) => b.v - a.v);
    shapes.set(name, puffs);
  }
  return puffs;
}

/** Malt eine Wolke mit der Mitte ihrer Unterseite auf den Ursprung, ein Pixel je Einheit. */
function paint(ctx: Ctx, seed: number, look: CloudLook, w: number, h: number, light: RGB, shade: RGB, sunX: number, sunY: number) {
  const { fray, id } = look;
  const r = (i: number, c: number) => hash(seed, id * 64 + i, 410 + c);
  const ragged = fray * h * 0.42;
  const circles = shape(seed, id).map((q, i) => ({
    x: q.u * w * (1 + 0.1 * fray),
    y: -q.v * h - q.r * h * 0.32 + (r(i, 0) - 0.5) * 1.3 * ragged,
    r: Math.max(0.5, q.r * lerp(w, h * 1.5, 0.5) * (1 - fray * (0.2 + 0.45 * r(i, 1)))),
  }));
  // Zerfallende Ballen werden vom Wind zu Fetzen gezogen.
  const flat = 1 - 0.42 * fray;
  const disc = (x: number, y: number, radius: number, stops: ReadonlyArray<readonly [number, string]>) => {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    for (const [at, color] of stops) g.addColorStop(at, color);
    ctx.save();
    ctx.translate(x, y);
    ctx.transform(1 + 0.45 * fray, -0.12 * fray, 0, flat, 0, 0);
    ctx.fillStyle = g;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    ctx.restore();
  };

  const body = mix(light, shade, 0.14 + 0.4 * fray);
  // Pralle Wolken haben einen klaren Rand, zerfallende laufen weich aus.
  const core = 0.96 - 0.5 * fray;
  for (const c of circles) disc(c.x, c.y, c.r, [[0, css(body)], [core, css(body, 1 - 0.25 * fray)], [1, css(body, 0)]]);

  ctx.globalCompositeOperation = 'source-atop';
  const contrast = 1 - 0.6 * fray;
  const dark = mix(light, shade, 0.95);
  for (const c of circles) {
    // Oben schimmert Licht durch die Ballen, die Schatten sitzen unten.
    const deep = contrast * (0.45 + 0.55 * clamp(1 + c.y / (h * 0.9), 0, 1)) * smoothstep(0, h * 0.22, -c.y);
    disc(c.x - sunX * c.r * 0.2, c.y - sunY * c.r * 0.2 + c.r * 0.12, c.r * 1.15, [[0, css(dark, 0.5 * deep)], [0.7, css(dark, 0.42 * deep)], [1, css(dark, 0)]]);
    disc(c.x + sunX * c.r * 0.26, c.y + sunY * c.r * 0.26, c.r * 0.92, [[0, css(light, contrast)], [0.68, css(light, 0.86 * contrast)], [1, css(light, 0)]]);
  }
  const across = ctx.createLinearGradient(-sunX * w, -sunY * h, sunX * w, sunY * h);
  across.addColorStop(0, css(shade, 0.45 * contrast));
  across.addColorStop(0.55, css(shade, 0));
  ctx.fillStyle = across;
  ctx.fillRect(-w * 2, -h * 3, w * 4, h * 5);
  const under = ctx.createLinearGradient(0, -h * 0.42, 0, 0);
  under.addColorStop(0, css(shade, 0));
  under.addColorStop(0.6, css(shade, 0.5 * contrast));
  under.addColorStop(1, css(mix(shade, [70, 88, 112], 0.24), 0.95 * contrast));
  ctx.fillStyle = under;
  ctx.fillRect(-w * 2, -h * 3, w * 4, h * 5);

  ctx.globalCompositeOperation = 'destination-out';
  if (fray > 0.02) {
    // Löcher fressen sich in die alternde Wolke.
    for (let i = 0; i < 16; i++) disc((r(i, 3) * 2 - 1) * w * 0.95, -h * (r(i, 4) * 0.95 - 0.1), h * (0.1 + 0.2 * r(i, 5)), [[0, `rgba(0,0,0,${0.8 * fray})`], [0.45, `rgba(0,0,0,${0.55 * fray})`], [1, 'rgba(0,0,0,0)']]);
  }
  // Die Basis ist glatt, solange die Wolke lebt.
  ctx.fillStyle = '#000';
  ctx.fillRect(-w * 2, ragged * 1.8, w * 4, h * 2);
  ctx.globalCompositeOperation = 'source-over';
}

interface Painted {
  canvas: HTMLCanvasElement;
  key: string;
  /** Größe zum Zeitpunkt des Malens, dazwischen wird nur gestreckt */
  w: number;
  h: number;
  ox: number;
  oy: number;
  used: number;
}

const cache = new Map<number, Painted>();
let cacheSeed = NaN;
let frame = 0;
let budget = 0;

/** Vor den Wolken eines Bildes aufrufen. Pro Bild werden nur wenige neu gemalt. */
function beginFrame(seed: number) {
  frame++;
  budget = 2;
  if (seed !== cacheSeed) {
    cache.clear();
    cacheSeed = seed;
  }
  if (cache.size > 36) for (const [id, c] of cache) if (frame - c.used > 120) cache.delete(id);
}

export function drawCloud(ctx: Ctx, cam: Camera, p: Palette, seed: number, base: number, hour: number, look: CloudLook, light: RGB = p.cloudLight, shade: RGB = p.cloudShade): void {
  if (look.alpha <= 0.01) return;
  const x = cam.sx(look.x);
  const y = cam.sy(base);
  if (x + look.w * 1.4 * cam.scale < 0 || x - look.w * 1.4 * cam.scale > cam.width) return;
  const sun = sunPosition(cam, hour);
  const dx = clamp((sun.x - x) / (cam.width * 0.3), -1, 1);
  // Auch bei tiefer Sonne bleibt die Oberseite heller als die Basis.
  const dy = -lerp(1, 0.35, smoothstep(16, 19.5, hour));
  const side = Math.round(dx * 6) / 6;
  const res = Math.min(2.4, Math.ceil(cam.scale * (ctx.canvas.width / cam.width) * 6) / 6);
  const key = `${Math.round(look.fray * 18)}:${side}:${Math.round(hour * 20)}:${res}:${Math.round(look.w / 45)}`;
  let c = cache.get(look.id);
  // Neue Wolken gehen vor, sie kommen ohnehin erst am Bildrand ins Bild.
  if (!c && budget <= 0) return;
  if (!c || (c.key !== key && budget > 1)) {
    budget--;
    const canvas = c?.canvas ?? document.createElement('canvas');
    const w = look.w * res;
    const h = look.h * res;
    const ox = Math.ceil(w * 1.35 + 2);
    const oy = Math.ceil(h * 1.6 + 2);
    canvas.width = ox * 2;
    canvas.height = oy + Math.ceil(look.fray * h * 0.42 * 1.8) + 2;
    const g = canvas.getContext('2d')!;
    g.translate(ox, oy);
    const n = Math.hypot(side * 0.8, dy);
    paint(g, seed, look, w, h, light, shade, (side * 0.8) / n, dy / n);
    c = { canvas, key, w, h, ox, oy, used: frame };
    cache.set(look.id, c);
  }
  c.used = frame;
  const kx = (look.w * cam.scale) / c.w;
  const ky = (look.h * cam.scale) / c.h;
  ctx.globalAlpha = look.alpha * (1 - 0.3 * look.fray);
  ctx.drawImage(c.canvas, x - c.ox * kx, y - c.oy * ky, c.canvas.width * kx, c.canvas.height * ky);
  ctx.globalAlpha = 1;
}

const lookOf = (id: number, x: number, strength: number, stage: ThermalStage): CloudLook => {
  const power = strength / TUNING.air.strength;
  return {
    id, x, fray: stage.fray, alpha: stage.alpha,
    w: (270 + 230 * power) * (0.35 + 0.65 * stage.growth) * (1 + 0.18 * stage.fray),
    h: (200 + 170 * power) * (0.25 + 0.75 * stage.growth) * (1 - 0.42 * stage.fray),
  };
};

/** Alle Wolken zwischen zwei Orten, die der Bärte und die der Wolkenstraßen. */
export function cloudsBetween(air: Air, seed: number, time: number, hour: number, from: number, to: number): CloudLook[] {
  // Bei Blauthermik bleibt der Himmel leer.
  if (air.weather === 'blue') return [];
  const out = air.thermalsBetween(from, to).map((t) => lookOf(t.id, t.x, t.strength, air.stage(t, time)));
  const spacing = TUNING.world.airfieldSpacing;
  const alpha = smoothstep(0.05, 0.45, thermalPower(hour));
  for (let leg = Math.floor(from / spacing); leg <= Math.floor(to / spacing); leg++) {
    const street = streetOnLeg(air.world, leg);
    if (!street) continue;
    streetClouds(street).forEach((x, i) => {
      if (x < from || x > to) return;
      const id = 100000 + leg * 64 + i;
      out.push(lookOf(id, x, TUNING.air.strength * (0.55 + 0.33 * hash(seed, id, 420)), { lift: 1, growth: 0.8, fray: 0, alpha }));
    });
  }
  return out;
}

/** Frische Wolken sind prall mit glatter Basis, zerfallende lösen sich in Fetzen auf. */
export function drawClouds(ctx: Ctx, cam: Camera, p: Palette, air: Air, seed: number, time: number, hour: number): void {
  beginFrame(seed);
  const base = cloudBase(hour, air.world.region);
  for (const look of cloudsBetween(air, seed, time, hour, cam.left - 900, cam.right + 900)) drawCloud(ctx, cam, p, seed, base, hour, look);
}
