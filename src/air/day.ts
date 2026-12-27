import type { Region } from '../config/regions';
import { TUNING } from '../config/tuning';
import { curve, smoothstep } from '../core/math';

const STRENGTH = [[11, 0.8], [13, 1.1], [15.5, 1.15], [17.5, 0.8], [18.7, 0.45], [19.6, 0.1], [20, 0]] as const;
const CLOUD_BASE = [[11, 1150], [13, 1450], [15.5, 1750], [18, 1700], [20, 1600]] as const;

export const hourAt = (time: number) =>
  Math.min(TUNING.day.endHour, TUNING.day.startHour + time / TUNING.day.secondsPerHour);

/** Wie stark die Sonne die Thermik zu dieser Stunde antreibt. In manchen Gegenden erwacht sie erst gegen Mittag. */
export const thermalPower = (hour: number, region?: Region) => curve(STRENGTH, hour) * (1 - (region?.late ?? 0) * (1 - smoothstep(11, 14, hour)));
/** Der Wind weht den ganzen Tag und schläft mit dem Sonnenuntergang ganz ein, sonst trüge der Hang die ganze Nacht. */
export const windPower = (hour: number) => curve([[11, 0.95], [14, 1.05], [19.5, 1], [20.5, 0]], hour);
export const cloudBase = (hour: number, region: Region) => curve(CLOUD_BASE, hour) * region.base;
