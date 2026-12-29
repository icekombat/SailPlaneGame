import { LANDINGS, conditions, replayQuery, routeName, shareLink, shareText, type ShareInfo } from './share-text';
import { css, mix, paletteAt } from '../render/palette';
import { km } from './format';
import { drawProfile, FONT, SEGMENT_COLORS, SEGMENT_NAMES, type Flight } from './profile';

const WIDTH = 1200;
const HEIGHT = 630;
const PANEL = { x: 40, y: 246, w: WIDTH - 80, h: HEIGHT - 286 };
const NIGHT = [14, 32, 54] as const;

/** Malt den Flug als Bild, der Himmel hat das Licht der Landezeit. */
export function drawCard(flight: Flight, info: ShareInfo): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
  const ctx = canvas.getContext('2d')!;
  const { result } = info;
  const sky = paletteAt(result.hour);
  const fill = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  // Abgedunkelt, damit weiße Schrift zu jeder Tageszeit lesbar ist.
  fill.addColorStop(0, css(mix(sky.skyTop, NIGHT, 0.55)));
  fill.addColorStop(0.6, css(mix(sky.skyMid, NIGHT, 0.55)));
  fill.addColorStop(1, css(mix(sky.skyLow, NIGHT, 0.65)));
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const text = (value: string, x: number, y: number, size: number, weight = 500, color = '#fff', align: CanvasTextAlign = 'left', width = WIDTH) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, width);
    return ctx.measureText(value).width;
  };
  text('Endanflug', 40, 72, 44, 750);
  text(routeName(info), 40, 122, 30, 650, '#fff', 'left', 660);
  text(conditions(info), 40, 162, 25, 500, 'rgb(255 255 255 / 90%)', 'left', 660);
  text(`${km(result.km)} km · ${LANDINGS[result.kind]}`, 40, 212, 30, 650, '#fff', 'left', 660);
  text(String(result.points), WIDTH - 40, 158, 142, 750, result.kind === 'airfield' ? '#ffd36b' : '#fff', 'right', 460);
  text('Punkte', WIDTH - 44, 208, 30, 600, '#fff', 'right');

  ctx.fillStyle = '#14263b';
  ctx.beginPath();
  ctx.roundRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 18);
  ctx.fill();
  let x = PANEL.x + 24;
  for (const kind of ['circle', 'line', 'glide'] as const) {
    if (!flight.analysis.segments.some((s) => s.kind === kind)) continue;
    ctx.fillStyle = SEGMENT_COLORS[kind];
    ctx.fillRect(x, PANEL.y + 25, 28, 6);
    x += 38 + text(SEGMENT_NAMES[kind], x + 38, PANEL.y + 35, 20) + 30;
  }
  drawProfile(ctx, { x: PANEL.x + 8, y: PANEL.y + 40, w: PANEL.w - 16, h: PANEL.h - 46 }, flight, 19);
  text(`Zum Nachfliegen${info.day ? ' im freien Flug mit dem Vereinsflugzeug' : ''}: ${replayQuery(info)}`, WIDTH / 2, HEIGHT - 13, 19, 550, '#fff', 'center');
  return canvas;
}

/** Ohne Umweg über einen Rückruf, sonst gilt der Klick nicht mehr als Erlaubnis zum Teilen. */
function imageFile(canvas: HTMLCanvasElement, name: string): File {
  const bytes = atob(canvas.toDataURL('image/png').split(',')[1]);
  return new File([Uint8Array.from(bytes, (c) => c.charCodeAt(0))], name, { type: 'image/png' });
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = Object.assign(document.createElement('a'), { href: url, download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

let note: HTMLElement | null = null;
let hideNote = 0;
function tell(text: string): void {
  if (!note) {
    note = Object.assign(document.createElement('p'), { id: 'share-note' });
    note.setAttribute('role', 'status');
    document.body.append(note);
  }
  note.textContent = text;
  note.classList.add('show');
  clearTimeout(hideNote);
  hideNote = window.setTimeout(() => note!.classList.remove('show'), 4500);
}

let busy = false;

/** Öffnet das Teilen-Menü des Geräts. Gibt es keins, wird das Bild gespeichert und der Text kopiert. */
export async function shareFlight(flight: Flight, info: ShareInfo): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const file = imageFile(drawCard(flight, info), `endanflug-${info.day ?? info.seed}.png`);
    const text = shareText(info, shareLink(location, info));
    if (navigator.canShare?.({ files: [file], text })) {
      try {
        await navigator.share({ files: [file], text, title: 'Endanflug' });
        return;
      } catch (error) {
        // Wer das Menü schließt, wollte doch nicht teilen.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    const copied = await copy(text);
    download(file);
    tell(copied ? 'Bild wird gespeichert, der Text liegt in der Zwischenablage' : 'Bild wird gespeichert');
  } catch {
    tell('Teilen hat nicht geklappt');
  } finally {
    busy = false;
  }
}
