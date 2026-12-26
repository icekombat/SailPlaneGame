/** Rechnen auf der Erdkugel, Winkel in Grad, Strecken in Metern. */
export interface Place {
  lat: number;
  lon: number;
}

const EARTH = 6371008.8;
const RAD = Math.PI / 180;

/** Längenunterschied auf dem kurzen Weg, auch über die Datumsgrenze hinweg. */
export const lonStep = (from: number, to: number) => to - from - 360 * Math.round((to - from) / 360);

/** Entfernung auf dem Großkreis. */
export function distance(a: Place, b: Place): number {
  const h = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin((lonStep(a.lon, b.lon) * RAD) / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Kurs von a nach b in Bogenmaß: 0 = Nord, wächst nach Osten. */
export function bearing(a: Place, b: Place): number {
  const d = lonStep(a.lon, b.lon) * RAD;
  const [from, to] = [a.lat * RAD, b.lat * RAD];
  return Math.atan2(Math.sin(d) * Math.cos(to), Math.cos(from) * Math.sin(to) - Math.sin(from) * Math.cos(to) * Math.cos(d));
}

/** Winkeländerung auf dem kurzen Weg. */
export const turn = (from: number, to: number) => to - from - 2 * Math.PI * Math.round((to - from) / (2 * Math.PI));
