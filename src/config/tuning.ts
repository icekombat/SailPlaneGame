/**
 * Alle Werte zum Abstimmen des Spielgefühls.
 *
 * Einheiten: Strecken in Metern, Zeiten in echten Sekunden. Die Zeit im Spiel
 * läuft gerafft, darum sind Geschwindigkeiten viel höher als in Wirklichkeit.
 * Für die Anzeige rechnet `display` sie in glaubwürdige Werte um.
 */
export const TUNING = {
  step: 1 / 120,

  day: {
    startHour: 11,
    endHour: 20.5,
    /** Echte Sekunden pro Spielstunde. */
    secondsPerHour: 26,
  },

  flight: {
    gravity: 1000,
    /** Geschwindigkeit des besten Gleitens. */
    bestSpeed: 460,
    bestGlide: 18,
    /** Sollfahrt als Vielfaches von bestSpeed. */
    pullRatio: 0.68,
    pushRatio: 1.95,
    maxPitch: 0.6,
    pitchResponse: 5,
    stickGain: 0.9,
    trimGain: 0.4,
    brakeDrag: 0.28,
  },

  launch: {
    height: 520,
    length: 760,
    /** Bogenmaß pro Sekunde auf der Startkurve. */
    rate: 0.52,
    /** Hier reißt das Seil von selbst ab. */
    autoRelease: 2.0,
    releaseWindow: 0.6,
    speedBonus: 230,
  },

  circle: {
    radius: 110,
    period: 2.1,
    speed: 330,
    sink: 30,
    brakeSink: 150,
    tapCooldown: 0.9,
    centredDistance: 42,
    shiftPerfect: 115,
    shiftGood: 70,
    shiftBad: 45,
    exitSpeed: 400,
  },

  air: {
    cellSize: 2700,
    jitter: 650,
    emptyChance: 0.12,
    strength: 158,
    radius: 128,
    /** Seitlicher Versatz des Kerns beim Einkreisen, in Kreisradien. Macht Zentrieren wichtig. */
    minOffset: 0.85,
    maxOffset: 1.5,
    ringSink: 16,
    ambientSink: 7,
    /** Sinken unter zerfallenden Wolken, als Anteil der Bartstärke. */
    decaySink: 0.25,
    minPeriod: 60,
    maxPeriod: 95,
    coreDrift: 55,
  },

  /** Schräg stehende Bärte: Versatz zwischen Boden und Wolkenbasis bei normalem Wind */
  drift: { lean: 320 },
  /** Zeitkonstante des trägen Varios in Sekunden */
  lag: { seconds: 0.3 },
  torn: {
    radius: 0.86,
    strength: 1.08,
    ringSink: 2.5,
    /** Schwankung der Bartstärke durch Böen, als Anteil */
    gust: 0.28,
    gustRate: 1.4,
  },
  stall: {
    /** Zu langsam unterhalb dieses Anteils von bestSpeed. Voll gezogen pendelt sich pullRatio ein. */
    ratio: 0.72,
    /** So lange schüttelt es, bevor die Strömung abreißt */
    warning: 1,
    seconds: 0.9,
    sink: 95,
    /** Darunter wird gelandet */
    minHeight: 110,
  },
  veil: {
    /** Höchstens einmal je so viele Sekunden */
    every: 72,
    chance: 0.8,
    length: 32,
    ramp: 7,
    /** Was von der Thermik übrig bleibt */
    left: 0.4,
  },

  ridge: {
    /** Abstand vom vorigen Flugplatz */
    legOffset: 4200,
    minLength: 4600,
    maxLength: 6400,
    minHeight: 230,
    maxHeight: 340,
    ramp: 1700,
    /** Steigen dicht am Hang; genug für zügigen Flug ohne Höhenverlust */
    lift: 74,
    slopeLift: 260,
    fullBand: 150,
    topBand: 390,
  },

  street: {
    legOffset: 4400,
    minLength: 5200,
    maxLength: 7200,
    cloudSpacing: 760,
    /** Genug, um bei zügigem Tempo die Höhe zu halten */
    lift: 58,
    /** Anteil der Wolkenbasis, ab dem es zu tragen beginnt und voll trägt */
    lowest: 0.42,
    fullFrom: 0.66,
  },

  shower: {
    legOffset: 12400,
    halfWidth: 850,
    /** Breite des Aufwinds vor dem Regen */
    front: 650,
    period: 72,
    sink: 125,
    lift: 105,
  },

  world: {
    startX: -600,
    airfieldSpacing: 16000,
    airfieldJitter: 1500,
    airfieldHalfLength: 850,
    segmentSize: 1300,
  },

  landing: {
    /** Gemessen an brakeDrag: Meter Strecke pro Meter Höhe mit vollen Klappen, dazu das Abfangen */
    brakeReach: 2.8,
    flare: 300,
    crashSink: 200,
    softSink: 75,
    rolloutTime: 1.6,
    crashTime: 1.3,
  },

  scoring: {
    pointsPerKm: 10,
    airfieldBonusStep: 0.25,
    outlandingFactor: 1,
    crashFactor: 0.5,
    softLandingPoints: 50,
  },

  display: {
    speedToKmh: 1 / 4.8,
    climbToMs: 1 / 20,
  },
} as const;
