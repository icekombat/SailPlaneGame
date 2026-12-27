import { hash } from '../core/random';

/*
 * Wie ein Flugplatz in welcher Gegend aussieht. Eine neue Region braucht nur eine Zeile in
 * LOOKS. Wer keine hat, bekommt STANDARD.
 */

/** Bauart des Vereinsheims */
export type House = 'putz' | 'klinker' | 'fachwerk' | 'holz' | 'stein' | 'schiefer' | 'walm';

export interface AirfieldLook {
  house: House;
  /** Wand, Zierrat (Balken, Rahmen, Balkon), Dach */
  wall: string;
  trim: string;
  roof: string;
  /** Halle: Tonnendach oder Satteldach */
  barn: boolean;
  hangarWall: string;
  hangarRoof: string;
  /** Tore, eines davon je Platz */
  doors: readonly string[];
}

export const STANDARD: AirfieldLook = {
  house: 'putz', wall: '#f6e8c8', trim: '#7a5231', roof: '#b4533a',
  barn: false, hangarWall: '#dbe2e4', hangarRoof: '#8b9eab', doors: ['#4f81a8', '#c9603a', '#5f8a57'],
};

export const LOOKS: Readonly<Record<string, AirfieldLook>> = {
  // Roter Klinker und Reetdach am Meer
  kueste: { house: 'klinker', wall: '#b9543c', trim: '#fbf6ea', roof: '#8c7a55', barn: false, hangarWall: '#e6ebec', hangarRoof: '#6f8899', doors: ['#2f6fa3', '#3d7f8c'] },
  seen: { house: 'klinker', wall: '#c0684a', trim: '#f4efe0', roof: '#56606c', barn: true, hangarWall: '#b98a5e', hangarRoof: '#5d6b74', doors: ['#2f6fa3', '#4d8272'] },
  heide: { house: 'klinker', wall: '#a2452f', trim: '#f7f1dd', roof: '#77634a', barn: true, hangarWall: '#a9523a', hangarRoof: '#6b6255', doors: ['#3f6b45', '#f1ead6'] },
  brandenburg: { house: 'putz', wall: '#efcf8a', trim: '#8a5a3a', roof: '#a8432f', barn: false, hangarWall: '#d8d6c6', hangarRoof: '#7f8f86', doors: ['#5f8a57', '#a8503a'] },
  teuto: { house: 'fachwerk', wall: '#f7f3e6', trim: '#3f2f27', roof: '#b0492f', barn: true, hangarWall: '#c7a477', hangarRoof: '#9c4a34', doors: ['#4a6b4a', '#7a4a30'] },
  harz: { house: 'fachwerk', wall: '#f3ecd8', trim: '#4a2f22', roof: '#4b5563', barn: true, hangarWall: '#7d5a3e', hangarRoof: '#4b5563', doors: ['#3f6b45', '#9c3f2c'] },
  sachsen: { house: 'stein', wall: '#e0c183', trim: '#6e4a30', roof: '#8e3f30', barn: false, hangarWall: '#e4dccb', hangarRoof: '#8f8170', doors: ['#38607c', '#6b7f4a'] },
  rhoen: { house: 'stein', wall: '#c9bda6', trim: '#7a4f2f', roof: '#a44a30', barn: false, hangarWall: '#d9dfe0', hangarRoof: '#7d909c', doors: ['#4f81a8', '#c9603a'] },
  eifel: { house: 'stein', wall: '#8d857d', trim: '#f0e9d8', roof: '#3f4752', barn: true, hangarWall: '#9a928a', hangarRoof: '#454e59', doors: ['#a8503a', '#4f81a8'] },
  alb: { house: 'putz', wall: '#faf7ee', trim: '#5f6f7a', roof: '#c25b36', barn: false, hangarWall: '#eceeea', hangarRoof: '#a3b1ba', doors: ['#c9603a', '#e0a02f'] },
  // Tief heruntergezogenes Dach im Schwarzwald
  schwarzwald: { house: 'walm', wall: '#8a5c3a', trim: '#f1e3c4', roof: '#4a3b34', barn: true, hangarWall: '#6f4a32', hangarRoof: '#4a3b34', doors: ['#a8402c', '#3f6b45'] },
  // Holzhaus mit Balkon und Blumen
  alpen: { house: 'holz', wall: '#f4eee0', trim: '#8a5632', roof: '#6f5446', barn: true, hangarWall: '#a86f45', hangarRoof: '#6d7880', doors: ['#3f6b45', '#a8402c'] },
  bayerwald: { house: 'holz', wall: '#e9dcc2', trim: '#66452c', roof: '#4f4a48', barn: true, hangarWall: '#80583a', hangarRoof: '#55534f', doors: ['#3f6b45', '#d1a13c'] },
  thueringen: { house: 'schiefer', wall: '#f1ead6', trim: '#2f3a40', roof: '#414b55', barn: false, hangarWall: '#cfd5d3', hangarRoof: '#525d66', doors: ['#3f6b45', '#a8503a'] },
};

export const lookFor = (region: string): AirfieldLook => LOOKS[region] ?? STANDARD;

/** Was einen Platz von seinen Nachbarn unterscheidet */
export interface Variant {
  /** Verschiebung der Gebäude aus der Bahnmitte, als Anteil der halben Bahnlänge */
  shift: number;
  /** Halle links, Vereinsheim rechts */
  mirrored: boolean;
  door: number;
  /** Abgestellte Segler davor */
  gliders: number;
  trailer: boolean;
  tower: boolean;
  seed: number;
}

/** Gleicher Seed und Index, gleicher Platz. Der erste sieht aus wie der gemalte Startplatz. */
export function variantOf(seed: number, index: number): Variant {
  if (index === 0) return { shift: -0.16, mirrored: false, door: 0, gliders: 1, trailer: true, tower: false, seed: 0 };
  const r = (channel: number) => hash(seed, index, channel);
  const tower = r(935) < 0.4;
  return {
    shift: -0.2 + 0.3 * r(930),
    mirrored: r(931) < 0.5,
    door: Math.floor(r(932) * 6),
    gliders: 1 + Math.floor(r(933) * 2),
    trailer: r(934) < 0.6,
    tower,
    seed: 1 + Math.floor(r(936) * 9999),
  };
}
