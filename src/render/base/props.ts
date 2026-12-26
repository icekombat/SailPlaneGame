import { GERMANY } from './germany-shape';
import { box, rnd, type Stage, type V2 } from './stage';

export interface Dress {
  shirt: string;
  trousers: string;
  hair: string;
  skin: string;
  hat?: string;
  headset?: boolean;
}

/** Mensch, etwa 1,75 m groß. `wave` hebt einen Arm, `point` streckt ihn zur Seite. */
export function drawPerson(s: Stage, x: number, z: number, dress: Dress, face: 1 | -1, pose: { wave?: number; point?: boolean } = {}): void {
  const { ctx } = s;
  s.cast([[x - 0.2, 0, z], [x + 0.2, 0, z], [x - 0.2, 1.6, z], [x + 0.2, 1.6, z]], 0.32);
  s.contact(x, z, 0.45, 0.16, 0.4);
  const [px, py] = s.at(x, 0, z);
  const k = s.scale(z);
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(k * face, k);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const limb = (color: string, wide: number, ...points: V2[]) => {
    ctx.strokeStyle = s.c(color);
    ctx.lineWidth = wide;
    ctx.beginPath();
    points.forEach(([a, b], i) => (i ? ctx.lineTo(a, -b) : ctx.moveTo(a, -b)));
    ctx.stroke();
  };
  const disc = (color: string, a: number, b: number, rx: number, ry = rx) => {
    ctx.fillStyle = s.c(color);
    ctx.beginPath();
    ctx.ellipse(a, -b, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  // Schuhe, Beine, hinterer Arm
  limb('#3b2f2a', 0.1, [-0.12, 0.05], [-0.03, 0.05]);
  limb('#3b2f2a', 0.1, [0.13, 0.05], [0.22, 0.05]);
  limb(dress.trousers, 0.17, [-0.05, 0.85], [-0.11, 0.45], [-0.12, 0.13]);
  limb(dress.trousers, 0.17, [0.06, 0.85], [0.12, 0.46], [0.13, 0.13]);
  limb(dress.skin, 0.085, [-0.17, 1.34], [-0.27, 1.08], [-0.2, 0.84]);
  limb(dress.shirt, 0.12, [-0.15, 1.36], [-0.24, 1.14]);
  // Oberkörper mit heller Sonnenseite
  ctx.fillStyle = s.c(dress.shirt);
  ctx.beginPath();
  ctx.moveTo(-0.17, -0.82);
  ctx.quadraticCurveTo(-0.23, -1.2, -0.2, -1.4);
  ctx.quadraticCurveTo(0, -1.52, 0.2, -1.4);
  ctx.quadraticCurveTo(0.21, -1.15, 0.17, -0.82);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath();
  ctx.ellipse(face * 0.11, -1.17, 0.07, 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  // Vorderer Arm
  const arm: V2[] = pose.wave !== undefined
    ? [[0.18, 1.37], [0.4, 1.52], [0.42 + 0.13 * pose.wave, 1.86]]
    : pose.point ? [[0.18, 1.36], [0.42, 1.26], [0.68, 1.33]] : [[0.18, 1.36], [0.28, 1.1], [0.16, 0.92]];
  limb(dress.skin, 0.085, ...arm);
  limb(dress.shirt, 0.125, arm[0], [arm[0][0] + (arm[1][0] - arm[0][0]) * 0.8, arm[0][1] + (arm[1][1] - arm[0][1]) * 0.8]);
  disc(dress.skin, arm[2][0], arm[2][1], 0.06);
  // Kopf
  limb(dress.skin, 0.1, [0.01, 1.42], [0.02, 1.52]);
  disc(dress.hair, -0.02, 1.68, 0.14, 0.145);
  disc(dress.skin, 0.035, 1.64, 0.115, 0.13);
  ctx.fillStyle = s.c(dress.hair);
  ctx.beginPath();
  ctx.ellipse(0, -1.735, 0.135, 0.085, -0.25, 0, Math.PI * 2);
  ctx.fill();
  if (dress.hat) {
    // Breiter Hut gegen die Sonne, wie ihn am Platz fast alle tragen
    disc(dress.hat, 0.01, 1.75, 0.27, 0.05);
    ctx.beginPath();
    ctx.ellipse(0, -1.77, 0.15, 0.13, 0, Math.PI, 0);
    ctx.fill();
  }
  if (dress.headset) {
    ctx.strokeStyle = s.c('#20262d');
    ctx.lineWidth = 0.045;
    ctx.beginPath();
    ctx.arc(0, -1.66, 0.165, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    disc('#20262d', -0.03, 1.64, 0.065, 0.085);
    disc('#ff8a3d', -0.03, 1.64, 0.03, 0.045);
  }
  ctx.restore();
}

/** Tafel am Start mit der Aufgabe des Tages */
export function drawTaskBoard(s: Stage, x: number, z: number): void {
  const { ctx } = s;
  s.cast([[x - 1.3, 0.8, z], [x + 1.3, 0.8, z], [x - 1.3, 2.5, z], [x + 1.3, 2.5, z], [x - 1.1, 0, z], [x + 1.1, 0, z]], 0.26);
  for (const k of [-1, 1]) {
    s.line(s.c('#7d5633'), 0.12, [x + k * 1.12, 0, z], [x + k * 1.12, 2.75, z]);
    s.line(s.c('#b98955'), 0.04, [x + k * 1.12 + 0.04, 0, z], [x + k * 1.12 + 0.04, 2.75, z]);
  }
  s.wall(s.c('#8f6238'), x - 1.35, x + 1.35, 0.72, 2.58, z - 0.02);
  s.wall(s.shade([x, 2.5, z], [x, 0.8, z], s.c('#fffdf4'), s.c('#ece6d2')), x - 1.25, x + 1.25, 0.82, 2.48, z - 0.03);
  s.wall(s.c('#e8662d'), x - 1.25, x + 1.25, 2.12, 2.48, z - 0.04);
  // Kleines Dach
  s.fill(s.c('#a44a30'), [x - 1.55, 2.62, z - 0.1], [x + 1.55, 2.62, z - 0.1], [x + 1.4, 2.95, z + 0.1], [x - 1.4, 2.95, z + 0.1]);
  s.line(s.rim(0.7), 0.04, [x - 1.4, 2.96, z + 0.1], [x + 1.4, 2.96, z + 0.1]);
  const k = s.scale(z);
  const [px, py] = s.at(x, 1.5, z);
  // Kurs über drei Wendepunkte
  const course: V2[] = [[-0.95, 0.42], [-0.35, -0.2], [0.25, 0.22], [0.92, -0.32]];
  ctx.strokeStyle = s.c('#2f6fa3');
  ctx.lineWidth = Math.max(1, k * 0.055);
  ctx.setLineDash([k * 0.14, k * 0.09]);
  ctx.beginPath();
  course.forEach(([a, b], i) => (i ? ctx.lineTo(px + a * k, py + b * k) : ctx.moveTo(px + a * k, py + b * k)));
  ctx.stroke();
  ctx.setLineDash([]);
  course.forEach(([a, b], i) => {
    ctx.fillStyle = s.c(i === 3 ? '#d9402c' : '#24506f');
    ctx.beginPath();
    ctx.arc(px + a * k, py + b * k, k * (i === 3 ? 0.12 : 0.085), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = s.c('#ffffff');
  for (const [a, w] of [[-1.1, 1.1], [0.55, 0.5]] as const) ctx.fillRect(px + a * k, py - k * 0.85, k * w, k * 0.1);
}

/** Zeichentisch mit großer Karte */
export function drawMapTable(s: Stage, x: number, z: number): void {
  const { ctx } = s;
  const [half, high, deep] = [1.7, 0.86, 1.7];
  s.cast([...box(x - half, x + half, high, z, z + deep)], 0.3);
  for (const [a, b] of [[-1, 1], [1, 1], [-1, 0], [1, 0]] as const) s.line(s.c(b ? '#6d4a2b' : '#8f6238'), 0.11, [x + a * (half - 0.15), 0, z + b * deep], [x + a * (half - 0.15), high, z + b * deep]);
  // Die Platte ist wie ein Zeichentisch geneigt, damit man die Karte lesen kann.
  const tilt = 0.75;
  const on = (u: number, v: number) => s.at(x + u * half, high + tilt * v, z + deep * v);
  s.path([on(-1, 0), on(1, 0), on(1, 1), on(-1, 1)]);
  ctx.fillStyle = s.c('#a87646');
  ctx.fill();
  s.wall(s.c('#7d5633'), x - half, x + half, high - 0.13, high, z);
  s.path([on(-0.92, 0.06), on(0.92, 0.06), on(0.92, 0.95), on(-0.92, 0.95)]);
  ctx.fillStyle = s.c('#dcecd0');
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Felder, Fluss und Kurs auf der Karte, rechts der Umriss des Landes
  for (let i = 0; i < 26; i++) {
    const [u, v] = [rnd(i, 100) * 2 - 1, rnd(i, 101)];
    const [w, d] = [0.1 + 0.16 * rnd(i, 102), 0.1 + 0.12 * rnd(i, 103)];
    s.path([on(u, v), on(u + w, v + 0.02), on(u + w * 0.9, v + d), on(u - 0.02, v + d)]);
    ctx.fillStyle = s.c(['#b9d79a', '#a5cb8b', '#f0e3b0', '#c7dfb0'][i % 4]);
    ctx.fill();
  }
  const stroke = (color: string, wide: number, points: V2[]) => {
    ctx.strokeStyle = s.c(color);
    ctx.lineWidth = Math.max(0.8, wide * s.scale(z));
    s.path(points.map(([u, v]) => on(u, v)), false);
    ctx.stroke();
  };
  stroke('#78aed6', 0.06, [[-0.95, 0.7], [-0.6, 0.55], [-0.4, 0.62], [-0.1, 0.35], [0.1, 0.3], [0.25, 0.05]]);
  s.path(GERMANY.map(([u, v]) => on(0.52 + u * 0.3, 0.5 + v * 0.4)));
  ctx.fillStyle = s.c('#fbf6e3');
  ctx.fill();
  ctx.strokeStyle = s.c('#5b7f4e');
  ctx.lineWidth = Math.max(0.8, 0.035 * s.scale(z));
  ctx.stroke();
  stroke('#d9402c', 0.05, [[-0.8, 0.25], [-0.35, 0.78], [0.45, 0.32], [0.6, 0.72]]);
  ctx.restore();
  for (const [u, v] of [[-0.8, 0.25], [-0.35, 0.78], [0.6, 0.72]] as const) {
    const [a, b] = on(u, v);
    const r = s.scale(z) * 0.075;
    ctx.fillStyle = s.c('#d9402c');
    ctx.beginPath();
    ctx.arc(a, b - r * 1.6, r, 0, Math.PI * 2);
    ctx.fill();
  }
  s.line(s.rim(0.6), 0.03, [x - half, high + tilt, z + deep], [x + half, high + tilt, z + deep]);
}

/** Auto mit Segelflugzeug-Anhänger, bereit für die Reise quer durchs Land */
export function drawTrailer(s: Stage, x: number, z: number): void {
  const { ctx } = s;
  s.cast([...box(x, x + 8.4, 1.75, z, z + 1.7)], 0.3);
  s.cast([...box(x + 9.6, x + 13.9, 1.4, z, z + 1.8)], 0.3);
  const k = s.scale(z);
  const [px, py] = s.at(x, 0, z);
  const X = (a: number) => px + a * k;
  const Y = (b: number) => py - b * k;
  const wheel = (a: number, r: number) => {
    ctx.fillStyle = s.c('#20262b');
    ctx.beginPath();
    ctx.arc(X(a), Y(r), r * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = s.c('#c5ced3');
    ctx.beginPath();
    ctx.arc(X(a), Y(r), r * k * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = s.c('#7d8a92');
    ctx.beginPath();
    ctx.arc(X(a), Y(r), r * k * 0.2, 0, Math.PI * 2);
    ctx.fill();
  };
  const down = (top: string, low: string, a: number, b: number) => {
    const g = ctx.createLinearGradient(0, Y(a), 0, Y(b));
    g.addColorStop(0, s.c(top));
    g.addColorStop(1, s.c(low));
    return g;
  };
  // Deichsel
  ctx.strokeStyle = s.c('#4b5860');
  ctx.lineWidth = k * 0.1;
  ctx.beginPath();
  ctx.moveTo(X(8), Y(0.52));
  ctx.lineTo(X(9.75), Y(0.5));
  ctx.stroke();
  // Anhänger: langer weißer Tropfen, hinten niedrig
  ctx.beginPath();
  ctx.moveTo(X(0), Y(0.45));
  ctx.quadraticCurveTo(X(-0.12), Y(1.12), X(0.5), Y(1.24));
  ctx.quadraticCurveTo(X(4.8), Y(1.78), X(7), Y(1.75));
  ctx.quadraticCurveTo(X(8.35), Y(1.68), X(8.45), Y(0.45));
  ctx.closePath();
  ctx.fillStyle = down('#ffffff', '#c3ced8', 1.7, 0.45);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = s.c('#e8662d');
  ctx.beginPath();
  ctx.moveTo(X(-0.2), Y(0.7));
  ctx.quadraticCurveTo(X(4), Y(0.72), X(8.6), Y(1.22));
  ctx.lineTo(X(8.6), Y(1.02));
  ctx.quadraticCurveTo(X(4), Y(0.56), X(-0.2), Y(0.58));
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = s.c('#8b9aa8', 0.8);
  ctx.lineWidth = Math.max(0.6, k * 0.03);
  ctx.beginPath();
  ctx.moveTo(X(0.15), Y(0.88));
  ctx.quadraticCurveTo(X(4.5), Y(0.98), X(8.4), Y(0.86));
  ctx.stroke();
  ctx.fillStyle = s.c('#d9402c');
  ctx.fillRect(X(-0.02), Y(0.66), k * 0.1, k * 0.16);
  // Radkasten
  ctx.fillStyle = s.c('#56646d');
  ctx.beginPath();
  ctx.ellipse(X(4.1), Y(0.42), k * 0.52, k * 0.38, 0, Math.PI, 0);
  ctx.fill();
  wheel(4.1, 0.33);

  // Kombi
  const c = 9.7;
  ctx.beginPath();
  ctx.moveTo(X(c), Y(0.4));
  ctx.quadraticCurveTo(X(c - 0.06), Y(0.92), X(c + 0.12), Y(0.98));
  ctx.lineTo(X(c + 0.42), Y(1.44));
  ctx.quadraticCurveTo(X(c + 1.5), Y(1.58), X(c + 2.3), Y(1.45));
  ctx.lineTo(X(c + 3.05), Y(0.98));
  ctx.quadraticCurveTo(X(c + 4.15), Y(0.92), X(c + 4.25), Y(0.62));
  ctx.lineTo(X(c + 4.27), Y(0.35));
  ctx.lineTo(X(c), Y(0.32));
  ctx.closePath();
  ctx.fillStyle = down('#5f9dbe', '#27597a', 1.5, 0.35);
  ctx.fill();
  const pane = (...points: V2[]) => {
    ctx.beginPath();
    points.forEach(([a, b], i) => (i ? ctx.lineTo(X(c + a), Y(b)) : ctx.moveTo(X(c + a), Y(b))));
    ctx.closePath();
    ctx.fillStyle = down('#cfe6f2', '#38566a', 1.45, 0.95);
    ctx.fill();
  };
  pane([0.3, 1], [0.55, 1.38], [1.12, 1.43], [1.12, 1]);
  pane([1.22, 1], [1.22, 1.43], [2.05, 1.41], [2.05, 1]);
  pane([2.15, 1], [2.15, 1.4], [2.3, 1.36], [2.86, 1]);
  ctx.strokeStyle = s.c('#1d455f', 0.8);
  ctx.lineWidth = Math.max(0.6, k * 0.025);
  ctx.beginPath();
  for (const a of [1.17, 2.1]) {
    ctx.moveTo(X(c + a), Y(1.42));
    ctx.lineTo(X(c + a), Y(0.42));
  }
  ctx.stroke();
  ctx.fillStyle = s.c('#fff3c4');
  ctx.beginPath();
  ctx.ellipse(X(c + 4.08), Y(0.72), k * 0.13, k * 0.07, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = s.c('#d9402c');
  ctx.fillRect(X(c), Y(0.86), k * 0.09, k * 0.2);
  // Dachträger mit Gepäck: es geht auf große Reise
  ctx.fillStyle = s.c('#c9803f');
  ctx.beginPath();
  ctx.roundRect(X(c + 0.7), Y(1.86), k * 0.8, k * 0.3, k * 0.06);
  ctx.fill();
  ctx.fillStyle = s.c('#4d7a55');
  ctx.beginPath();
  ctx.roundRect(X(c + 1.5), Y(1.78), k * 0.65, k * 0.22, k * 0.1);
  ctx.fill();
  for (const a of [0.78, 3.4]) {
    ctx.fillStyle = s.c('#183a50');
    ctx.beginPath();
    ctx.ellipse(X(c + a), Y(0.36), k * 0.42, k * 0.4, 0, Math.PI, 0);
    ctx.fill();
    wheel(c + a, 0.32);
  }
  ctx.strokeStyle = s.rim(0.7);
  ctx.lineWidth = Math.max(0.7, k * 0.04);
  ctx.beginPath();
  ctx.moveTo(X(4), Y(1.66));
  ctx.quadraticCurveTo(X(5.9), Y(1.79), X(7), Y(1.75));
  ctx.quadraticCurveTo(X(7.9), Y(1.7), X(8.15), Y(1.35));
  ctx.stroke();
}

const PENNANTS = ['#e8662d', '#f7f4e8', '#3f7fae', '#ffd36b', '#5f9450', '#d9402c'];

/** Mast mit Wimpeln. Für jedes Abzeichen weht einer mehr. */
export function drawMast(s: Stage, x: number, z: number, share: number, clock: number): void {
  const { ctx } = s;
  const high = 10.5;
  s.contact(x, z, 0.7, 0.25, 0.4);
  s.line(s.c('#e9edf0'), 0.17, [x, 0, z], [x, high, z]);
  s.line(s.c('#9aa7b0'), 0.05, [x - 0.06, 0, z], [x - 0.06, high, z]);
  const [tx, ty] = s.at(x, high, z);
  const k = s.scale(z);
  ctx.fillStyle = s.c('#ffd36b');
  ctx.beginPath();
  ctx.arc(tx, ty, k * 0.18, 0, Math.PI * 2);
  ctx.fill();
  // Vereinsfahne ganz oben
  const wave = (t: number) => Math.sin(clock * 4 - t * 5) * 0.16 * t;
  const flag = (y0: number, y1: number, long: number, color: string) => {
    ctx.fillStyle = s.c(color);
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) ctx.lineTo(tx + (i / 8) * long * k, ty + (y0 + wave(i / 8)) * k);
    for (let i = 8; i >= 0; i--) ctx.lineTo(tx + (i / 8) * long * k, ty + (y1 + wave(i / 8)) * k);
    ctx.fill();
  };
  flag(0.3, 0.75, 2.5, '#f7f4e8');
  flag(0.75, 1.2, 2.5, '#e8662d');
  flag(1.2, 1.65, 2.5, '#24506f');
  // Zwei Leinen zum Boden mit Wimpeln
  const many = 9;
  const earned = Math.ceil(share * many * 2);
  for (const side of [-1, 1]) {
    const [fx, fy] = s.at(x + side * 5.4, 0, z);
    const on = (t: number): V2 => [tx + (fx - tx) * t, ty + k * 2 + (fy - ty - k * 2) * t + Math.sin(t * Math.PI) * k * 0.7];
    ctx.strokeStyle = s.c('#5b6a74', 0.85);
    ctx.lineWidth = Math.max(0.7, k * 0.035);
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) ctx.lineTo(...on(i / 12));
    ctx.stroke();
    for (let i = 0; i < many; i++) {
      const n = i * 2 + (side > 0 ? 1 : 0);
      const [a, b] = [on((i + 0.35) / (many + 0.6)), on((i + 1) / (many + 0.6))];
      const sway = Math.sin(clock * 3.2 + n) * k * 0.07;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.lineTo((a[0] + b[0]) / 2 + k * 0.18 + sway, (a[1] + b[1]) / 2 + k * 0.75);
      ctx.closePath();
      if (n < earned) {
        ctx.fillStyle = s.c(PENNANTS[n % PENNANTS.length]);
        ctx.fill();
      } else {
        // Noch nicht verdient: nur ein leerer, heller Umriss
        ctx.fillStyle = s.c('#ffffff', 0.22);
        ctx.fill();
        ctx.strokeStyle = s.c('#ffffff', 0.75);
        ctx.stroke();
      }
    }
  }
}

export function drawWindsock(s: Stage, x: number, z: number, strength: number, clock: number): void {
  const { ctx } = s;
  const high = 6.5;
  s.line(s.c('#eef1f2'), 0.14, [x, 0, z], [x, high, z]);
  const k = s.scale(z);
  const [px, py] = s.at(x, high, z);
  const parts = 5;
  const long = 3.1;
  const droop = 1 - strength;
  const at = (t: number): readonly [number, number, number] => [
    t * long * (1 - droop * 0.45), t * t * droop * long * 0.75 + Math.sin(clock * 5 - t * 4) * 0.13 * t, 0.42 - t * 0.2,
  ];
  for (let i = 0; i < parts; i++) {
    const [a, b] = [at(i / parts), at((i + 1) / parts)];
    ctx.fillStyle = s.c(i % 2 ? '#ffffff' : '#ef6a35');
    ctx.beginPath();
    ctx.moveTo(px + a[0] * k, py + (a[1] - a[2]) * k);
    ctx.lineTo(px + b[0] * k, py + (b[1] - b[2]) * k);
    ctx.lineTo(px + b[0] * k, py + (b[1] + b[2]) * k);
    ctx.lineTo(px + a[0] * k, py + (a[1] + a[2]) * k);
    ctx.fill();
    ctx.fillStyle = 'rgba(20,34,54,0.14)';
    ctx.beginPath();
    ctx.moveTo(px + a[0] * k, py + a[1] * k);
    ctx.lineTo(px + b[0] * k, py + b[1] * k);
    ctx.lineTo(px + b[0] * k, py + (b[1] + b[2]) * k);
    ctx.lineTo(px + a[0] * k, py + (a[1] + a[2]) * k);
    ctx.fill();
  }
}
