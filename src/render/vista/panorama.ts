import type { Camera } from '../camera';
import type { Palette, RGB } from '../palette';
import { season } from '../season';
import { Pane } from './pane';

type Ctx = CanvasRenderingContext2D;

/** Ferne Ketten zoomen kaum mit, das hält sie optisch weit weg. */
export const zoomOf = (cam: Camera) => cam.ui * (0.75 + 0.6 * cam.scale);
export const shiftOf = (cam: Camera, parallax: number) => cam.centre * 0.4 * parallax;
/** Je höher man fliegt, desto weiter rücken die Reihen des Landes auseinander. */
export const liftOf = (cam: Camera, base: number) => base * cam.spread * cam.ui;

/**
 * Eine Reihe der fernen Landschaft. Sie wird streifenweise gemalt, aufgehoben und
 * dann nur noch verschoben. Darum darf sie so fein ausgemalt sein, wie man will.
 */
export interface Layer {
  /** Unterscheidet die Reihen einer Gegend, auch für den Zufall */
  id: number;
  /** Wie schnell sie vorbeizieht, 0 = unendlich fern */
  parallax: number;
  /** Höhe der Grundlinie über dem unteren Rand der Ferne */
  base: number;
  /** So weit reicht das Bild über und unter die Grundlinie */
  up: number;
  down: number;
  /** Wie sehr die Luft sie verschluckt, 0..1 */
  haze: number;
  paint(pane: Pane): void;
}

/** Breite eines Streifens in Landschaftseinheiten */
const WIDE = 140;
/** Überstand, damit an den Nähten nichts durchscheint */
const EDGE = 2;
const MOST = 200;
/** Ab diesem Farbabstand hat sich das Licht nicht verändert, es ist ein anderer Flug. */
const JUMP = 24;

interface Tile {
  canvas: HTMLCanvasElement;
  key: string;
  light: Palette;
  used: number;
}

const tiles = new Map<string, Tile>();
let frame = 0;
let painted = 0;

/** Größter Farbabstand zweier Lichtstimmungen */
function drift(a: Palette, b: Palette): number {
  if (a === b) return 0;
  let most = Math.max(Math.abs(a.tintAmount - b.tintAmount) * 160, Math.abs(a.mist - b.mist) * 60);
  for (const k of ['skyLow', 'hillFar', 'tint', 'sun'] as const) {
    const [u, v]: [RGB, RGB] = [a[k], b[k]];
    most = Math.max(most, Math.abs(u[0] - v[0]), Math.abs(u[1] - v[1]), Math.abs(u[2] - v[2]));
  }
  return most;
}

function paint(tile: Tile, layer: Layer, n: number, seed: number, p: Palette, fine: number) {
  const { canvas } = tile;
  const width = Math.ceil((WIDE + EDGE * 2) * fine);
  const height = Math.ceil((layer.up + layer.down) * fine);
  // Neu setzen der Größe leert das Bild.
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const from = n * WIDE - EDGE;
  ctx.setTransform(fine, 0, 0, fine, -from * fine, layer.up * fine);
  layer.paint(new Pane(ctx, seed, layer.id, p, layer.haze, from, from + WIDE + EDGE * 2, layer.up, layer.down));
  tile.light = p;
}

/** Vor jedem Bild aufrufen. */
export function beginPanorama(): void {
  frame++;
  painted = 0;
}

/** Mit `ahead` wird nichts gezeigt, nur höchstens so viele fehlende Streifen im Voraus gemalt. */
export function drawLayer(ctx: Ctx, cam: Camera, region: string, seed: number, p: Palette, layer: Layer, ahead?: { left: number }): void {
  const zoom = zoomOf(cam);
  const offset = shiftOf(cam, layer.parallax);
  const base = cam.groundLine - liftOf(cam, layer.base);
  const top = base - layer.up * zoom;
  if (top > cam.height) return;
  // Fein genug für den Bildschirm, aber nie feiner als nötig
  const fine = Math.round(Math.min(1.6, cam.ui * (ctx.canvas.width / cam.width)) * 20) / 20;
  const first = Math.floor(offset / WIDE);
  const last = Math.floor((offset + cam.width / zoom) / WIDE);
  const tileOf = (n: number): Tile => {
    const key = `${region}:${seed}:${layer.id}:${n}:${fine}:${season()}`;
    let tile = tiles.get(key);
    if (!tile) {
      if (tiles.size >= MOST) {
        // Das am längsten nicht gezeigte Bild wird überschrieben.
        let oldest: Tile | null = null;
        for (const t of tiles.values()) if (!oldest || t.used < oldest.used) oldest = t;
        tiles.delete(oldest!.key);
        tile = oldest!;
        tile.key = key;
      } else tile = { canvas: document.createElement('canvas'), key, light: p, used: 0 };
      tiles.set(key, tile);
      paint(tile, layer, n, seed, p, fine);
      painted++;
    } else {
      const off = drift(tile.light, p);
      // Das Licht ändert sich langsam, also genügt ein Streifen nach dem anderen. Nur nach einem Sprung müssen alle her.
      if (off > JUMP || (off > 3 && !painted && frame % 3 === 0)) {
        paint(tile, layer, n, seed, p, fine);
        painted++;
      }
    }
    tile.used = frame;
    return tile;
  };
  // Auf ganze Bildpunkte gerundet, sonst schimmert an den Nähten der Himmel durch.
  const ratio = ctx.canvas.width / cam.width;
  const px = (n: number) => Math.round((n * WIDE - offset) * zoom * ratio) / ratio;
  const show = Math.min(layer.up + layer.down, (cam.groundLine + 3 - top) / zoom);
  if (show <= 0) return;
  if (ahead) {
    for (let n = first; n <= last && ahead.left > 0; n++) {
      if (tiles.has(`${region}:${seed}:${layer.id}:${n}:${fine}`)) continue;
      tileOf(n);
      ahead.left--;
    }
    return;
  }
  for (let n = first; n <= last; n++) {
    const { canvas } = tileOf(n);
    const x = px(n);
    ctx.drawImage(canvas, EDGE * fine, 0, WIDE * fine, Math.min(canvas.height, show * fine), x, top, px(n + 1) - x, show * zoom);
  }
  // Der nächste Streifen entsteht schon, bevor er ins Bild kommt.
  if (!painted) tileOf(last + 1);
}
