import type { Palette } from './palette';
import { lit } from './palette';

type V3 = readonly [number, number, number];
type P2 = [number, number];

/** Blick leicht von hinten oben, damit man die Flächen sieht. */
const AZIMUTH = 0.42;
export const ELEVATION_SIN = 0.34;
const ELEVATION_COS = Math.sqrt(1 - ELEVATION_SIN ** 2);

export interface GliderPose {
  heading: number;
  pitch: number;
  bank: number;
  brakes: number;
  /** Durchbiegung der Flächen */
  flex: number;
}

/** Zeichnet ein einfaches 3D-Modell. Körperachsen: vorn, links, oben, Einheit etwa Meter. */
export function drawGlider(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, pose: GliderPose, p: Palette): void {
  const { heading, pitch, bank } = pose;
  const [ch, sh, cp, sp, cb, sb] = [Math.cos(heading), Math.sin(heading), Math.cos(pitch), Math.sin(pitch), Math.cos(bank), Math.sin(bank)];
  const f: V3 = [ch * cp, sp, sh * cp];
  const l0: V3 = [-sh, 0, ch];
  const u0: V3 = [-ch * sp, cp, -sh * sp];
  const l: V3 = [l0[0] * cb - u0[0] * sb, l0[1] * cb - u0[1] * sb, l0[2] * cb - u0[2] * sb];
  const u: V3 = [u0[0] * cb + l0[0] * sb, u0[1] * cb + l0[1] * sb, u0[2] * cb + l0[2] * sb];
  const ca = Math.cos(AZIMUTH);
  const sa = Math.sin(AZIMUTH);

  const world = (a: number, b: number, c: number): V3 => [
    f[0] * a + l[0] * b + u[0] * c, f[1] * a + l[1] * b + u[1] * c, f[2] * a + l[2] * b + u[2] * c,
  ];
  const project = (a: number, b: number, c: number): P2 => {
    const [wx, wy, wz] = world(a, b, c);
    const depth = -wx * sa + wz * ca;
    return [x + (wx * ca + wz * sa) * size, y - (wy * ELEVATION_COS + depth * ELEVATION_SIN) * size];
  };
  const depthOf = (a: number, b: number, c: number) => {
    const [wx, , wz] = world(a, b, c);
    return -wx * sa + wz * ca;
  };
  const poly = (points: P2[], color: string, edge = 1) => {
    ctx.beginPath();
    points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = edge;
    ctx.fill();
    ctx.stroke();
  };

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const white = lit('#ffffff', p);
  const shade = lit('#c3ced8', p);
  const soft = lit('#e3e9ee', p);
  const dim = lit('#aab7c4', p);
  const line = lit('#8b9aa8', p, 0.75);
  const red = lit('#e2412f', p);
  const seenFromAbove = u[1] * ELEVATION_COS + (-u[0] * sa + u[2] * ca) * -ELEVATION_SIN > -0.05;

  const seam = (points: P2[]) => {
    ctx.strokeStyle = line;
    ctx.lineWidth = Math.max(0.5, size * 0.055);
    ctx.beginPath();
    points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.stroke();
  };

  const wing = (side: 1 | -1) => {
    const z = (span: number) => 0.28 + (span / 9) ** 2 * (0.55 + pose.flex);
    const at = (a: number, span: number) => project(a, side * span, z(span));
    poly([at(0.85, 0), at(0.72, 4.5), at(0.42, 8), at(0.2, 9), at(-0.02, 9), at(-0.02, 8), at(-0.15, 4.5), at(-0.25, 0)], seenFromAbove ? white : shade, 1.1);
    // Hinter der dicksten Stelle fällt das Profil ab, das gibt der Fläche Tiefe.
    poly([at(0.22, 0), at(0.2, 4.5), at(0.12, 8), at(-0.02, 8), at(-0.15, 4.5), at(-0.25, 0)], seenFromAbove ? soft : dim, 0.3);
    poly([at(0.42, 8), at(0.2, 9), at(-0.02, 9), at(-0.02, 8)], red, 1.1);
    // Querruder, Klappenkasten und Flächenstoß
    seam([at(0.02, 4.7), at(0.06, 7.9)]);
    seam([at(0.02, 4.7), at(-0.15, 4.7)]);
    seam([at(0.3, 2.2), at(0.29, 4)]);
    if (pose.brakes > 0.05) {
      const top = 0.6 * pose.brakes;
      const c = (span: number, up: number) => project(0.25, side * span, z(span) + up);
      poly([c(2.2, 0), c(4, 0), c(4, top), c(2.2, top)], red, 1);
    }
  };

  const fuselage = () => {
    const stations: V3[] = [[3.1, 0, 0.08], [2.6, 0.02, 0.27], [1.7, 0.05, 0.43], [0.6, 0.05, 0.45], [-0.6, 0.06, 0.28], [-2, 0.1, 0.17], [-3.9, 0.16, 0.11]];
    const pass = (color: string, dy: number, thick: number) => {
      ctx.strokeStyle = color;
      for (let i = 1; i < stations.length; i++) {
        // Abgestufte Linien mit runden Enden ergeben einen glatten Rumpf.
        for (let k = 0; k < 4; k++) {
          const s = (t: number, j: 0 | 1 | 2) => stations[i - 1][j] + (stations[i][j] - stations[i - 1][j]) * t;
          const a = project(s(k / 4, 0), 0, s(k / 4, 1));
          const b = project(s((k + 1) / 4, 0), 0, s((k + 1) / 4, 1));
          ctx.lineWidth = Math.max(1.3, 2 * s((k + 0.5) / 4, 2) * size * thick);
          ctx.beginPath();
          ctx.moveTo(a[0], a[1] + dy);
          ctx.lineTo(b[0], b[1] + dy);
          ctx.stroke();
        }
      }
    };
    pass(shade, size * 0.06, 1);
    pass(white, -size * 0.04, 0.84);
    // Zierstreifen am Rumpf
    const stripe = [project(1.5, 0, -0.14), project(-1, 0, 0.02), project(-3.3, 0, 0.17)];
    ctx.strokeStyle = red;
    ctx.lineWidth = Math.max(0.7, size * 0.1);
    ctx.beginPath();
    ctx.moveTo(...stripe[0]);
    ctx.quadraticCurveTo(...stripe[1], ...stripe[2]);
    ctx.stroke();
    const canopy = [project(2.35, 0, 0.3), project(1.6, 0, 0.42), project(0.95, 0, 0.42)];
    ctx.strokeStyle = lit('#2f4f6d', p);
    ctx.lineWidth = Math.max(1.5, size * 0.36);
    ctx.beginPath();
    ctx.moveTo(...canopy[0]);
    ctx.quadraticCurveTo(...canopy[1], ...canopy[2]);
    ctx.stroke();
    // Spiegelung des Himmels in der Haube
    const shine = [project(2.2, 0, 0.42), project(1.75, 0, 0.53), project(1.3, 0, 0.54)];
    ctx.strokeStyle = lit('#a9d2ee', p, 0.9);
    ctx.lineWidth = Math.max(0.7, size * 0.1);
    ctx.beginPath();
    ctx.moveTo(...shine[0]);
    ctx.quadraticCurveTo(...shine[1], ...shine[2]);
    ctx.stroke();
  };

  const tail = () => {
    poly([project(-3.2, 0, 0.2), project(-3.75, 0, 1.35), project(-4.2, 0, 1.35), project(-4.15, 0, 0.1)], white, 1);
    poly([project(-3.98, 0, 0.12), project(-4, 0, 1.3), project(-4.2, 0, 1.3), project(-4.15, 0, 0.1)], soft, 0.3);
    poly([project(-3.52, 0, 0.8), project(-3.62, 0, 1.02), project(-4.19, 0, 1.02), project(-4.18, 0, 0.8)], red, 0.2);
    poly([project(-3.65, 1.35, 1.36), project(-3.55, 0, 1.36), project(-3.65, -1.35, 1.36), project(-4.05, -1.35, 1.36), project(-4.15, 0, 1.36), project(-4.05, 1.35, 1.36)], seenFromAbove ? white : shade, 1);
  };

  const parts: Array<[number, () => void]> = [
    [depthOf(0.3, 4.5, 0.3), () => wing(1)],
    [depthOf(0.3, -4.5, 0.3), () => wing(-1)],
    [0, fuselage],
    [depthOf(-3.9, 0, 0.8) * 0.5, tail],
  ];
  parts.sort((a, b) => b[0] - a[0]).forEach(([, draw]) => draw());
  ctx.restore();
}
