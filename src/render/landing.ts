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
  // Zu kurze Stücke taugen nicht zum Ausrollen.
  const usable = strips.filter(({ from, to }) => to - from >= TUNING.world.airfieldHalfLength / 2);
  const deep = 26 * cam.ui;
  for (const { from, to } of usable) {
    const [a, b] = [from + 30, to - 30];
    const edge = () => {
      for (let x = a; ; x = Math.min(b, x + 80)) {
        ctx.lineTo(cam.sx(x), cam.sy(world.heightAt(x)));
        if (x >= b) break;
      }
    };
    // Ein heller Teppich auf dem Acker, nach vorn auslaufend
    const top = Math.min(cam.sy(world.heightAt(a)), cam.sy(world.heightAt(b)));
    const glow = ctx.createLinearGradient(0, top, 0, top + deep);
    glow.addColorStop(0, 'rgba(226,247,130,0.75)');
    glow.addColorStop(1, 'rgba(226,247,130,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    edge();
    ctx.lineTo(cam.sx(b) - deep * 0.4, cam.sy(world.heightAt(b)) + deep);
    ctx.lineTo(cam.sx(a) - deep * 0.4, cam.sy(world.heightAt(a)) + deep);
    ctx.fill();
    ctx.beginPath();
    edge();
    ctx.strokeStyle = '#eefc9c';
    ctx.lineWidth = 3 * cam.ui;
    ctx.stroke();
  }
  // Das nächste Feld, das noch gut zu treffen ist, bekommt ein Schild.
  const next = usable.find(({ to }) => to - s.glider.x > agl * 5);
  if (next) sign(ctx, cam, cam.sx(Math.max(next.from + 200, Math.min(next.to - 100, s.glider.x + agl * 8))), cam.sy(world.heightAt(next.from + 200)));
  ctx.restore();
}

function sign(ctx: CanvasRenderingContext2D, cam: Camera, x: number, ground: number): void {
  const size = 13 * cam.ui;
  ctx.font = `700 ${size}px 'Segoe UI', system-ui, sans-serif`;
  const text = 'Landefeld';
  const w = ctx.measureText(text).width + size * 1.4;
  const h = size * 1.8;
  const y = ground - size * 1.1 - h;
  // Am Rand bleibt das Schild lesbar im Bild.
  const cx = Math.max(w / 2 + 6, Math.min(cam.width - w / 2 - 6, x));
  ctx.fillStyle = '#e2f782';
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, y, w, h, h * 0.3);
  ctx.moveTo(cx - size * 0.45, y + h - 0.5);
  ctx.lineTo(cx, y + h + size * 0.6);
  ctx.lineTo(cx + size * 0.45, y + h - 0.5);
  ctx.fill();
  ctx.fillStyle = '#14263b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, y + h / 2);
}
