/*
 * Himmel und Ferne. Auf der Reise gehen die Bilder zweier Gegenden ineinander über:
 * Die neue Kulisse steigt hinter dem Land herauf und ist schnell dicht, danach sinkt die alte weg.
 */
import type { RegionId } from '../config/regions';
import { smoothstep } from '../core/math';
import type { World } from '../world/world';
import { airOver, veilOf } from './atmosphere';
import { drawBackdrop, prepareBackdrop } from './backdrop';
import type { Camera } from './camera';
import { mix, type Palette } from './palette';
import { drawSky } from './sky';

type Ctx = CanvasRenderingContext2D;

/** So weit vor und hinter der Grenze geht das eine Bild ins andere über */
const REACH = 5000;
/** Ab hier wird die nächste Gegend vorgemalt. */
const AHEAD = 12000;
const STEPS = 48;

const mixed = new WeakMap<Palette, Map<string, Palette>>();

/** Die Farben zwischen zwei Gegenden, in feinen Stufen und jede nur einmal gemischt */
function paletteBetween(base: Palette, a: RegionId, b: RegionId, t: number): Palette {
  const step = Math.round(t * STEPS);
  if (step <= 0) return airOver(a, base);
  if (step >= STEPS) return airOver(b, base);
  let known = mixed.get(base);
  if (!known) mixed.set(base, (known = new Map()));
  const key = `${a}:${b}:${step}`;
  let out = known.get(key);
  if (!out) {
    const [u, v] = [airOver(a, base), airOver(b, base)];
    const m = (k: 'skyTop' | 'skyMid' | 'skyLow' | 'hillFar' | 'hillMid') => mix(u[k], v[k], step / STEPS);
    known.set(key, (out = { ...u, skyTop: m('skyTop'), skyMid: m('skyMid'), skyLow: m('skyLow'), hillFar: m('hillFar'), hillMid: m('hillMid') }));
  }
  return out;
}

const sheets: HTMLCanvasElement[] = [];

/** Eine Ferne für sich allein, durchsichtig, so hoch wie der Himmel */
function sheet(n: number, ctx: Ctx, cam: Camera, high: number): Ctx {
  const canvas = (sheets[n] ??= document.createElement('canvas'));
  const { width, height } = ctx.canvas;
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const c = canvas.getContext('2d')!;
  const ratio = width / cam.width;
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  c.clearRect(0, 0, cam.width, high);
  return c;
}

export interface Horizon {
  ctx: Ctx;
  cam: Camera;
  world: World;
  /** Stelle, deren Gegend das Bild zeigt */
  x: number;
  /** Farben der Uhrzeit */
  light: Palette;
  seed: number;
  hour: number;
  clock: number;
  /** Ob Wolken am Himmel sind */
  clouds: boolean;
  /** Gemalte Wölkchen in der Ferne; mit zwei Wolkenreihen bleiben sie weg */
  puffs?: boolean;
  cover: number;
}

/** Malt Himmel und Ferne und liefert die Farben, die auch für den Vordergrund gelten. */
export function drawHorizon({ ctx, cam, world, x, light, seed, hour, clock, clouds, puffs = clouds, cover }: Horizon): Palette {
  const cross = world.crossing(x, REACH);
  const a = (cross?.from ?? world.regionAt(x)).id;
  const b = (cross?.to ?? world.regionAt(x)).id;
  const t = a === b ? 0 : cross!.t;
  const p = paletteBetween(light, a, b, t);

  const veils = !clouds ? null : t <= 0 ? veilOf(a) : [{ ...veilOf(a), alpha: veilOf(a).alpha * (1 - t) }, { ...veilOf(b), alpha: veilOf(b).alpha * t }];
  drawSky(ctx, cam, p, hour, veils, cover);

  if (t <= 0.002 || t >= 0.998) {
    const only = t < 0.5 ? a : b;
    drawBackdrop(ctx, cam, airOver(only, light), seed, hour, clock, only, puffs);
  } else {
    const high = Math.min(cam.height, cam.groundLine + 12);
    const sink = cam.height * 0.2;
    const ratio = ctx.canvas.width / cam.width;
    // Erst ist die neue da, dann erst geht die alte. Halb durchsichtig sähen Berge wie Geister aus,
    // darum bewegen sie sich vor allem und verblassen nur kurz.
    const layers = [
      { region: a, gone: smoothstep(0.45, 1, t), alpha: 1 - smoothstep(0.7, 1, t) },
      { region: b, gone: 1 - smoothstep(0, 0.75, t), alpha: smoothstep(0, 0.3, t) },
    ];
    layers.forEach(({ region, gone, alpha }, n) => {
      const c = sheet(n, ctx, cam, high);
      drawBackdrop(c, cam, airOver(region, light), seed, hour, clock, region, puffs);
      ctx.globalAlpha = alpha;
      ctx.drawImage(c.canvas, 0, 0, c.canvas.width, high * ratio, 0, sink * gone, cam.width, high);
    });
    ctx.globalAlpha = 1;
  }

  // Die nächste Kulisse entsteht in Ruhe, lange bevor sie zu sehen ist.
  const next = world.crossing(x, AHEAD);
  if (next && next.t < 0.5 && t <= 0.002 && next.to.id !== a) prepareBackdrop(ctx, cam, airOver(next.to.id, light), seed, next.to.id, clouds);
  return p;
}
