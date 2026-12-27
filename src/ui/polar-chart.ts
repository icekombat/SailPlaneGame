import './polar-chart.css';
import { clip, kilometres, type Curve, type CurvePoint, type Range } from '../flight/curve';

/**
 * Die eine Zeichnung „Tempo gegen Sinken“, überall gleich: Flugschule, Werkstatt und Halle.
 * Nach rechts wird man schneller, nach unten sinkt man mehr. Zahlen gibt es nur auf Wunsch.
 */

/** Farbe einer Kurve oder eines Punktes. Die Namen stehen auch in polar-chart.css. */
export type Tone = 'main' | 'other' | 'light' | 'heavy' | 'wet' | 'slow' | 'fast' | 'mid';

export interface ChartCurve {
  curve: Curve;
  tone: Tone;
  /** Steht unter der Zeichnung bei der Farbe */
  name?: string;
  /** Gestrichelt und blass, etwa die Kurve von vorher */
  faint?: boolean;
}

export interface ChartDot {
  at: CurvePoint;
  tone: Tone;
  label?: string;
  /** Wo die Beschriftung steht */
  side?: 'below' | 'left' | 'right';
}

export interface ChartData {
  range: Range;
  curves: readonly ChartCurve[];
  dots?: readonly ChartDot[];
  /** Gerade vom Nullpunkt an die erste Kurve: Wo sie berührt, gleitet man am weitesten. */
  line?: boolean;
  /** Beschriftete Stellen auf der ersten Kurve */
  far?: boolean;
  long?: boolean;
  /** Die Kurven zeichnen sich von selbst */
  draw?: boolean;
}

export interface ChartOptions {
  /** Klein und ohne Beschriftung, neben dem Flug */
  mini?: boolean;
  /** Knopf „Zahlen zeigen“ */
  toggle?: boolean;
  /** Zahlen gleich sichtbar */
  numbers?: boolean;
}

export interface PolarChart {
  element: HTMLElement;
  update(data: ChartData): void;
  /** Der wandernde Punkt „du“, null blendet ihn aus */
  you(at: CurvePoint | null): void;
}

const de = (v: number, digits = 0) => v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

interface Box {
  w: number;
  h: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
const FULL: Box = { w: 300, h: 196, x0: 26, x1: 292, y0: 40, y1: 190 };
const MINI: Box = { w: 150, h: 92, x0: 8, x1: 146, y0: 14, y1: 88 };

const text = (x: number, y: number, words: string, cls = '', anchor = 'start') =>
  `<text class="${cls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}">${words}</text>`;

/** Schnecke, Rennrad und Treppe: Was die Richtungen bedeuten, sieht man ohne ein Wort zu lesen. */
const snail = (x: number, y: number) =>
  `<g class="pc-icon" transform="translate(${x} ${y})"><path d="M0 12 H18 Q22 12 22 4 M22 4 l-2 -4 M22 4 l3 -3"/><circle cx="8" cy="6" r="6"/><path d="M8 6 q3 0 3 -3 q-1 -3 -5 -1"/></g>`;
const bike = (x: number, y: number) =>
  `<g class="pc-icon" transform="translate(${x} ${y})"><circle cx="5" cy="10" r="5"/><circle cx="23" cy="10" r="5"/><path d="M5 10 L11 2 H19 L13 10Z M11 2 L13 10 M19 2 L23 10 M19 2 l-1 -3 h3 M9 0 h4"/></g>`;
const stairs = (x: number, y: number) => `<path class="pc-icon" transform="translate(${x} ${y})" d="M0 0 H6 V6 H12 V12 H18"/>`;

function scale(box: Box, range: Range) {
  return {
    x: (speed: number) => box.x0 + (speed / range.speed) * (box.x1 - box.x0),
    y: (sink: number) => box.y0 + (sink / range.sink) * (box.y1 - box.y0),
  };
}

function axes(box: Box, range: Range, mini: boolean, numbers: boolean): string {
  const { x, y } = scale(box, range);
  let out = `<path class="pc-axis" d="M${box.x0} ${box.y1} V${box.y0} H${box.x1}"/>`;
  if (mini) {
    return out + text((box.x0 + box.x1) / 2, 10, 'Tempo →', 'pc-dim', 'middle') + text(box.x0 + 3, box.y1 - 3, '↓ sinkt mehr', 'pc-dim');
  }
  out += snail(box.x0, 4) + text(box.x0 + 30, 16, 'langsam', 'pc-dim')
    + text((box.x0 + box.x1) / 2, 16, 'Tempo →', '', 'middle')
    + text(box.x1 - 32, 16, 'schnell', 'pc-dim', 'end') + bike(box.x1 - 28, 3)
    + `<text class="pc-dim" transform="translate(9 ${box.y0 + 8}) rotate(90)">sinkt mehr →</text>` + stairs(1, box.y1 - 13);
  if (!numbers) return out;
  for (let v = 50; v < range.speed - 30; v += 50) out += `<path class="pc-tick" d="M${x(v).toFixed(1)} ${box.y0} v5"/>` + text(x(v), box.y0 - 5, `${v}`, 'pc-num', 'middle');
  out += text(box.x1, box.y0 - 5, 'km/h', 'pc-num', 'end');
  for (let s = 1; s < range.sink; s++) out += `<path class="pc-grid" d="M${box.x0} ${y(s).toFixed(1)} H${box.x1}"/>` + text(box.x0 + 3, y(s) - 3, `${s} m/s`, 'pc-num');
  return out;
}

const path = (box: Box, range: Range, curve: Curve) => {
  const { x, y } = scale(box, range);
  return clip(curve.points, range.sink).map((p, i) => `${i ? 'L' : 'M'}${x(p.speed).toFixed(1)} ${y(p.sink).toFixed(1)}`).join('');
};

/** Ungefähre Breite einer Beschriftung, damit sie nicht aus dem Bild läuft */
const width = (words: string) => words.length * 7.4;

function body(box: Box, data: ChartData, mini: boolean, numbers: boolean): string {
  const { range, curves, dots = [] } = data;
  const { x, y } = scale(box, range);
  let out = '';
  const first = curves[0]?.curve;
  if (first && data.line) {
    const [fx, fy] = [x(first.far.speed), y(first.far.sink)];
    // Ein Stück über die Berührung hinaus, damit man sieht, dass sie nur streift.
    const k = Math.min(1.5, (box.x1 - box.x0) / (fx - box.x0), (box.y1 - box.y0) / (fy - box.y0));
    out += `<path class="pc-line" d="M${box.x0} ${box.y0} L${(box.x0 + (fx - box.x0) * k).toFixed(1)} ${(box.y0 + (fy - box.y0) * k).toFixed(1)}"/>`;
  }
  for (const { curve, tone, faint } of curves) {
    out += `<path class="pc-curve pc-${tone}${faint ? ' pc-faint' : ''}${data.draw ? ' pc-draw' : ''}" d="${path(box, range, curve)}"${data.draw ? ' pathLength="1"' : ''}/>`;
  }
  for (const { at, tone, label, side = 'below' } of dots) {
    const [px, py] = [x(at.speed), y(Math.min(range.sink, at.sink))];
    out += `<circle class="pc-dot pc-${tone}" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${mini ? 3 : 6}"/>`;
    if (!label || mini) continue;
    const place = side === 'left' ? [px - 11, py + 5, 'end'] as const : side === 'right' ? [px + 6, py + 22, 'start'] as const : [px, py + 23, 'middle'] as const;
    out += text(place[0], place[1], label, `pc-tag pc-${tone}`, place[2]);
  }
  if (!first || mini) return out;
  const value = (p: CurvePoint) => `${de(p.speed)} km/h, ${de(p.sink, 1)} m/s`;
  if (data.far) {
    const [px, py] = [x(first.far.speed), y(first.far.sink)];
    const left = Math.min(px + 14, box.x1 - width(numbers ? value(first.far) : 'am weitesten'));
    // Wird es rechts eng, rückt die Schrift höher, weg von der Kurve.
    // Mit Zahlen sind es zwei Zeilen, sie sollen über der gelben Geraden bleiben.
    const top = Math.max(box.y0 + 13, numbers || left < px + 14 ? py - 20 : py - 6);
    out += `<circle class="pc-spot" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5"/>` + text(left, top, 'am weitesten', 'pc-far');
    if (numbers) out += text(left, top + 14, value(first.far), 'pc-num pc-far');
  }
  if (data.long) {
    const [px, py] = [x(first.long.speed), y(first.long.sink)];
    // Neben den Sinkwerten links muss Platz bleiben.
    const left = Math.max(box.x0 + (numbers ? 42 : 5), px - 100);
    const top = Math.min(box.y1 - 18, py + 46);
    out += `<circle class="pc-spot" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5"/>`
      + `<path class="pc-leader" d="M${(px - 2).toFixed(1)} ${(py + 7).toFixed(1)} L${(left + 55).toFixed(1)} ${(top - 13).toFixed(1)}"/>`
      + text(left, top, 'am längsten oben', 'pc-long');
    if (numbers) out += text(left, top + 14, value(first.long), 'pc-num pc-long');
  }
  return out;
}

/** Was in der Zeichnung steht, in Worten: für alle, die sie sich vorlesen lassen */
export function describe(data: ChartData, numbers: boolean): string {
  const parts = ['Kurve aus Tempo und Sinken: nach rechts schneller, nach unten mehr Sinken.'];
  const [first, ...others] = data.curves;
  if (data.dots?.length) {
    const named = data.dots.filter((d) => d.label).map((d) => (numbers ? `${d.label} ${de(d.at.speed)} km/h` : d.label));
    parts.push(`Punkte: ${named.join(', ')}.`);
  }
  if (first && data.long) parts.push(numbers ? `Am längsten oben bei ${de(first.curve.long.speed)} km/h.` : 'Am längsten oben bist du langsam.');
  if (first && data.far) {
    parts.push(numbers
      ? `Am weitesten bei ${de(first.curve.far.speed)} km/h, ${de(kilometres(first.curve.far))} km aus 1 km Höhe.`
      : 'Am weitesten kommst du etwas schneller, zwischen langsam und schnell.');
  }
  if (first?.name) {
    for (const other of others) {
      const faster = other.curve.far.speed - first.curve.far.speed;
      const where = Math.abs(faster) < 2 ? 'liegt beim selben Tempo' : faster > 0 ? 'liegt weiter rechts, ist also schneller' : 'liegt weiter links, ist also langsamer';
      parts.push(`Die Kurve „${other.name}“ ${where} als „${first.name}“.`);
    }
  }
  return parts.join(' ');
}

export function polarChart(root: HTMLElement, { mini = false, toggle = false, numbers = false }: ChartOptions = {}): PolarChart {
  const box = mini ? MINI : FULL;
  const element = document.createElement('div');
  element.className = `polar${mini ? ' pc-mini' : ''}`;
  element.innerHTML = `<svg viewBox="0 0 ${box.w} ${box.h}" role="img"><g class="pc-static"></g><g class="pc-you" visibility="hidden"><circle r="${mini ? 4 : 6.5}"/><text y="${mini ? -6 : -10}" text-anchor="middle">du</text></g></svg><p class="pc-legend"></p>`;
  root.append(element);
  const svg = element.querySelector('svg')!;
  const fixed = element.querySelector('.pc-static')!;
  const dot = element.querySelector('.pc-you')!;
  const legend = element.querySelector<HTMLElement>('.pc-legend')!;
  let data: ChartData | null = null;
  let drawn = '';

  const paint = () => {
    if (!data) return;
    const markup = axes(box, data.range, mini, numbers) + body(box, data, mini, numbers);
    // Nur bei Änderung neu setzen, sonst beginnt das Zeichnen der Kurve immer wieder von vorn.
    if (markup !== drawn) {
      drawn = markup;
      fixed.innerHTML = markup;
    }
    svg.setAttribute('aria-label', describe(data, numbers));
    legend.replaceChildren(...data.curves.filter((c) => c.name).map(({ curve, tone, name }) => {
      const item = document.createElement('span');
      item.className = `pc-${tone}`;
      item.textContent = numbers && !mini ? `${name}: aus 1 km Höhe ${de(kilometres(curve.far))} km weit` : name!;
      return item;
    }));
  };

  if (toggle) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pc-numbers';
    const label = () => {
      button.textContent = numbers ? 'Zahlen verbergen' : 'Zahlen zeigen';
      button.setAttribute('aria-pressed', String(numbers));
    };
    button.addEventListener('click', (e) => {
      numbers = !numbers;
      label();
      paint();
      // Sonst drückt die nächste Leertaste im Flug noch einmal diesen Knopf.
      if (e.detail > 0) button.blur();
    });
    button.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
    });
    label();
    element.append(button);
  }

  return {
    element,
    update(next) {
      data = next;
      paint();
    },
    you(at) {
      if (!data || !at) return dot.setAttribute('visibility', 'hidden');
      const { x, y } = scale(box, data.range);
      dot.setAttribute('visibility', 'visible');
      dot.setAttribute('transform', `translate(${x(Math.min(data.range.speed, at.speed)).toFixed(1)} ${y(Math.min(data.range.sink, at.sink)).toFixed(1)})`);
    },
  };
}

/** Schiebt einen Wert sanft von `from` nach `to`, ohne Bewegung springt er gleich. Liefert eine Funktion zum Abbrechen. */
export function glideTo(from: number, to: number, step: (value: number) => void, ms = 1200): () => void {
  if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    step(to);
    return () => {};
  }
  const start = performance.now();
  let request = requestAnimationFrame(function tick(now) {
    const k = Math.min(1, Math.max(0, (now - start) / ms));
    step(from + (to - from) * k * k * (3 - 2 * k));
    if (k < 1) request = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(request);
}
