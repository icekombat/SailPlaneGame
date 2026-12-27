/**
 * Wer tief ist und keinen Platz mehr erreicht, sieht die Äcker, auf denen er landen kann.
 * So wird die Außenlandung eine Entscheidung und kein Zufall.
 */
import { TUNING } from '../config/tuning';
import { smoothstep } from '../core/math';
import { arrivalHeight } from '../flight/flight';
import type { Game } from '../core/game';
import type { Camera } from './camera';

/** Ab dieser Höhe über Grund wird markiert */
const LOW = 450;
/** So weit kommt man je Meter Höhe höchstens noch */
const GLIDE = 16;
const STEP = 100;

export interface Strip {
  from: number;
  to: number;
}

/** Die erreichbaren Äcker voraus, leer, solange man sie nicht braucht. */
export function landingFields(game: Game): Strip[] {
  const { world, state: s } = game;
  const g = s.glider;
  const agl = g.alt - world.heightAt(g.x);
  if ((s.phase !== 'flying' && s.phase !== 'circling') || agl > LOW) return [];
  let field = world.nextAirfield(g.x);
  if (field.index === 0) field = world.airfield(1);
  const distance = field.x - field.halfLength - g.x;
  if (g.x >= -field.halfLength && distance <= 0) return [];
  if (arrivalHeight(g, Math.max(0, distance), world.heightAt(field.x)) >= 0) return [];
  const out: Strip[] = [];
  const to = g.x + Math.max(0, agl) * GLIDE;
  for (let x = Math.ceil(g.x / STEP) * STEP; x < to; x += STEP) {
    if (world.surfaceAt(x + STEP / 2) !== 'field') continue;
    const last = out[out.length - 1];
    if (last && last.to === x) last.to = x + STEP;
    else out.push({ from: x, to: x + STEP });
  }
  return out;
}

export function drawLandingFields(ctx: CanvasRenderingContext2D, cam: Camera, game: Game, clock: number): void {
  const strips = landingFields(game);
  if (!strips.length) return;
  const { world, state: s } = game;
  const agl = s.glider.alt - world.heightAt(s.glider.x);
  ctx.save();
  // Blendet beim Sinken weich ein
  ctx.globalAlpha = (1 - smoothstep(LOW - 100, LOW, agl)) * (0.8 + 0.2 * Math.sin(clock * 3));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const { from, to } of strips) {
    // Zu kurze Stücke taugen nicht zum Ausrollen.
    if (to - from < TUNING.world.airfieldHalfLength / 2) continue;
    ctx.beginPath();
    for (let x = from + 40; ; x = Math.min(to - 40, x + 80)) {
      ctx.lineTo(cam.sx(x), cam.sy(world.heightAt(x)) - 2 * cam.ui);
      if (x >= to - 40) break;
    }
    ctx.strokeStyle = 'rgba(20,38,59,0.35)';
    ctx.lineWidth = 7 * cam.ui;
    ctx.stroke();
    ctx.strokeStyle = '#d9f27a';
    ctx.lineWidth = 4 * cam.ui;
    ctx.setLineDash([10 * cam.ui, 9 * cam.ui]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}
