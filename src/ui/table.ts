import './table.css';
import { presetOf, skyOf, SLIDERS, type Step } from '../air/custom';
import { WEATHER, type WeatherKind } from '../air/weather';
import { REGION_IDS, REGIONS, type RegionId } from '../config/regions';
import type { Wish } from '../meta/storage';
import { paintLogbook, paintSky, paintStation, paintStep, paintTable, paintWeather } from '../render/base/map-table';
import { flagSize, nameBox, placeNames, projection, spreadFlags, type Box } from './flags';
import type { MenuChoice } from './screens';
import { seasonRow } from './season-pick';

const el = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T & HTMLElement>(selector)!;
const top = el('#free .table-top');
const board = el<HTMLCanvasElement>('#table-paint');
const area = el('#region-list');

const FLAG = `<svg viewBox="0 0 40 40" aria-hidden="true">
  <path class="leader" />
  <ellipse class="shade" cx="17" cy="32.5" rx="9" ry="3" />
  <path class="pole" d="M20 32V4" />
  <path class="cloth" d="M21 5.5c6-3 9.500 2.500 17 .5-3.500 4-3.500 7.500 0 11.500-7 2.500-11-3-17 0z" />
  <circle class="knob" cx="20" cy="4" r="2.200" />
  <circle class="foot" cx="20" cy="32" r="3" />
</svg>`;

/** Legt ein Bild in fester Größe an, das CSS zieht es passend. */
function sketch(canvas: HTMLCanvasElement, width: number, height: number): CanvasRenderingContext2D {
  canvas.width = width * 3;
  canvas.height = height * 3;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(3, 3);
  return ctx;
}

function button(choice: MenuChoice, name: string): HTMLButtonElement {
  const item = document.createElement('button');
  item.dataset.menu = choice;
  const label = document.createElement('b');
  label.textContent = name;
  item.append(label);
  return item;
}

// Fähnchen und Wetterkarten entstehen einmal, danach ändert sich nur, was gedrückt ist.
const flags = REGION_IDS.map((id) => {
  const flag = button(`region:${id}`, REGIONS[id].name);
  flag.className = 'flag';
  flag.title = REGIONS[id].name;
  flag.insertAdjacentHTML('afterbegin', FLAG);
  return flag;
});
area.append(...flags);

/** Kürzere Namen für die Karten, mit Trennstellen für schmale Bildschirme */
const SHORT: Partial<Record<WeatherKind, string>> = { cumulus: 'Haufen\u00adwolken', blue: 'Blau\u00adthermik', windy: 'Wind' };
const cards = (['any', ...Object.values(WEATHER).map((w) => w.kind)] as const).map((kind) => {
  const card = button(`weather:${kind}`, kind === 'any' ? 'Zufall' : (SHORT[kind] ?? WEATHER[kind].name));
  card.setAttribute('aria-label', kind === 'any' ? 'Zufälliges Wetter' : WEATHER[kind].name);
  const picture = document.createElement('canvas');
  picture.setAttribute('aria-hidden', 'true');
  card.prepend(picture);
  paintWeather(sketch(picture, 120, 80), kind);
  return card;
});
el('#weather-list').append(...cards);

// Die sechste Karte klappt die Wetterstation auf.
const own = button('custom:open', 'Eigenes');
own.setAttribute('aria-label', 'Eigenes Wetter: Wetterstation öffnen');
own.setAttribute('aria-haspopup', 'dialog');
const gauge = document.createElement('canvas');
gauge.setAttribute('aria-hidden', 'true');
own.prepend(gauge);
paintStation(sketch(gauge, 120, 80));
el('#weather-list').append(own);

const station = document.createElement('div');
station.id = 'station';
station.hidden = true;
station.setAttribute('role', 'dialog');
station.setAttribute('aria-modal', 'true');
station.setAttribute('aria-labelledby', 'station-title');
station.innerHTML = `<div class="station-box">
  <div class="station-look">
    <h3 id="station-title">Wetterstation</h3>
    <p id="station-state" aria-live="polite"></p>
    <canvas aria-hidden="true"></canvas>
    <p class="station-note">Eigenes Wetter zählt nicht für Bestwerte.</p>
  </div>
  <div class="station-dials"></div>
  <div class="station-actions">
    <button data-menu="custom:reset">Zurücksetzen</button>
    <button data-menu="custom:dice">Würfeln</button>
    <button data-menu="custom:close">Fertig</button>
    <button data-menu="go" class="fly">Losfliegen</button>
  </div>
</div>`;
el('#free').append(station);
const seasons = seasonRow();
el('#free .clipboard').append(seasons.row);
const preview = station.querySelector('canvas')!;

const dials = SLIDERS.map(({ key, name, hint, steps }) => {
  const dial = document.createElement('div');
  dial.className = 'dial';
  dial.setAttribute('role', 'group');
  dial.setAttribute('aria-label', `${name}. ${hint}`);
  dial.innerHTML = `<p><b>${name}</b><small>${hint}</small></p>`;
  const knobs = steps.map((word, step) => {
    const knob = button(`custom:set:${key}:${step}`, word);
    knob.setAttribute('aria-label', `${name}: ${word}`);
    const picture = document.createElement('canvas');
    picture.setAttribute('aria-hidden', 'true');
    knob.prepend(picture);
    paintStep(sketch(picture, 48, 32), key, step as Step);
    return knob;
  });
  dial.append(...knobs);
  station.querySelector('.station-dials')!.append(dial);
  return { key, knobs };
});

export const stationOpen = () => !station.hidden;

function fillStation(wish: Wish, open: boolean): void {
  station.hidden = !open;
  top.inert = open;
  if (!open) return;
  const now = wish.custom ?? presetOf(wish.weather);
  for (const { key, knobs } of dials) knobs.forEach((knob, step) => knob.setAttribute('aria-pressed', String(now[key] === step)));
  const name = wish.custom ? skyOf(wish.weather ?? 'cumulus', wish.custom).name : wish.weather ? WEATHER[wish.weather].name : 'Zufall: entscheidet sich beim Start';
  el('#station-state').textContent = now.clouds ? name : `${name} · ohne Wolken`;
  paintSky(sketch(preview, 240, 96), now);
}
paintLogbook(sketch(el<HTMLCanvasElement>('#free .logbook canvas'), 240, 130));

let chosen: RegionId = REGION_IDS[0];
let painted = '';

/** Fläche eines Teils, gemessen auf der Tischplatte */
function boxOf(node: Element): Box {
  const [r, t] = [node.getBoundingClientRect(), top.getBoundingClientRect()];
  return { x: r.left - t.left, y: r.top - t.top, w: r.width, h: r.height };
}

/** Das Blatt liegt mittig in seinem Feld und wird nie allzu breit oder schmal. */
function paperIn(cell: Box): Box {
  const w = Math.min(cell.w, cell.h * 1.08);
  const h = Math.min(cell.h, w * 1.34);
  return { x: cell.x + (cell.w - w) / 2, y: cell.y + (cell.h - h) / 2, w, h };
}

/** Malt den Tisch passend zu den Zetteln darauf und steckt die Fähnchen in die Karte. */
function arrange(): void {
  const [width, height] = [top.offsetWidth, top.offsetHeight];
  const cell = boxOf(area);
  if (!width || !height || cell.w < 1 || cell.h < 1) return;
  const paper = paperIn(cell);
  const geo = projection(paper);
  const busy = [...top.querySelectorAll('h2, #weather-list button, .logbook, .table-actions button')].map(boxOf).filter((b) => b.w);
  // Das Klemmbrett wächst mit Text und Wasserzeile, dafür bleibt rundherum Luft.
  const note = boxOf(top.querySelector('.clipboard')!);
  busy.push({ x: note.x - 8, y: note.y - 36, w: note.w + 16, h: note.h + 72 });

  const ratio = Math.min(2, devicePixelRatio || 1);
  // Nur bei neuen Maßen neu malen, ein paar Pixel Zettel mehr stören nicht.
  const key = [width, height, ratio, paper.x, paper.y, paper.w, paper.h].map(Math.round).join();
  if (key !== painted) {
    painted = key;
    board.width = Math.round(width * ratio);
    board.height = Math.round(height * ratio);
    const ctx = board.getContext('2d')!;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    paintTable(ctx, width, height, paper, busy, geo);
  }

  const size = flagSize(paper);
  const inner = { x: paper.x + 6, y: paper.y + 6, w: paper.w - 12, h: paper.h - 12 };
  const spots = REGION_IDS.map((id) => {
    const [x, y] = geo(REGIONS[id].lon, REGIONS[id].lat);
    return { x, y };
  });
  const pins = spreadFlags(spots, size, inner);
  area.style.setProperty('--size', `${size}px`);
  const current = REGION_IDS.indexOf(chosen);
  const names = flags.map((f) => {
    const name = f.querySelector('b')!;
    return { w: name.offsetWidth + 2, h: name.offsetHeight + 2 };
  });
  const sides = placeNames(pins, names, size, current, inner);
  flags.forEach((flag, i) => {
    const pin = pins[i];
    Object.assign(flag.style, { left: `${pin.x - size / 2 - cell.x}px`, top: `${pin.y - size / 2 - cell.y}px` });
    const name = flag.querySelector('b')!;
    const side = sides[i];
    flag.classList.toggle('unnamed', !side);
    const at = nameBox(pin, size, side ?? 'below', names[i].w, names[i].h);
    Object.assign(name.style, { left: `${at.x - pin.x + size / 2 + 1}px`, top: `${at.y - pin.y + size / 2 + 1}px` });
    // Zur Seite geschobene Fähnchen zeigen mit einem Strich auf ihren Ort. Der Fuß steht bei 20/32 von 40.
    const [dx, dy] = [((spots[i].x - pin.x) * 40) / size, ((spots[i].y - pin.y) * 40) / size];
    flag.querySelector('.leader')!.setAttribute('d', Math.hypot(dx, dy) > 6 ? `M20 32L${20 + dx} ${20 + dy}` : '');
  });
}

/** Stellt ein, was gewählt ist, und was auf dem Klemmbrett steht. `open`: die Wetterstation ist aufgeklappt. */
export function fillTable(wish: Wish, best: number, seen: number, open = false): void {
  chosen = wish.region;
  flags.forEach((f, i) => f.setAttribute('aria-pressed', String(REGION_IDS[i] === wish.region)));
  for (const card of cards) card.setAttribute('aria-pressed', String(!wish.custom && card.dataset.menu === `weather:${wish.weather ?? 'any'}`));
  own.setAttribute('aria-pressed', String(!!wish.custom));
  seasons.mark();
  own.querySelector('b')!.textContent = wish.custom ? 'Eigenes Wetter' : 'Eigenes';
  fillStation(wish, open);
  el('#region-name').textContent = REGIONS[wish.region].name;
  el('#region-text').textContent = REGIONS[wish.region].text;
  el('#free-best').textContent = `${wish.custom ? 'Ohne Wertung' : best ? `Bestleistung: ${best} Punkte` : 'Noch nicht geflogen'} · Wahrzeichen: ${seen} von 3`;
  arrange();
}

// Auch Drehen, Schriftgröße und ein längerer Text ändern den Platz für die Karte.
const watcher = new ResizeObserver(() => arrange());
watcher.observe(top);
watcher.observe(area);
