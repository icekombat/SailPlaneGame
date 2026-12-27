import type { Eye } from './stage';

export type Place = 'hangar' | 'school' | 'badges' | 'tour' | 'daily' | 'free' | 'fly' | 'level' | 'radio';

interface Spot {
  x: number;
  z: number;
}

/** Wo alles steht. Querformat und Hochformat haben je ihren eigenen Platz. */
export interface Layout {
  hangar: Spot;
  school: Spot;
  badges: Spot;
  tour: Spot;
  daily: Spot;
  free: Spot;
  fly: Spot;
  level: Spot;
  radio: Spot;
  sock: Spot;
  /** Schautafel mit den Fotos */
  photos: Spot;
  runway: { near: number; far: number };
}

const WIDE: Layout = {
  hangar: { x: 6.5, z: 52 }, school: { x: -26.6, z: 41 }, badges: { x: -9.6, z: 50 }, tour: { x: 19.6, z: 51 },
  daily: { x: 11.8, z: 22.5 }, free: { x: -12.4, z: 23.5 }, fly: { x: 1.6, z: 19 }, level: { x: -5.9, z: 17.8 },
  radio: { x: 8.4, z: 24 }, sock: { x: -34.6, z: 50 }, photos: { x: -6.6, z: 31 }, runway: { near: 15, far: 22 },
};
const TALL: Layout = {
  hangar: { x: 11, z: 68 }, school: { x: -17.4, z: 50 }, badges: { x: -4, z: 62 }, tour: { x: -0.8, z: 39 },
  daily: { x: 6.1, z: 32 }, free: { x: -6.2, z: 29 }, fly: { x: 1, z: 19.5 }, level: { x: -3.9, z: 16 },
  radio: { x: -5.4, z: 20.5 }, sock: { x: 25, z: 80 }, photos: { x: -7.6, z: 34 }, runway: { near: 14.6, far: 23 },
};

export function layoutFor(width: number, height: number): { eye: Eye; layout: Layout; tall: boolean } {
  const tall = height > width * 1.05;
  const focal = tall ? Math.min(width * 1.35, height * 0.63) : Math.min(width * 0.72, height * 1.25);
  const eye: Eye = { width, height, centre: width / 2, horizon: height * (tall ? 0.33 : 0.5), focal, level: tall ? 15 : 4.9 };
  return { eye, layout: tall ? TALL : WIDE, tall };
}
