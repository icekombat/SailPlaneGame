/**
 * Gezupfte Saite nach Karplus und Strong: ein Rauschstoß läuft in einer Schleife von der Länge
 * einer Schwingung und wird bei jedem Umlauf etwas weicher. Web Audio kann so kurze Schleifen
 * nicht selbst, darum wird der Ton einmal vorab berechnet. Gleiche Werte, gleicher Klang.
 */
export function pluckSamples(freq: number, rate: number, seconds: number, ring = 2.4): Float32Array {
  const out = new Float32Array(Math.round(rate * seconds));
  // Die Mittelung verzögert um einen halben Abtastwert, den Rest stimmt ein Allpass nach.
  const period = rate / freq - 0.5;
  const size = Math.floor(period - 0.1);
  const fraction = period - size;
  const coeff = (1 - fraction) / (1 + fraction);
  const line = new Float32Array(size);
  let state = 12345 + Math.round(freq * 100);
  let soft = 0;
  for (let i = 0; i < size; i++) {
    state = (state * 48271) % 2147483647;
    // Die Fingerkuppe zupft weich: Das Rauschen wird vorher geglättet.
    soft += 0.35 * ((state / 2147483647) * 2 - 1 - soft);
    line[i] = soft;
  }
  const mean = line.reduce((a, b) => a + b, 0) / size;
  for (let i = 0; i < size; i++) line[i] -= mean;

  const keep = 10 ** (-3 / (ring * freq));
  let [at, before, apIn, apOut, peak] = [0, 0, 0, 0, 0];
  for (let i = 0; i < out.length; i++) {
    const read = line[at];
    const averaged = keep * 0.5 * (read + before);
    before = read;
    apOut = coeff * averaged + apIn - coeff * apOut;
    apIn = averaged;
    line[at] = apOut;
    out[i] = read;
    peak = Math.max(peak, Math.abs(read));
    at = (at + 1) % size;
  }
  // Auf 1 aussteuern und das Ende weich auslaufen lassen, sonst knackt es dort.
  const tail = Math.round(rate * 0.05);
  for (let i = 0; i < out.length; i++) out[i] *= Math.min(1, (out.length - 1 - i) / tail) / (peak || 1);
  return out;
}
