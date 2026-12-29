/**
 * Beide Wolkenreihen auf einen Blick: Was steht in den nächsten Kilometern, und wo ist es besser?
 * Zu sehen ist nur, was auch die Wolken am Himmel zeigen: Größe und wie zerrupft sie sind.
 */
import './lanes.css';
import { cloudsBetween, type CloudLook } from '../air/clouds';
import type { Game } from '../core/game';
import { maySwitch, switching } from '../flight/lane';
import { touch } from './keys';

/** So weit voraus reicht die Anzeige, und ein Stück zurück, in Metern */
const AHEAD = 7500;
const BEHIND = 700;
const EVERY = 0.15;

const box = document.createElement('div');
box.id = 'lanes';
box.hidden = true;
box.setAttribute('aria-hidden', 'true');
const canvas = document.createElement('canvas');
const key = document.createElement('small');
key.id = 'lanes-key';
box.append(canvas, key);
document.getElementById('hud')!.append(box);

let waited = EVERY;

/** Eine pralle Wolke mit glatter Basis, oder eine zerfallende in Fetzen */
function cloud(ctx: CanvasRenderingContext2D, x: number, base: number, r: number, look: CloudLook): void {
  ctx.globalAlpha = Math.min(1, look.alpha * 1.3);
  ctx.beginPath();
  ctx.arc(x - r * 0.55, base, r * 0.5, Math.PI, 0);
  ctx.arc(x + r * 0.05, base - r * 0.2, r * 0.75, Math.PI, 0);
  ctx.arc(x + r * 0.6, base, r * 0.45, Math.PI, 0);
  if (look.fray > 0.3) {
    // Zerfallende bleiben hohl und gestrichelt: Da ist nichts mehr zu holen.
    ctx.setLineDash([2, 2]);
    ctx.strokeStyle = 'rgba(200,210,224,0.8)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    return;
  }
  ctx.closePath();
  ctx.fillStyle = '#fff';
  ctx.fill();
}

function paint(game: Game): void {
  const { seed, time, hour, glider: g } = game.state;
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  if (!w || !h) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  const own = g.laneTarget ?? 0;
  const label = 32;
  const at = (x: number) => label + ((x - g.x + BEHIND) / (AHEAD + BEHIND)) * (w - label);
  [own, 1 - own].forEach((lane, row) => {
    const base = h * (row ? 0.9 : 0.46);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(label, base, w - label, 1);
    ctx.fillStyle = row ? 'rgba(255,255,255,0.75)' : '#ffd36b';
    ctx.font = `600 11px system-ui, sans-serif`;
    ctx.fillText(row ? 'dort' : 'hier', 0, base);
    // Die Wolken sollen die Beschriftung nicht zudecken.
    ctx.save();
    ctx.beginPath();
    ctx.rect(label - 4, 0, w - label + 4, h);
    ctx.clip();
    for (const look of cloudsBetween(game.air, seed, time, hour, g.x - BEHIND, g.x + AHEAD, lane, false)) {
      cloud(ctx, at(look.x), base, (h * 0.34 * look.w) / 560, look);
    }
    ctx.restore();
  });
  // Das eigene Flugzeug
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffd36b';
  const x = at(g.x);
  const y = h * 0.46;
  ctx.beginPath();
  ctx.moveTo(x + 6, y - 2);
  ctx.lineTo(x - 5, y - 6);
  ctx.lineTo(x - 5, y + 2);
  ctx.fill();
}

export function updateLanes(game: Game, dt: number): void {
  const { phase } = game.state;
  // Am Handy ist beim Kreisen kein Platz dafür, und wechseln kann man dann ohnehin nicht.
  // Ohne Wolken gibt es nichts anzuzeigen, dann helfen nur die Vögel.
  const visible = game.rules.lanes && game.air.sky.clouds && (phase === 'flying' || (phase === 'circling' && !touch));
  box.hidden = !visible;
  if (!visible) return void (waited = EVERY);
  if ((waited += dt) < EVERY) return;
  waited = 0;
  const g = game.state.glider;
  key.textContent = touch ? ''
    : phase === 'circling' ? (game.rules.turns ? 'Q oder E zum Umdrehen' : 'Reihenwechsel im Geradeausflug')
    : switching(g) ? 'Reihenwechsel läuft'
    : !maySwitch(g, g.alt - game.world.heightAt(g.x)) ? 'Wechsel gerade nicht möglich'
    : 'Q oder E zum Wechseln';
  paint(game);
}
