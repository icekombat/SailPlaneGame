import { REGION_IDS, REGIONS, type RegionId } from '../config/regions';

type Line = ReadonlyArray<readonly [lon: number, lat: number]>;

/** Stark vereinfachter Umriss, im Uhrzeigersinn ab Flensburg. */
const BORDER: Line = [
  [9.45, 54.83], [10.0, 54.5], [10.2, 54.42], [11.1, 54.4], [10.85, 54.0], [11.5, 54.05], [12.1, 54.2], [12.5, 54.45], [13.4, 54.67], [13.7, 54.3],
  [14.2, 53.9], [14.4, 53.2], [14.15, 52.85], [14.6, 52.5], [14.72, 52.05], [14.65, 51.55], [15.0, 51.2], [14.8, 50.85], [14.3, 51.02], [13.5, 50.68],
  [12.9, 50.42], [12.3, 50.2], [12.1, 50.3], [12.5, 49.85], [12.9, 49.3], [13.8, 48.78], [13.5, 48.55], [13.3, 48.3], [12.8, 48.12], [13.05, 47.7],
  [12.95, 47.48], [12.2, 47.65], [11.4, 47.45], [10.9, 47.5], [10.45, 47.55], [10.2, 47.28], [9.9, 47.55], [9.5, 47.58], [8.6, 47.72], [7.6, 47.6],
  [7.6, 48.1], [7.8, 48.6], [8.2, 48.97], [7.4, 49.18], [6.7, 49.2], [6.4, 49.5], [6.5, 49.8], [6.12, 50.1], [6.05, 50.75], [6.1, 51.2], [6.2, 51.5],
  [5.98, 51.83], [6.75, 51.92], [7.05, 52.25], [6.75, 52.6], [7.05, 52.8], [7.2, 53.25], [7.05, 53.6], [8.0, 53.72], [8.2, 53.45], [8.5, 53.55],
  [8.7, 53.88], [9.1, 53.88], [8.85, 54.1], [9.0, 54.45], [8.65, 54.9],
];
const RIVERS: readonly Line[] = [
  // Rhein, Elbe, Donau
  [[7.6, 47.6], [7.6, 48.1], [7.8, 48.6], [8.45, 49.2], [8.4, 49.75], [8.25, 50.0], [7.6, 50.35], [7.1, 50.75], [6.75, 51.3], [6.2, 51.83]],
  [[14.2, 50.95], [13.6, 51.1], [12.95, 51.65], [12.2, 51.9], [11.65, 52.2], [11.95, 52.85], [11.0, 53.25], [10.0, 53.5], [8.9, 53.88]],
  [[8.5, 47.95], [9.2, 48.1], [10.0, 48.4], [10.9, 48.73], [11.8, 48.9], [12.3, 49.0], [13.0, 48.7], [13.5, 48.55]],
];

const SCALE = 40;
export const at = (lon: number, lat: number) => [(lon - 5.6) * 0.63 * SCALE, (55.1 - lat) * SCALE] as const;
const path = (line: Line) => line.map(([lon, lat], i) => `${i ? 'L' : 'M'}${at(lon, lat).map((v) => v.toFixed(1)).join(' ')}`).join('');

export const node = (tag: string, attributes: Record<string, string>, parent: Element) => {
  const made = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
  parent.append(made);
  return made;
};

/** Umriss und Flüsse */
export function drawLand(svg: Element): void {
  svg.replaceChildren();
  svg.setAttribute('viewBox', '0 0 242 318');
  node('path', { d: `${path(BORDER)}Z`, class: 'land' }, svg);
  for (const river of RIVERS) node('path', { d: path(river), class: 'river' }, svg);
}

/** Karte zum Antippen. Für Tastatur und Vorleser gibt es daneben dieselbe Auswahl als Liste. */
export function drawGermany(svg: Element, current: RegionId): void {
  drawLand(svg);
  for (const id of REGION_IDS) {
    const [x, y] = at(REGIONS[id].lon, REGIONS[id].lat);
    const spot = node('g', { 'data-menu': `region:${id}`, class: id === current ? 'spot current' : 'spot', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, svg);
    // Die unsichtbare Fläche macht den Punkt mit dem Finger gut zu treffen.
    node('circle', { r: '19', class: 'reach' }, spot);
    node('circle', { r: id === current ? '10' : '6.5', class: 'dot' }, spot);
  }
}
