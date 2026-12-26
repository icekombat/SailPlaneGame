/** Hält den Bildschirm während des Flugs wach. Kann oder will das Gerät nicht, bleibt alles, wie es ist. */
let wanted = false;
let busy = false;
let lock: WakeLockSentinel | null = null;

/** Darf in jedem Bild aufgerufen werden, gefragt wird nur bei einem Wechsel. */
export function keepAwake(on: boolean): void {
  if (on === wanted) return;
  wanted = on;
  void settle();
}

async function settle(): Promise<void> {
  if (busy || !navigator.wakeLock) return;
  busy = true;
  try {
    // Beim Verlassen der Seite gibt der Browser die Sperre selbst frei, dann ist sie nur noch „released“.
    while (wanted !== (lock !== null && !lock.released)) {
      if (wanted) lock = await navigator.wakeLock.request('screen');
      else await lock?.release();
    }
  } catch {
    // Etwa im Energiesparmodus: Beim nächsten Flug wird wieder gefragt.
    lock = null;
  }
  busy = false;
}
