import { TUNING } from '../config/tuning';
import { smoothstep } from '../core/math';
import { hash } from '../core/random';
import { legFeature, regionOnLeg, type Land } from '../world/ridges';

const S = TUNING.street;

/** Aufgereihte Wolken mit einem durchgehenden Aufwindband darunter. */
export interface Street {
  index: number;
  from: number;
  to: number;
  strength: number;
}

export function streetOnLeg(land: Land, index: number): Street | null {
  if (legFeature(land, index) !== 'street') return null;
  const { seed } = land;
  const { minLength, maxLength } = regionOnLeg(land, index).street;
  const length = minLength + (maxLength - minLength) * hash(seed, index, 241);
  const from = index * TUNING.world.airfieldSpacing + S.legOffset + hash(seed, index, 242) * 1500;
  return { index, from, to: from + length, strength: 0.9 + 0.2 * hash(seed, index, 243) };
}

export function streetAt(land: Land, x: number): Street | null {
  const street = streetOnLeg(land, Math.floor(x / TUNING.world.airfieldSpacing));
  return street && x >= street.from && x <= street.to ? street : null;
}

/** Steigen unter der Straße. Es trägt nur weit oben, wer tief ankommt, muss erst kurbeln. */
export function streetLift(land: Land, x: number, alt: number, base: number, power: number): number {
  const street = streetAt(land, x);
  if (!street) return 0;
  const along = smoothstep(street.from, street.from + 500, x) * (1 - smoothstep(street.to - 500, street.to, x));
  const height = smoothstep(base * S.lowest, base * S.fullFrom, alt) * (1 - smoothstep(base - 70, base, alt));
  const pulse = 1 + 0.25 * Math.cos((2 * Math.PI * (x - street.from)) / S.cloudSpacing);
  return S.lift * street.strength * along * height * pulse * Math.min(1, power * 1.2);
}

/** Mittelpunkte der Wolken einer Straße. */
export function streetClouds(street: Street): number[] {
  const out: number[] = [];
  for (let x = street.from + S.cloudSpacing / 2; x < street.to; x += S.cloudSpacing) out.push(x);
  return out;
}
