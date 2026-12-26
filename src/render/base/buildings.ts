import { drawGlider } from '../glider';
import type { Look } from '../shape';
import { box, rnd, type Stage, type V2, type V3 } from './stage';

/** Halle mit Tonnendach. Das Tor steht offen, drinnen stehen die Flugzeuge. */
export function drawHangar(s: Stage, x: number, z: number, looks: readonly Look[]): void {
  const { ctx } = s;
  const [half, wall, top, deep] = [11.5, 4.3, 8.1, 20];
  const [x0, x1] = [x - half, x + half];
  const arch = (at: number, inset = 0, lift = 0): V3[] => Array.from({ length: 25 }, (_, i) => {
    const a = Math.PI * (1 - i / 24);
    return [x + Math.cos(a) * (half - inset), wall + lift + Math.sin(a) * (top - wall - inset * 0.6), at];
  });
  s.cast([...box(x0, x1, wall, z, z + deep), [x - 5, top, z], [x + 5, top, z], [x + 5, top, z + deep]], 0.3);

  // Dach und Seitenwand laufen nach hinten.
  const front = arch(z);
  const back = arch(z + deep);
  for (let i = 0; i < 24; i++) {
    const light = Math.min(1, Math.max(0, i / 24));
    s.fill(s.c(light > 0.55 ? '#a9bac5' : light > 0.3 ? '#8b9eab' : '#6c808e'), front[i], front[i + 1], back[i + 1], back[i]);
  }
  // Giebelwand aus hellem Trapezblech
  const gable: V3[] = [[x0, 0, z], ...front, [x1, 0, z]];
  s.fill(s.shade([x0, 0, z], [x1, top, z], s.c('#c3ced4'), s.c('#f2f4f1')), ...gable);
  ctx.save();
  s.path(gable.map((v) => s.at(...v)));
  ctx.clip();
  for (let i = 0; i <= 58; i++) {
    const at = x0 + (i * half * 2) / 58;
    s.line(s.c('#8a9ba6', 0.28), 0.06, [at, 0, z], [at, top, z]);
  }
  ctx.restore();
  s.wall(s.c('#7d8d92'), x0, x1, 0, 0.45, z);

  interior(s, x, z, looks);

  // Schiebetore, nach beiden Seiten aufgezogen
  const [open, high] = [7.7, 4.15];
  for (const k of [-1, 1]) {
    const [a, b] = k < 0 ? [x0 + 0.25, x - open] : [x + open, x1 - 0.25];
    s.wall(s.shade([a, 0, z], [b, high, z], s.c('#3f7096'), s.c('#6d9dbd')), a, b, 0, high, z - 0.25);
    for (let i = 1; i < 6; i++) s.line(s.c('#2c5675', 0.7), 0.05, [a + ((b - a) * i) / 6, 0, z - 0.25], [a + ((b - a) * i) / 6, high, z - 0.25]);
    s.line(s.c('#2c5675'), 0.12, [a, 0, z - 0.25], [b, high, z - 0.25]);
    s.line(s.c('#a7cbe0', 0.8), 0.08, [a, high, z - 0.25], [b, high, z - 0.25]);
  }
  s.wall(s.c('#51636e'), x0 + 0.2, x1 - 0.2, high, high + 0.3, z - 0.3);

  // Dachkante im Licht und das Vereinszeichen im Giebel
  ctx.lineJoin = 'round';
  s.line(s.c('#4c5e69'), 0.34, ...front);
  s.line(s.rim(0.75), 0.13, ...arch(z, 0, 0.12).slice(11));
  const [cx, cy] = s.at(x, 6.15, z);
  const k = s.scale(z);
  ctx.fillStyle = s.c('#fdfdf8');
  ctx.beginPath();
  ctx.arc(cx, cy, k * 1.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = s.c('#d9502c');
  ctx.lineWidth = k * 0.17;
  ctx.stroke();
  ctx.strokeStyle = s.c('#24506f');
  ctx.lineCap = 'round';
  // Möwe wie auf dem Segelflugabzeichen
  ctx.lineWidth = k * 0.17;
  ctx.beginPath();
  ctx.moveTo(cx - k * 0.75, cy - k * 0.1);
  ctx.quadraticCurveTo(cx - k * 0.35, cy - k * 0.5, cx, cy + k * 0.16);
  ctx.quadraticCurveTo(cx + k * 0.35, cy - k * 0.5, cx + k * 0.75, cy - k * 0.1);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

function interior(s: Stage, x: number, z: number, looks: readonly Look[]): void {
  const { ctx } = s;
  const [half, high, deep] = [7.7, 4.15, 17];
  const [zi, zb] = [z, z + deep];
  const warm = 0.35 + 0.65 * s.dusk;
  ctx.save();
  s.path([[x - half, 0, zi], [x + half, 0, zi], [x + half, high, zi], [x - half, high, zi]].map((v) => s.at(...(v as [number, number, number]))));
  ctx.clip();
  s.wall(s.c('#1f2f3a'), x - half, x + half, 0, high, zi);
  s.fill(s.shade([x, 0, zi], [x, 0, zb], s.c('#b7ab8e'), s.c('#5b574d')), [x - half, 0, zi], [x + half, 0, zi], [x + half, 0, zb], [x - half, 0, zb]);
  s.wall(s.c('#46525a'), x - half, x + half, 0, high + 2, zb);
  for (const k of [-1, 1]) s.fill(s.shade([x + k * half, 0, zi], [x + k * half, 0, zb], s.c('#33434d'), s.c('#4c5a62')), [x + k * half, 0, zi], [x + k * half, 0, zb], [x + k * half, high + 2, zb], [x + k * half, high + 2, zi]);
  for (let i = 0; i < 6; i++) {
    const at = zi + 1 + i * 3;
    s.line(s.c('#74858f', 0.8), 0.14, [x - half, high - 0.35, at], [x + half, high - 0.35, at]);
  }
  for (const [lx, lz] of [[-4, 5], [0.6, 5], [5, 5], [-3, 12], [3.4, 12]] as const) {
    const at = s.at(x + lx, high - 0.55, zi + lz);
    s.glow(at, s.scale(zi + lz) * 5, '255,205,130', 0.34 * warm);
    ctx.fillStyle = '#fff2cc';
    ctx.beginPath();
    ctx.ellipse(at[0], at[1], s.scale(zi + lz) * 0.34, s.scale(zi + lz) * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hinten zuerst, damit die Flugzeuge sich richtig überdecken
  const places: ReadonlyArray<readonly [number, number, number]> = [[3.2, 12, 0.25], [-3.6, 9, -0.2], [2.6, 4.4, 0.12]];
  places.forEach(([gx, gz, heading], i) => {
    const look = looks[i % looks.length];
    const size = s.scale(zi + gz) * 0.92;
    const [px, py] = s.at(x + gx, 0.62, zi + gz);
    s.contact(x + gx, zi + gz, 3.4, 0.7, 0.5);
    drawGlider(ctx, px, py, size, { heading, pitch: 0, bank: 0.03, brakes: 0, flex: -0.45 }, s.p, look);
  });
  const g = s.shade([x, high, zi], [x, 0, zi], 'rgba(12,24,34,0.5)', 'rgba(12,24,34,0)');
  s.wall(g, x - half, x + half, 0, high, zi);
  ctx.restore();
}

/** Vereinsheim mit Ziegeldach, Terrasse und Schultafel. Hier wohnt die Flugschule. */
export function drawClubhouse(s: Stage, x: number, z: number): { lamps: V2[] } {
  const { ctx } = s;
  const [w, deep, wall, ridge] = [11, 7.5, 2.9, 6.6];
  const [x0, x1, zm] = [x, x + w, z + deep / 2];
  s.cast([...box(x0, x1, wall, z, z + deep), [x0, ridge, zm], [x1, ridge, zm]], 0.3);
  // Giebelseite schaut zur Mitte des Platzes
  const gable: V3[] = [[x1, 0, z], [x1, 0, z + deep], [x1, wall, z + deep], [x1, ridge, zm], [x1, wall, z]];
  s.fill(s.shade([x1, 0, z], [x1, 0, z + deep], s.c('#f3e3c2'), s.c('#fff3d8')), ...gable);
  s.fill(s.c('#b98955'), [x1, wall, z], [x1, ridge, zm], [x1, wall, z + deep]);
  for (let i = 1; i < 7; i++) {
    const at = z + (deep * i) / 7;
    s.line(s.c('#8a6239', 0.6), 0.07, [x1, wall, at], [x1, wall + (ridge - wall) * (1 - Math.abs(at - zm) / (deep / 2)), at]);
  }
  // Vorderwand: unten Putz, Balken aus Holz
  s.wall(s.shade([x0, 0, z], [x1, 0, z], s.c('#e2d2b0'), s.c('#f6e8c8')), x0, x1, 0, wall, z);
  s.wall(s.c('#8c7a68'), x0, x1, 0, 0.35, z);
  const window = (a: number, b: number, y0: number, y1: number) => {
    s.wall(s.c('#7a5231'), a - 0.13, b + 0.13, y0 - 0.13, y1 + 0.13, z - 0.03);
    s.wall(s.shade([a, y1, z], [b, y0, z], s.c('#a8cfe6'), s.c('#4c7690')), a, b, y0, y1, z - 0.05);
    if (s.dusk > 0) s.wall(`rgba(255,206,120,${0.92 * s.dusk})`, a, b, y0, y1, z - 0.05);
    s.fill('rgba(255,255,255,0.28)', [a + 0.1, y0, z - 0.06], [a + 0.5, y0, z - 0.06], [a + 1.1, y1, z - 0.06], [a + 0.7, y1, z - 0.06]);
    s.line(s.c('#f8f1df'), 0.09, [(a + b) / 2, y0, z - 0.07], [(a + b) / 2, y1, z - 0.07]);
    s.line(s.c('#f8f1df'), 0.09, [a, (y0 + y1) / 2, z - 0.07], [b, (y0 + y1) / 2, z - 0.07]);
    // Blumenkasten
    s.wall(s.c('#7a5231'), a - 0.1, b + 0.1, y0 - 0.42, y0 - 0.16, z - 0.3);
    for (let i = 0; i < 9; i++) {
      const [px, py] = s.at(a + ((b - a) * i) / 8, y0 - 0.1 + 0.1 * rnd(i, 90), z - 0.3);
      ctx.fillStyle = s.c(['#d8402c', '#ffffff', '#f2a0b5', '#5f9440'][i % 4]);
      ctx.beginPath();
      ctx.arc(px, py, s.scale(z) * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  window(x0 + 0.9, x0 + 2.9, 1.05, 2.25);
  window(x0 + 3.9, x0 + 5.7, 1.05, 2.25);
  // Tür
  s.wall(s.c('#5d3b22'), x1 - 4.15, x1 - 2.75, 0, 2.35, z - 0.03);
  s.wall(s.c('#a5432d'), x1 - 4.02, x1 - 2.88, 0, 2.22, z - 0.05);
  s.wall(s.dusk > 0.1 ? 'rgba(255,214,140,0.95)' : s.c('#bcdcec'), x1 - 3.8, x1 - 3.1, 1.25, 2, z - 0.06);

  // Dach mit Ziegelreihen, überstehend
  const over = 0.7;
  const eaves: V3 = [x0 - over, wall - 0.28, z - over];
  const roof: V3[] = [eaves, [x1 + over * 0.8, wall - 0.28, z - over], [x1 + over * 0.8, ridge, zm], [x0 - over, ridge, zm]];
  s.fill(s.shade([x0, ridge, zm], [x1, wall, z], s.c('#a44a30'), s.c('#cf6a45')), ...roof);
  const up = (t: number): [number, number] => [wall - 0.28 + (ridge - wall + 0.28) * t, z - over + (deep / 2 + over) * t];
  for (let r = 0; r < 11; r++) {
    const [y, zr] = up(r / 11);
    s.line(s.c('#7f3421', 0.5), 0.07, [x0 - over, y, zr], [x1 + over * 0.8, y, zr]);
    const [y1, z1] = up((r + 1) / 11);
    for (let i = 0; i < 26; i++) {
      if (rnd(r * 40 + i, 91) > 0.3) continue;
      const a = x0 - over + ((w + over * 1.8) * (i + (r % 2) / 2)) / 26;
      s.fill(s.c(rnd(r * 40 + i, 92) > 0.5 ? '#e28a62' : '#8f3d27', 0.45), [a, y, zr], [a + 0.44, y, zr], [a + 0.44, y1, z1], [a, y1, z1]);
    }
  }
  s.line(s.c('#7a3a26'), 0.24, [x0 - over, ridge, zm], [x1 + over * 0.8, ridge, zm]);
  s.line(s.rim(0.65), 0.1, [x0, ridge + 0.12, zm], [x1 + over * 0.8, ridge + 0.12, zm]);
  s.line(s.c('#fff6e2'), 0.2, [x1 + over * 0.8, wall - 0.28, z - over], [x1 + over * 0.8, ridge, zm]);
  s.line(s.c('#f5ead0'), 0.17, eaves, [x1 + over * 0.8, wall - 0.28, z - over]);
  // Schornstein
  s.wall(s.c('#a85a42'), x0 + 2.4, x0 + 3.3, 5.6, 7.7, zm - 0.6);
  s.wall(s.c('#c97a5c'), x0 + 3, x0 + 3.3, 5.6, 7.7, zm - 0.6);
  s.wall(s.c('#e8dcc4'), x0 + 2.25, x0 + 3.45, 7.7, 7.95, zm - 0.6);

  // Terrasse
  const deck = z - 4.4;
  s.fill(s.shade([x0, 0.12, z], [x0, 0.12, deck], s.c('#b98a5a'), s.c('#d3a675')), [x0 - 0.2, 0.14, z], [x1 + 0.2, 0.14, z], [x1 + 0.2, 0.14, deck], [x0 - 0.2, 0.14, deck]);
  for (let i = 1; i < 8; i++) s.line(s.c('#8a6239', 0.55), 0.04, [x0 - 0.2, 0.14, deck + (i * 4.4) / 8], [x1 + 0.2, 0.14, deck + (i * 4.4) / 8]);
  s.wall(s.c('#8a6239'), x0 - 0.2, x1 + 0.2, 0, 0.14, deck);

  parasol(s, x0 + 2.2, z - 2.6, '#f2f0e6', '#e0702f');
  schoolBoard(s, x1 - 3.4, z - 3.3);
  // Lichterkette unter der Traufe
  const lamps: V2[] = Array.from({ length: 10 }, (_, i) => s.at(x0 - 0.4 + ((w + 0.8) * i) / 9, 2.5 - 0.22 * (i % 2), z - over));
  return { lamps };
}

function parasol(s: Stage, x: number, z: number, a: string, b: string): void {
  const { ctx } = s;
  const k = s.scale(z);
  s.contact(x, z, 2, 0.6, 0.4);
  const [px, py] = s.at(x, 0.14, z);
  // Bänke und Tisch
  ctx.fillStyle = s.c('#8f6238');
  ctx.fillRect(px - k * 1.15, py - k * 0.78, k * 2.3, k * 0.12);
  ctx.fillRect(px - k * 1.5, py - k * 0.42, k * 3, k * 0.09);
  ctx.fillRect(px - k * 0.9, py - k * 0.7, k * 0.1, k * 0.7);
  ctx.fillRect(px + k * 0.8, py - k * 0.7, k * 0.1, k * 0.7);
  ctx.fillStyle = s.c('#f0eee4');
  ctx.fillRect(px - k * 0.04, py - k * 2.9, k * 0.08, k * 2.9);
  const top = py - k * 3.05;
  const wide = k * 1.9;
  const parts = 6;
  for (let i = 0; i < parts; i++) {
    const [l, r] = [-1 + (2 * i) / parts, -1 + (2 * (i + 1)) / parts];
    ctx.fillStyle = s.c(i % 2 ? b : a);
    ctx.beginPath();
    ctx.moveTo(px, top - k * 0.55);
    ctx.quadraticCurveTo(px + l * wide * 0.72, top - k * 0.38, px + l * wide, top + k * 0.32);
    ctx.quadraticCurveTo(px + ((l + r) / 2) * wide, top + k * 0.2, px + r * wide, top + k * 0.32);
    ctx.quadraticCurveTo(px + r * wide * 0.72, top - k * 0.38, px, top - k * 0.55);
    ctx.fill();
  }
}

/** Schultafel auf der Terrasse: ein Flugzeug kurbelt unter der Wolke. */
function schoolBoard(s: Stage, x: number, z: number): void {
  const { ctx } = s;
  s.contact(x, z, 1.6, 0.4, 0.4);
  for (const k of [-1, 1]) s.line(s.c('#7a5231'), 0.12, [x + k * 0.95, 0.14, z], [x + k * 0.8, 2.6, z]);
  s.wall(s.c('#9a6a3e'), x - 1.5, x + 1.5, 0.85, 2.75, z - 0.02);
  s.wall(s.shade([x, 2.7, z], [x, 0.9, z], s.c('#2f5c4a'), s.c('#214637')), x - 1.38, x + 1.38, 0.97, 2.63, z - 0.04);
  const k = s.scale(z);
  const [px, py] = s.at(x, 1.8, z);
  ctx.strokeStyle = s.c('#f2f6ee', 0.95);
  ctx.lineWidth = Math.max(1, k * 0.06);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px - k * 0.95, py - k * 0.42);
  ctx.bezierCurveTo(px - k * 0.95, py - k * 0.8, px - k * 0.4, py - k * 0.85, px - k * 0.3, py - k * 0.55);
  ctx.bezierCurveTo(px - k * 0.05, py - k * 0.62, px + k * 0.05, py - k * 0.4, px - k * 0.1, py - k * 0.38);
  ctx.lineTo(px - k * 0.95, py - k * 0.4);
  for (const [dy, r] of [[0.02, 0.36], [0.28, 0.3], [0.52, 0.24]] as const) {
    ctx.moveTo(px - k * 0.5 + k * r, py + k * dy);
    ctx.ellipse(px - k * 0.5, py + k * dy, k * r, k * r * 0.3, 0, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.strokeStyle = s.c('#ffd36b');
  ctx.beginPath();
  ctx.moveTo(px + k * 0.3, py + k * 0.55);
  ctx.quadraticCurveTo(px + k * 0.7, py + k * 0.35, px + k * 1.05, py - k * 0.45);
  ctx.moveTo(px + k * 0.82, py - k * 0.3);
  ctx.lineTo(px + k * 1.05, py - k * 0.47);
  ctx.lineTo(px + k * 1.12, py - k * 0.18);
  ctx.stroke();
  ctx.lineCap = 'butt';
}
