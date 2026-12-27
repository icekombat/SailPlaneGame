import { BORDER, RIVERS, type Line } from '../render/base/germany-shape';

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
