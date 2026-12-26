/** Nur im Netz oder auf dem eigenen Rechner, nicht bei einer per Doppelklick geöffneten Datei */
export const canWorkOffline = (protocol: string, hostname: string): boolean =>
  protocol === 'https:' || (protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(hostname));

/** Nach dem ersten Besuch läuft das fertige Spiel auch ohne Netz, siehe public/sw.js. */
export function registerOffline(): void {
  if (!import.meta.env.PROD || !canWorkOffline(location.protocol, location.hostname)) return;
  try {
    // Fehlt sw.js neben der Seite oder verbietet der Rahmen es, läuft das Spiel eben nur mit Netz.
    navigator.serviceWorker?.register('./sw.js').catch(() => {});
  } catch {
    /* in abgeschotteten Rahmen wirft schon der Zugriff */
  }
}
