/**
 * Eigene Musik vom Gerät. Die Dateien liegen nur in IndexedDB dieses Browsers und werden nie
 * verschickt. Abgespielt wird über ein <audio>-Element mit Objekt-URL, damit auch lange
 * Stücke nicht ganz in den Speicher entpackt werden.
 */
export interface Track {
  id: number;
  name: string;
  size: number;
  blob: Blob;
}

/** Pegel der eigenen Dateien. Fertig abgemischte Musik ist viel lauter als die im Spiel. */
export const OWN_GAIN = 0.1;

const DB = 'sailplane-music';
const STORE = 'tracks';
const AUDIO_NAME = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|weba|webm)$/i;

export const looksLikeAudio = (file: { name: string; type: string }): boolean => file.type.startsWith('audio/') || AUDIO_NAME.test(file.name);

/** Reihenfolge eines Durchgangs, gemischt nach Fisher und Yates */
export function playOrder(ids: readonly number[], shuffle: boolean, rand: () => number): number[] {
  const order = [...ids];
  if (shuffle) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  return order;
}

export interface AddResult {
  added: number;
  /** Namen der Dateien, die sich nicht abspielen lassen */
  broken: string[];
  /** Namen der Dateien, für die kein Platz mehr war */
  full: string[];
  /** Ohne IndexedDB hält die Liste nur bis zum Schließen der Seite. */
  temporary: boolean;
}

export interface TrackStore {
  all(): Promise<Track[]>;
  /** Wirft, wenn der Speicher voll ist */
  put(track: Omit<Track, 'id'>): Promise<number>;
  delete(id: number): Promise<void>;
}

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function openStore(): Promise<TrackStore> {
  const opening = indexedDB.open(DB, 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
  const database = await request(opening);
  /** Ein voller Speicher meldet sich erst beim Abschluss, darum wird darauf gewartet. */
  const write = <T>(act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
    new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readwrite');
      const r = act(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(r.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error ?? r.error);
    });
  return {
    all: () => request(database.transaction(STORE).objectStore(STORE).getAll() as IDBRequest<Track[]>),
    put: (track) => write((s) => s.add(track)) as Promise<number>,
    delete: async (id) => void (await write((s) => s.delete(id))),
  };
}

/** Ersatz, wenn der Browser nichts speichern lässt, etwa im privaten Fenster */
export function memoryStore(): TrackStore {
  const tracks = new Map<number, Track>();
  let next = 1;
  return {
    all: async () => [...tracks.values()],
    put: async (track) => {
      tracks.set(next, { ...track, id: next });
      return next++;
    },
    delete: async (id) => void tracks.delete(id),
  };
}

/** Kann der Browser die Datei öffnen? Antwortet er nicht, zeigt es sich beim Abspielen. */
function playable(file: Blob): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = new Audio();
    const url = URL.createObjectURL(file);
    const done = (ok: boolean) => {
      clearTimeout(timer);
      probe.onloadedmetadata = probe.onerror = null;
      probe.removeAttribute('src');
      URL.revokeObjectURL(url);
      resolve(ok);
    };
    const timer = setTimeout(() => done(true), 4000);
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => done(true);
    probe.onerror = () => done(false);
    probe.src = url;
  });
}

export class Library {
  tracks: Track[] = [];
  temporary = false;
  private store: Promise<TrackStore> | null = null;

  constructor(private readonly open: () => Promise<TrackStore> = openStore, private readonly check = playable) {}

  private async ready(): Promise<TrackStore> {
    this.store ??= this.open()
      .then(async (store) => {
        this.tracks = await store.all();
        return store;
      })
      .catch(() => {
        this.temporary = true;
        return memoryStore();
      });
    return this.store;
  }

  async load(): Promise<void> {
    await this.ready();
  }

  async add(files: readonly File[]): Promise<AddResult> {
    const store = await this.ready();
    const result: AddResult = { added: 0, broken: [], full: [], temporary: this.temporary };
    for (const file of files) {
      if (!looksLikeAudio(file) || file.size === 0 || !(await this.check(file))) {
        result.broken.push(file.name);
        continue;
      }
      const track = { name: file.name.replace(AUDIO_NAME, ''), size: file.size, blob: file };
      try {
        const id = await store.put(track);
        this.tracks.push({ ...track, id });
        result.added++;
      } catch {
        result.full.push(file.name);
      }
    }
    return result;
  }

  async remove(id: number): Promise<void> {
    const store = await this.ready();
    await store.delete(id).catch(() => {});
    this.tracks = this.tracks.filter((t) => t.id !== id);
  }
}

/** Spielt die Liste der Reihe nach oder gemischt, immer wieder von vorn. */
export class OwnPlayer {
  private element: HTMLAudioElement | null = null;
  private url = '';
  private order: number[] = [];
  private current: number | null = null;
  private wanted = false;
  /** Der Browser hat das Abspielen ohne Eingabe verweigert. */
  private blocked = false;
  private starting = false;
  shuffle = false;
  /** Titel, die beim Abspielen gescheitert sind */
  readonly broken = new Set<number>();
  onchange: () => void = () => {};

  constructor(readonly library: Library, private readonly rand: () => number = Math.random) {}

  get playing(): Track | null {
    return this.library.tracks.find((t) => t.id === this.current) ?? null;
  }

  /** Legt beim ersten Mal das Element an. `connect` leitet es durch Web Audio. */
  attach(connect: (element: HTMLAudioElement) => void): void {
    if (this.element) return;
    const element = new Audio();
    element.preload = 'auto';
    element.onended = () => this.next();
    element.onerror = () => {
      if (this.current === null) return;
      this.broken.add(this.current);
      this.next();
    };
    this.element = element;
    connect(element);
  }

  private usable(): number[] {
    return this.library.tracks.map((t) => t.id).filter((id) => !this.broken.has(id));
  }

  /** Nach Ändern der Liste oder des Mischens */
  reorder(): void {
    this.order = playOrder(this.usable(), this.shuffle, this.rand);
    if (this.current !== null && !this.library.tracks.some((t) => t.id === this.current)) this.unload();
  }

  private unload(): void {
    this.current = null;
    this.element?.pause();
    this.element?.removeAttribute('src');
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = '';
  }

  private select(id: number): void {
    const track = this.library.tracks.find((t) => t.id === id);
    if (!track || !this.element) return;
    this.unload();
    this.current = id;
    this.url = URL.createObjectURL(track.blob);
    this.element.src = this.url;
    this.onchange();
  }

  /** Ein bestimmter Titel, aus einem Tipp heraus */
  choose(id: number): void {
    this.broken.delete(id);
    this.reorder();
    this.blocked = false;
    this.select(id);
    this.start();
  }

  next(): void {
    const at = this.current === null ? -1 : this.order.indexOf(this.current);
    let following = this.order.slice(at + 1).find((id) => !this.broken.has(id));
    // Am Ende eines gemischten Durchgangs wird neu gemischt.
    if (following === undefined) {
      this.order = playOrder(this.usable(), this.shuffle, this.rand);
      following = this.order[0];
    }
    if (following === undefined) {
      this.unload();
      return this.onchange();
    }
    this.select(following);
    this.start();
  }

  private start(): void {
    const element = this.element;
    if (!this.wanted || this.blocked || this.starting || !element || !element.paused) return;
    if (this.current === null) {
      this.reorder();
      if (this.order.length) this.next();
      return;
    }
    this.starting = true;
    Promise.resolve(element.play())
      .catch((error: DOMException) => {
        if (error?.name === 'NotAllowedError') this.blocked = true;
      })
      .finally(() => {
        this.starting = false;
        if (!this.wanted) element.pause();
      });
  }

  /** Darf in jedem Bild aufgerufen werden. */
  want(on: boolean): void {
    this.wanted = on;
    if (on) this.start();
    else if (this.element && !this.element.paused) this.element.pause();
  }

  /** Nach einer Eingabe darf der Browser wieder. */
  unblock(): void {
    this.blocked = false;
    if (this.wanted) this.start();
  }
}
