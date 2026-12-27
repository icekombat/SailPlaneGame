import type { Palette } from './palette';
import { lit } from './palette';
import { CLUB_LOOK, type Look } from './shape';

type V3 = readonly [number, number, number];
type P2 = [number, number];

/** Blick leicht von hinten oben, damit man die Flächen sieht. */
export const AZIMUTH = 0.42;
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
export function drawGlider(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, pose: GliderPose, p: Palette, look: Look = CLUB_LOOK): void {
  const { half, stretch, colors } = look;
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
  const body = lit(colors.body, p);
  const bodyBelow = lit(colors.bodyBelow, p);
  const accent = lit(colors.accent, p);
  const tip = lit(colors.tip, p);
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

  const top = lit(seenFromAbove ? colors.wing : colors.wingBelow, p);
  const rear = lit(seenFromAbove ? colors.wingBack : colors.wingBelowBack, p);
  /** Vorder- und Hinterkante der Fläche an dieser Stelle der Halbspannweite */
  const chordAt = (t: number): [number, number] => {
    const { ribs } = look;
    const i = Math.max(1, ribs.findIndex((rib) => rib[0] >= t));
    const [a, b] = [ribs[i - 1], ribs[i]];
    const k = (t - a[0]) / (b[0] - a[0]);
    return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  };

  const wing = (side: 1 | -1) => {
    // Lange Flächen biegen sich weiter durch.
    const z = (t: number) => 0.28 + t * t * (0.55 + pose.flex) * (half / 9);
    const at = (a: number, t: number, up = 0) => project(a + look.forward * t, side * t * half, z(t) + up);
    /** Punkt zwischen Vorderkante (0) und Hinterkante (1) */
    const on = (t: number, depth: number, up = 0) => {
      const [front, back] = chordAt(t);
      return at(front + (back - front) * depth, t, up);
    };
    const ribs = look.ribs;
    const outline = (list: Look['ribs'], from: (rib: Look['ribs'][number]) => number) =>
      [...list.map((rib) => at(from(rib), rib[0])), ...[...list].reverse().map((rib) => at(rib[2], rib[0]))];
    poly(outline(ribs, (rib) => rib[1]), top, 1.1);
    // Hinter der dicksten Stelle fällt das Profil ab, das gibt der Fläche Tiefe.
    const inner = ribs.filter((rib) => rib[0] < 0.95);
    poly(outline(inner, (rib) => rib[2] + (rib[1] - rib[2]) * (look.round ? 0.66 : 0.4)), rear, 0.3);
    const outer = ribs.filter((rib) => rib[0] >= 0.88);
    poly(outline(outer, (rib) => rib[1]), tip, 1.1);
    if (look.winglets) {
      const [front, back] = chordAt(1);
      poly([at(front, 1), at(back + 0.05, 1, 0.55), at(back - 0.08, 1, 0.55), at(back, 1)], top, 0.8);
    }
    // Querruder, Klappenkasten und Flächenstoß
    seam([on(0.52, 0.8), on(0.88, 0.8)]);
    seam([on(0.52, 0.8), on(0.52, 1)]);
    seam([on(0.245, 0.5), on(0.445, 0.48)]);
    if (pose.brakes > 0.05) {
      const up = 0.6 * pose.brakes;
      poly([on(0.245, 0.54), on(0.445, 0.54), on(0.445, 0.54, up), on(0.245, 0.54, up)], red, 1);
    }
  };

  const fuselage = () => {
    const stations: V3[] = [[3.1, 0, 0.08], [2.6, 0.02, 0.27], [1.7, 0.05, 0.43], [0.6, 0.05, 0.45], [-0.6, 0.06, 0.28], [-2, 0.1, 0.17], [-3.9, 0.16, 0.11]];
    const along = (a: number, c: number) => project(a * stretch, 0, c);
    const pass = (color: string, dy: number, thick: number) => {
      ctx.strokeStyle = color;
      for (let i = 1; i < stations.length; i++) {
        // Abgestufte Linien mit runden Enden ergeben einen glatten Rumpf.
        for (let k = 0; k < 4; k++) {
          const s = (t: number, j: 0 | 1 | 2) => stations[i - 1][j] + (stations[i][j] - stations[i - 1][j]) * t;
          const a = along(s(k / 4, 0), s(k / 4, 1));
          const b = along(s((k + 1) / 4, 0), s((k + 1) / 4, 1));
          ctx.lineWidth = Math.max(1.3, 2 * s((k + 0.5) / 4, 2) * size * thick);
          ctx.beginPath();
          ctx.moveTo(a[0], a[1] + dy);
          ctx.lineTo(b[0], b[1] + dy);
          ctx.stroke();
        }
      }
    };
    pass(bodyBelow, size * 0.06, 1);
    pass(body, -size * 0.04, 0.84);
    // Zierstreifen am Rumpf
    const stripe = [along(1.5, -0.14), along(-1, 0.02), along(-3.3, 0.17)];
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(0.7, size * 0.1);
    ctx.beginPath();
    ctx.moveTo(...stripe[0]);
    ctx.quadraticCurveTo(...stripe[1], ...stripe[2]);
    ctx.stroke();
    if (look.cockpit === 'open') return openCockpit(along);
    // Beim Doppelsitzer reicht die Haube bis über die Fläche.
    const end = look.cockpit === 'double' ? 0.15 : 0.95;
    const canopy = [along(2.35, 0.3), along(look.cockpit === 'double' ? 1.3 : 1.6, 0.42), along(end, 0.42)];
    ctx.strokeStyle = lit('#2f4f6d', p);
    ctx.lineWidth = Math.max(1.5, size * 0.36);
    ctx.beginPath();
    ctx.moveTo(...canopy[0]);
    ctx.quadraticCurveTo(...canopy[1], ...canopy[2]);
    ctx.stroke();
    // Spiegelung des Himmels in der Haube
    const shine = [along(2.2, 0.42), along((3.5 + end - 0.95) / 2, 0.53), along(end + 0.35, 0.54)];
    ctx.strokeStyle = lit('#a9d2ee', p, 0.9);
    ctx.lineWidth = Math.max(0.7, size * 0.1);
    ctx.beginPath();
    ctx.moveTo(...shine[0]);
    ctx.quadraticCurveTo(...shine[1], ...shine[2]);
    ctx.stroke();
  };

  /** Kopf im Fahrtwind hinter einer kleinen Scheibe */
  const openCockpit = (along: (a: number, c: number) => P2) => {
    const dot = ([dx, dy]: P2, radius: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(dx, dy, radius * size, 0, Math.PI * 2);
      ctx.fill();
    };
    dot(along(1.35, 0.42), 0.3, lit('#5a3a20', p));
    dot(along(1.3, 0.78), 0.24, lit('#7a4a2a', p));
    dot(along(1.42, 0.74), 0.15, lit('#f0c9a0', p));
    poly([along(1.85, 0.4), along(1.72, 0.4), along(1.62, 0.78), along(1.7, 0.78)], lit('#a9d2ee', p, 0.8), 0.4);
  };

  const tail = () => {
    const at = (a: number, b: number, c: number) => project(a * stretch, b, c);
    if (look.tail === 'cross') return lowTail(at);
    poly([at(-3.2, 0, 0.2), at(-3.75, 0, 1.35), at(-4.2, 0, 1.35), at(-4.15, 0, 0.1)], body, 1);
    poly([at(-3.98, 0, 0.12), at(-4, 0, 1.3), at(-4.2, 0, 1.3), at(-4.15, 0, 0.1)], lit(colors.wingBack, p), 0.3);
    poly([at(-3.52, 0, 0.8), at(-3.62, 0, 1.02), at(-4.19, 0, 1.02), at(-4.18, 0, 0.8)], accent, 0.2);
    poly([at(-3.65, 1.35, 1.36), at(-3.55, 0, 1.36), at(-3.65, -1.35, 1.36), at(-4.05, -1.35, 1.36), at(-4.15, 0, 1.36), at(-4.05, 1.35, 1.36)], top, 1);
  };

  /** Höhenleitwerk am Rumpf, davor und darüber das Seitenleitwerk */
  const lowTail = (at: (a: number, b: number, c: number) => P2) => {
    const elevator = () => {
      poly([at(-3.5, 1.35, 0.3), at(-3.3, 1, 0.3), at(-3.2, 0, 0.28), at(-3.3, -1, 0.3), at(-3.5, -1.35, 0.3), at(-3.95, -1.35, 0.3), at(-4.15, 0, 0.28), at(-3.95, 1.35, 0.3)], top, 1);
      poly([at(-3.8, 1.35, 0.3), at(-3.8, -1.35, 0.3), at(-3.95, -1.35, 0.3), at(-4.15, 0, 0.28), at(-3.95, 1.35, 0.3)], rear, 0.3);
    };
    const fin = () => {
      const edge = look.round
        ? [at(-3, 0, 0.2), at(-3.35, 0, 0.75), at(-3.65, 0, 1.12), at(-3.95, 0, 1.2), at(-4.25, 0, 1.05), at(-4.4, 0, 0.6), at(-4.25, 0, 0.1)]
        : [at(-3.1, 0, 0.2), at(-3.7, 0, 1.25), at(-4.2, 0, 1.25), at(-4.2, 0, 0.1)];
      poly(edge, body, 1);
      poly(look.round ? [at(-3.8, 0, 0.12), at(-3.85, 0, 1.15), ...edge.slice(3)] : [at(-3.95, 0, 0.12), at(-3.97, 0, 1.2), ...edge.slice(2)], look.round ? rear : lit(colors.wingBack, p), 0.3);
      poly([at(-3.6, 0, 0.72), at(-3.72, 0, 0.92), at(-4.2, 0, 0.92), at(-4.2, 0, 0.72)], accent, 0.2);
    };
    for (const part of seenFromAbove ? [elevator, fin] : [fin, elevator]) part();
  };

  const parts: Array<[number, () => void]> = [
    [depthOf(0.3, half / 2, 0.3), () => wing(1)],
    [depthOf(0.3, -half / 2, 0.3), () => wing(-1)],
    [0, fuselage],
    [depthOf(-3.9, 0, 0.8) * 0.5, tail],
  ];
  parts.sort((a, b) => b[0] - a[0]).forEach(([, draw]) => draw());
  ctx.restore();
}
