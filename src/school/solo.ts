import { landing } from './landing';
import { told, type FlightLesson } from './lesson';

/** Platzhalter, bis die Lektion gebaut ist */
export const solo: FlightLesson = { ...landing, ...told('solo') };
