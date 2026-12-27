import { ACOUSTIC } from './acoustic';
import { CALM } from './calm';
import { ELECTRONIC } from './electronic';
import type { Style, StyleId } from './types';

export type { StyleId } from './types';

export const STYLES: Record<StyleId, Style> = { calm: CALM, acoustic: ACOUSTIC, electronic: ELECTRONIC };
export const isStyle = (id: string): id is StyleId => id in STYLES;
