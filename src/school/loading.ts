import { REGIONS } from '../config/regions';
import { told, type WorkshopLesson } from './lesson';

/** Platzhalter, bis die Lektion gebaut ist */
export const loading: WorkshopLesson = { ...told('loading'), kind: 'workshop', weather: 'cumulus', seed: 7, region: REGIONS.heide };
