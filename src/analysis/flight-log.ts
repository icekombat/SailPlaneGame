/** Was gerade trägt. */
export type AirKind = 'thermal' | 'ridge' | 'street' | 'wave' | 'shower';

/**
 * Ein Punkt eines Flugs, aus dem Spiel oder von einem echten Logger. Strecken in Metern,
 * Zeiten in Sekunden. Alles mit Fragezeichen darf fehlen, dann fällt nur die passende Aussage weg.
 */
export interface FlightPoint {
  time: number;
  /** Zurückgelegter Weg entlang der Strecke */
  x: number;
  /** Höhe über dem Meer */
  alt: number;
  circling: boolean;
  /** Aktuelle Umlaufzeit bei verstellbarer Kreisweite */
  period?: number;
  /** Geländehöhe an dieser Stelle */
  ground?: number;
  /** Fahrt gegenüber der Luft. Ohne sie zählt Hochziehen als Steigen. */
  speed?: number;
  brakes?: boolean;
  /** Senkrechte Bewegung der Luft */
  lift?: number;
  /** Was ein sauber zentrierter Kreis hier an Luftsteigen brächte */
  possible?: number;
  /** null = hier trägt nichts, fehlt = unbekannt */
  air?: AirKind | null;
}

export interface FlightMark {
  kind: 'airfield' | 'sight';
  x: number;
  name: string;
}

/** Umrechnung zwischen den Einheiten der Punkte und dem, was ein Pilot liest. */
export interface FlightScale {
  /** Macht aus Metern je Sekunde das angezeigte Steigen */
  climbToMs: number;
  gravity: number;
  /** Weg je Höhe geteilt durch die Gleitzahl aus dem Datenblatt, ohne Angabe 1 */
  glide?: number;
  /** Ungefähre Dauer eines Vollkreises in Sekunden */
  circle: number;
}

export const REAL_SCALE: FlightScale = { climbToMs: 1, gravity: 9.81, circle: 25 };

/** Ein Flug vom Ausklinken bis zum Aufsetzen. */
export interface FlightLog {
  points: readonly FlightPoint[];
  scale: FlightScale;
  /** Bei trägem Vario muss man dem Ton vorgreifen. */
  lag?: boolean;
  /** Hier beginnt die Kilometerzählung, sonst am ersten Punkt */
  origin?: number;
  /** Orte für das Höhenprofil, nach x sortiert */
  marks?: readonly FlightMark[];
}

export const kmAt = (log: FlightLog, x: number): number => Math.max(0, x - (log.origin ?? log.points[0]?.x ?? 0)) / 1000;
