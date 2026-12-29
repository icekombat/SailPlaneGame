import type { Climb, FlightAnalysis } from './analyse';
import type { AirKind } from './flight-log';

export const AIR_NAMES: Record<AirKind, string> = {
  thermal: 'Thermik',
  ridge: 'Hangaufwind',
  street: 'Wolkenstraße',
  wave: 'Leewelle',
  shower: 'Schauerfront',
};
/** Wer trägt, als Satzanfang nach „hat dich“ */
const CARRIERS: Record<AirKind, string> = {
  thermal: 'die Thermik',
  ridge: 'der Hang',
  street: 'die Wolkenstraße',
  wave: 'die Leewelle',
  shower: 'der Aufwind vor dem Schauer',
};

export interface Advice {
  /** Was gut war und was beim nächsten Mal hilft. null, wenn die Daten nichts hergeben. */
  good: string | null;
  next: string | null;
}

const number = (v: number, digits = 1) => v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const metres = (v: number) => `${Math.round(v / 10) * 10} m`;
const percent = (v: number) => `${Math.round(v * 100)} %`;

/** Höchstens ein Lob und ein Rat, beide mit den Zahlen, auf denen sie beruhen. */
export const adviceFor = (a: FlightAnalysis, lag = false): Advice => ({ good: praise(a), next: hint(a, lag) });

function praise(a: FlightAnalysis): string | null {
  const saved = a.climbs.find((c) => c.startAgl !== null && c.startAgl < 200 && c.gain > 400);
  if (saved) return `Stark gerettet: Bei km ${number(saved.km)} warst du nur noch ${metres(saved.startAgl!)} über dem Boden und bist wieder ${metres(saved.gain)} gestiegen.`;
  if ((a.meanClimb ?? 0) > 0 && a.centring?.basis === 'possible' && a.centring.share >= 0.8) return `Sauber zentriert: Du hast ${percent(a.centring.share)} des möglichen Steigens mitgenommen.`;
  const line = a.gains.reduce<FlightAnalysis['gains'][number] | null>((best, g) => (g.metres > (best?.metres ?? 0) ? g : best), null);
  const carried = line && `Gut genutzt: ${number(line.metres / 1000)} km weit hat dich ${line.air ? CARRIERS[line.air] : 'die Luft'} geradeaus getragen.`;
  if (line && line.metres >= 4000 && line.metres >= a.km * 250) return carried;
  if (a.best && a.best.gain >= 150) return `Dein bester Aufwind (km ${number(a.best.km)}) brachte ${metres(a.best.gain)} Höhe, im Schnitt mit ${number(a.best.rate)} m/s.`;
  return line && line.metres >= 2000 ? carried : null;
}

/** Ein schwacher Bart, in dem man blieb, obwohl der nächste viel besser war. */
function patient(climbs: Climb[]): [Climb, Climb] | null {
  for (let i = 1; i < climbs.length; i++) {
    const [weak, better] = [climbs[i - 1], climbs[i]];
    if (weak.air !== better.air || (weak.air ?? 'thermal') !== 'thermal') continue;
    if (weak.startAgl !== null && weak.startAgl > 500 && weak.turns >= 3 && better.turns >= 2 && better.rate > 2 * weak.rate) return [weak, better];
  }
  return null;
}

/** Wo der Flug kippte, mit den Zahlen dazu. */
function tipped({ km, height, left, passed }: NonNullable<FlightAnalysis['tipping']>): string {
  const start = `Bei km ${number(km)} bist du mit ${metres(height)} über dem Boden weitergeflogen.`;
  if (passed) return `${start} Bei km ${number(passed.km)} stieg es noch mit ${number(passed.rate)} m/s, da bist du durchgeflogen.`;
  return `${start} Auf den ${number(left)} km bis zur Landung brachte kein Aufwind mehr Höhe.`;
}

function hint(a: FlightAnalysis, lag: boolean): string | null {
  if (a.circleLoss) {
    const { km, height } = a.circleLoss;
    return `Beim Kreisen bei km ${number(km)} hast du ${metres(height)} verloren. Wenn du eine ganze Runde lang sinkst, verlasse den Kreis und suche neues Steigen.`;
  }
  if (a.circling < 0.1 && a.crossed && a.crossed.rate >= 2)
    return `Du bist ${a.circling ? 'kaum' : 'nie'} gekreist. Bei km ${number(a.crossed.km)} stieg die Luft mit ${number(a.crossed.rate)} m/s: Kreise an so einer Stelle ein.`;
  if (a.tipping) return tipped(a.tipping);
  const share = a.centring?.basis === 'possible' ? a.centring.share : 1;
  const timing = lag ? 'Der Ton hinkt nach. Zentriere in der nächsten Runde kurz vor dem höchsten Ton.' : 'Zentriere genau dann, wenn der Ton am höchsten ist.';
  const centre = `Beim Kreisen hast du ${percent(share)} des möglichen Steigens erreicht. ${timing}`;
  if (share < 0.55) return centre;
  const pair = patient(a.climbs);
  if (pair) return `Bei km ${number(pair[0].km)} stieg es nur mit ${number(pair[0].rate)} m/s, im nächsten Bart mit ${number(pair[1].rate)} m/s. Wer hoch genug ist, lässt schwache Bärte stehen.`;
  if (a.loss && a.loss.height >= 150) {
    const where = `Zwischen km ${number(a.loss.fromKm)} und ${number(a.loss.toKm)} hast du ${metres(a.loss.height)} verloren`;
    // Wer schon schnell war, hat im Sinken alles richtig gemacht.
    if (a.loss.cause === 'sink' && (a.loss.pace ?? 1) < 1.2) return `${where}, weil auch die Luft kräftig sank. Flieg durch solches Sinken schneller hindurch.`;
    if (a.loss.cause === 'fast') return `${where}, dort warst du ${number(a.loss.pace!)}-mal so schnell wie sonst. Langsamer trägt die Höhe weiter.`;
  }
  return share < 0.75 ? centre : null;
}
