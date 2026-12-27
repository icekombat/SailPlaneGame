import { box, type Stage } from './stage';

/** Kofferradio auf einem kleinen Gartentisch */
export function drawRadio(s: Stage, x: number, z: number): void {
  const { ctx } = s;
  s.cast([...box(x - 0.75, x + 0.75, 0.75, z - 0.2, z + 0.4), [x - 0.55, 1.55, z], [x + 0.55, 1.55, z]], 0.3);
  s.contact(x, z, 0.9, 0.3, 0.35);
  for (const k of [-1, 1]) s.line(s.c('#6d4a2b'), 0.09, [x + k * 0.6, 0, z], [x + k * 0.52, 0.75, z]);
  s.wall(s.c('#b98955'), x - 0.8, x + 0.8, 0.72, 0.84, z - 0.05);
  // Gehäuse, Lautsprecher, Skala und Antenne
  s.wall(s.c('#a5432d'), x - 0.6, x + 0.6, 0.84, 1.55, z - 0.08);
  s.wall(s.c('#f3e3c2'), x - 0.52, x + 0.52, 0.92, 1.47, z - 0.09);
  const k = s.scale(z);
  const [px, py] = s.at(x - 0.22, 1.2, z - 0.1);
  ctx.fillStyle = s.c('#5d3b22');
  ctx.beginPath();
  ctx.arc(px, py, k * 0.23, 0, Math.PI * 2);
  ctx.fill();
  s.wall(s.c('#ffd36b'), x + 0.08, x + 0.45, 1.25, 1.39, z - 0.1);
  s.wall(s.c('#2a3552'), x + 0.14, x + 0.22, 1.02, 1.1, z - 0.1);
  s.wall(s.c('#2a3552'), x + 0.32, x + 0.4, 1.02, 1.1, z - 0.1);
  s.line(s.c('#5d3b22'), 0.07, [x - 0.4, 1.55, z - 0.08], [x - 0.3, 1.75, z - 0.08], [x + 0.3, 1.75, z - 0.08], [x + 0.4, 1.55, z - 0.08]);
  s.line(s.c('#dfe6ea'), 0.035, [x + 0.45, 1.55, z], [x + 1, 2.35, z]);
}
