/** Erschwernisse der höheren Stufen. Ohne sie gilt die ruhige Luft der leichtesten Stufe. */
export interface Rules {
  /** Bärte stehen schräg im Wind, beim Steigen wandert der Kern unter einem weg */
  drift: boolean;
  /** Das Vario hinkt hinterher */
  lag: boolean;
  /** Engere, böige Bärte mit kräftigem Sinken am Rand */
  torn: boolean;
  /** Wer zu langsam fliegt, verliert Auftrieb und Höhe */
  stall: boolean;
  /** Hohe Wolken nehmen der Thermik zeitweise die Sonne */
  veil: boolean;
  /** Eine zweite Reihe von Bärten liegt hinter der gewohnten, man darf wechseln */
  lanes: boolean;
  /** Der Kreis lässt sich eng, normal oder weit fliegen */
  widths: boolean;
  /** Man wählt, links oder rechts herum zu kreisen; der Kern liegt mal davor, mal dahinter */
  turns: boolean;
  /** Muster mit Wölbklappen wollen sie passend zum Tempo gestellt haben */
  flaps: boolean;
}

export const CALM: Rules = { drift: false, lag: false, torn: false, stall: false, veil: false, lanes: false, widths: false, turns: false, flaps: false };
