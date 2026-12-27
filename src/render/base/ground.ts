import type { RegionId } from '../../config/regions';
import { rnd, type Stage, type V2 } from './stage';

type Trees = 'leaf' | 'fir' | 'pine' | 'birch';
const TREES: Record<RegionId, readonly Trees[]> = {
  kueste: ['leaf', 'birch'], seen: ['pine', 'leaf', 'birch'], heide: ['birch', 'pine', 'leaf'], brandenburg: ['pine', 'pine', 'birch'],
  teuto: ['leaf', 'leaf', 'fir'], harz: ['fir', 'fir', 'leaf'], sachsen: ['pine', 'leaf', 'fir'], thueringen: ['fir', 'fir', 'leaf'], rhoen: ['leaf', 'fir'],
  eifel: ['leaf', 'fir'], bayerwald: ['fir', 'fir', 'fir', 'leaf'], alb: ['leaf', 'leaf', 'pine'], schwarzwald: ['fir', 'fir', 'leaf'], alpen: ['fir', 'leaf', 'fir'],
};
const GREENS: Record<Trees, readonly [string, string, string, string]> = {
  leaf: ['#2f5a37', '#437544', '#5f9450', '#8fbb62'],
  birch: ['#4c7a42', '#649350', '#84b060', '#b2d179'],
  pine: ['#2b523f', '#3d6b4c', '#598859', '#83a969'],
  fir: ['#1f4537', '#2d5a43', '#437551', '#6a9a60'],
};

/** Ein Baum aus vielen kleinen Laubballen: unten im Schatten, oben rechts im Licht */
function tree(s: Stage, x: number, z: number, h: number, kind: Trees, n: number): void {
  const { ctx } = s;
  const k = s.scale(z) * h;
  const [px, py] = s.at(x, 0, z);
  const tones = GREENS[kind].map((hex) => s.c(hex));
  s.cast([[x - h * 0.28, h * 0.25, z], [x + h * 0.28, h * 0.25, z], [x - h * 0.16, h * 0.95, z], [x + h * 0.16, h * 0.95, z]], 0.2);
  ctx.fillStyle = s.c(kind === 'birch' ? '#dfe2dc' : '#5b4a3a');
  ctx.beginPath();
  ctx.moveTo(px - k * 0.028, py);
  ctx.lineTo(px + k * 0.028, py);
  ctx.lineTo(px + k * 0.014, py - k * 0.5);
  ctx.lineTo(px - k * 0.014, py - k * 0.5);
  ctx.fill();
  if (kind === 'fir') {
    for (let row = 0; row < 11; row++) {
      const up = 0.1 + row * 0.08;
      const half = 0.25 * (1 - row / 11.5);
      for (const [tone, shift] of [[tones[0], -0.02], [tones[1 + (row % 2)], 0.02], [tones[3], 0.09]] as const) {
        const w = tone === tones[3] ? half * 0.45 : half;
        ctx.fillStyle = tone;
        ctx.beginPath();
        ctx.moveTo(px + (shift - w) * k, py - (up - 0.02 * rnd(n, row)) * k);
        ctx.quadraticCurveTo(px + shift * k, py - (up - 0.05) * k, px + (shift + w) * k, py - (up - 0.02 * rnd(n, row + 20)) * k);
        ctx.lineTo(px + shift * 0.5 * k, py - (up + 0.17) * k);
        ctx.fill();
      }
    }
    return;
  }
  const flat = kind === 'pine';
  const middle = flat ? 0.76 : 0.6;
  const [rx, ry] = flat ? [0.27, 0.19] : kind === 'birch' ? [0.22, 0.36] : [0.33, 0.35];
  for (let layer = 0; layer < 4; layer++) {
    ctx.fillStyle = tones[layer];
    ctx.beginPath();
    const many = [26, 30, 26, 18][layer];
    for (let i = 0; i < many; i++) {
      const a = rnd(n * 97 + i, layer) * Math.PI * 2;
      const r = Math.sqrt(rnd(n * 97 + i, layer + 10)) * (1 - layer * 0.1);
      const cx = Math.cos(a) * r * rx + layer * 0.022;
      const cy = middle + Math.sin(a) * r * ry + layer * 0.03;
      const size = k * (0.085 - layer * 0.016) * (0.7 + 0.6 * rnd(n * 97 + i, layer + 20));
      ctx.moveTo(px + cx * k + size, py - cy * k);
      ctx.ellipse(px + cx * k, py - cy * k, size, size * 0.86, 0, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

/** Baumreihe und Hecke hinter den Gebäuden. Sie trennt den Platz von der weiten Landschaft. */
export function drawTreeline(s: Stage, region: RegionId, hangar: { x: number; z: number }): void {
  const kinds = TREES[region];
  const { ctx, eye } = s;
  const reach = (z: number) => (eye.width / 2 / eye.focal) * z + 8;
  const hedge = (z: number, h: number, tones: readonly string[]) => {
    tones.forEach((tone, layer) => {
      ctx.fillStyle = s.c(tone);
      ctx.beginPath();
      for (let x = -reach(z); x < reach(z); x += 0.75) {
        const n = Math.round(x / 0.75);
        const up = h * (0.65 + 0.5 * rnd(n, layer + 40)) + layer * 0.2;
        const [px, py] = s.at(x + layer * 0.15, up * (layer ? 0.75 : 0.5), z);
        const r = s.scale(z) * h * (layer ? 0.33 : 0.62) * (0.7 + 0.6 * rnd(n, layer + 50));
        ctx.moveTo(px + r, py);
        ctx.ellipse(px, py, r, r * 0.85, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    });
  };
  hedge(92, 3.4, ['#3b6644', '#5b8a55', '#86ae66']);
  for (let i = 0; i < 26; i++) {
    const z = 88 - (i % 5) * 4;
    const x = -reach(z) + (reach(z) * 2 * (i + rnd(i, 1) * 0.8)) / 26;
    // Über der Halle bleibt der Blick in die Ferne frei.
    if (rnd(i, 2) < 0.2 || Math.abs(x / z - hangar.x / hangar.z) < 0.16) continue;
    tree(s, x, z, 6 + 5 * rnd(i, 3), kinds[Math.floor(rnd(i, 4) * kinds.length)], i);
  }
  hedge(64, 1.5, ['#37613f', '#55844d', '#83ad5f']);
}

export const drawTree = (s: Stage, region: RegionId, x: number, z: number, h: number, n: number) => tree(s, x, z, h, TREES[region][0], n);

/** Wiese mit Gänseblümchen. Zwischen `near` und `far` liegt die Start- und Landebahn. */
export function drawGrass(s: Stage, runway: { near: number; far: number }): void {
  const { ctx, eye } = s;
  const { width, height, horizon } = eye;
  const row = (z: number) => s.at(0, 0, z)[1];
  const g = ctx.createLinearGradient(0, horizon, 0, height);
  g.addColorStop(0, s.c('#a9c987'));
  g.addColorStop(0.22, s.c('#8fbb63'));
  g.addColorStop(0.55, s.c('#73a64c'));
  g.addColorStop(1, s.c('#4f8138'));
  ctx.fillStyle = g;
  // Seitlich über den Schirm hinaus, die Fahrt beim Start zeigt auch die Ränder.
  ctx.fillRect(-width, row(150), width * 3, height - row(150));

  // Mähstreifen der weiten Wiese laufen auf den Horizont zu.
  for (let i = -30; i < 30; i += 2) {
    s.fill(s.c('#c9e39a', 0.2), [i * 3.4, 0, 150], [(i + 1) * 3.4, 0, 150], [(i + 1) * 3.4, 0, runway.far], [i * 3.4, 0, runway.far]);
  }
  // Die Bahn liegt quer vor uns, in Flugrichtung gemäht.
  const wide = 90;
  s.fill(s.shade([0, 0, runway.far], [0, 0, runway.near], s.c('#b5da7c'), s.c('#8fc25a')), [-wide, 0, runway.far], [wide, 0, runway.far], [wide, 0, runway.near], [-wide, 0, runway.near]);
  const bands = 7;
  for (let i = 0; i < bands; i += 2) {
    const z = (t: number) => runway.near + ((runway.far - runway.near) * t) / bands;
    s.fill(s.c('#dcf3a8', 0.34), [-wide, 0, z(i + 1)], [wide, 0, z(i + 1)], [wide, 0, z(i)], [-wide, 0, z(i)]);
  }
  for (const z of [runway.near, runway.far]) {
    for (let x = -40; x < 60; x += 5) {
      s.fill(s.c('#4e7d35', 0.4), [x, 0, z - 0.12], [x + 1.7, 0, z - 0.12], [x + 1.7, 0, z - 0.28], [x, 0, z - 0.28]);
      s.fill(s.c('#ffffff'), [x, 0, z + 0.2], [x + 1.7, 0, z + 0.2], [x + 1.7, 0, z - 0.13], [x, 0, z - 0.13]);
    }
  }

  // Halme und Flecken, nach vorn hin größer
  const palette = ['#5f9440', '#89bb57', '#a9d06f', '#477a34'].map((hex) => s.c(hex, 0.55));
  palette.forEach((tone, layer) => {
    ctx.strokeStyle = tone;
    for (let deep = 0; deep < 5; deep++) {
      ctx.beginPath();
      for (let i = 0; i < 330; i++) {
        const n = i + deep * 1000 + layer * 10000;
        const t = (deep + rnd(n, 60)) / 5;
        const y = row(48) + (height - row(48)) * t * t;
        const z = (eye.level * eye.focal) / (y - horizon);
        const smooth = z > runway.near && z < runway.far;
        const len = s.scale(z) * (smooth ? 0.05 : 0.16) * (0.5 + rnd(n, 61));
        const x = rnd(n, 62) * width;
        ctx.moveTo(x, y);
        ctx.lineTo(x + len * (rnd(n, 63) - 0.4), y - len);
      }
      ctx.lineWidth = 0.6 + deep * 0.28;
      ctx.stroke();
    }
  });
  const flowers: ReadonlyArray<readonly [string, number]> = [['#ffffff', 150], ['#ffe27a', 90], ['#f3b4c6', 40]];
  flowers.forEach(([hex, many], kind) => {
    ctx.fillStyle = s.c(hex, 0.92);
    ctx.beginPath();
    for (let i = 0; i < many; i++) {
      const n = i + kind * 500;
      // Blumen wachsen in Gruppen, nicht auf der Bahn.
      const group = Math.floor(rnd(n, 70) * 14);
      const z = rnd(group, 71) < 0.55 ? 8 + rnd(n, 72) * 6.6 : 27 + rnd(n, 72) * 14;
      const half = (eye.width / 2 / eye.focal) * z;
      const x = (rnd(group, 73) * 2 - 1) * half * 1.05 + (rnd(n, 74) - 0.5) * half * 0.36;
      const [px, py] = s.at(x, 0.06, z);
      const r = Math.max(0.6, s.scale(z) * 0.032);
      ctx.moveTo(px + r, py);
      ctx.ellipse(px, py, r, r * 0.7, 0, 0, Math.PI * 2);
    }
    ctx.fill();
  });
}

/** Sandiger Weg zwischen zwei Orten */
export function drawPath(s: Stage, points: ReadonlyArray<readonly [x: number, z: number, half: number]>): void {
  const { ctx } = s;
  const side = (k: 1 | -1, extra: number): V2[] => points.map(([x, z, half]) => s.at(x + k * (half + extra), 0, z));
  for (const [extra, fill] of [[0.35, s.c('#93b566', 0.8)], [0, s.c('#d9cba0')], [-0.45, s.c('#e9dfbb', 0.7)]] as const) {
    const [left, right] = [side(-1, extra), side(1, extra).reverse()];
    const curve = (list: readonly V2[], first: boolean) => {
      if (first) ctx.moveTo(...list[0]);
      else ctx.lineTo(...list[0]);
      for (let i = 1; i < list.length - 1; i++) {
        const next = list[i + 1];
        const end: V2 = i === list.length - 2 ? next : [(list[i][0] + next[0]) / 2, (list[i][1] + next[1]) / 2];
        ctx.quadraticCurveTo(...list[i], ...end);
      }
    };
    ctx.beginPath();
    curve(left, true);
    curve(right, false);
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

/** Hohes Gras und Mohn ganz vorn an den Rändern. Es wiegt sich im Wind und rahmt das Bild. */
export function drawForeground(s: Stage, clock: number): void {
  const { ctx, eye } = s;
  const { width, height } = eye;
  const unit = Math.min(height / 720, width / 900) + 0.12;
  for (const side of [0, 1]) {
    for (let i = 0; i < 46; i++) {
      const n = i + side * 200;
      const out = rnd(n, 80) ** 1.6;
      const x = side ? width - out * width * 0.24 : out * width * 0.24;
      const h = unit * (34 + 72 * rnd(n, 81)) * (1 - out * 0.65);
      const sway = Math.sin(clock * 1.3 + x * 0.012 + rnd(n, 82)) * 5 * unit + (rnd(n, 83) - 0.5) * 26 * unit;
      const tone = ['#335f2c', '#477a35', '#5f9440', '#86b354'][Math.floor(rnd(n, 84) * 4)];
      ctx.fillStyle = s.c(tone);
      ctx.beginPath();
      ctx.moveTo(x - 3 * unit, height + 4);
      ctx.quadraticCurveTo(x + sway * 0.2, height - h * 0.6, x + sway, height - h);
      ctx.quadraticCurveTo(x + sway * 0.4 + 3 * unit, height - h * 0.5, x + 3.4 * unit, height + 4);
      ctx.fill();
      if (i % 6 === 0) {
        const r = unit * 6.5;
        const [fx, fy] = [x + sway, height - h - r * 0.4];
        ctx.fillStyle = s.c('#d8402c');
        ctx.beginPath();
        ctx.ellipse(fx - r * 0.5, fy, r * 0.75, r * 0.7, 0, 0, Math.PI * 2);
        ctx.ellipse(fx + r * 0.5, fy, r * 0.75, r * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = s.c('#f2674a');
        ctx.beginPath();
        ctx.ellipse(fx, fy + r * 0.25, r * 0.8, r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = s.c('#2b1a1c');
        ctx.beginPath();
        ctx.arc(fx, fy, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
