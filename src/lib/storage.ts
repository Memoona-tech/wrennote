import { AppSettings, Note, NoteBlock, TagColor } from "@/types/note";

const DB_NAME = "wrennote-db";
const DB_VERSION = 1;
const NOTES_STORE = "notes";
const META_STORE = "meta";

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "paper",
  birdEnabled: true,
  soundEnabled: false,
  sidebarOpen: true,
  showGrid: true,
};

export function createId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createBlock(
  type: NoteBlock["type"] = "paragraph",
  text = "",
  checked = false
): NoteBlock {
  return {
    id: createId("blk"),
    type,
    text,
    ...(type === "todo" ? { checked } : {}),
  };
}

export function createWelcomeNotes(): { notes: Note[]; tagColors: Record<string, TagColor> } {
  const now = Date.now();
  const welcome: Note = {
    id: createId("note"),
    title: "Welcome to Wrennote",
    pinned: true,
    archived: false,
    trashed: false,
    paperTint: "cream",
    tags: ["welcome", "ideas"],
    createdAt: now - 3600_000,
    updatedAt: now - 120_000,
    blocks: [
      createBlock(
        "paragraph",
        "A quiet, lazy free-hand notebook that lives entirely on your device. No accounts, no tracking, no cloud nagging."
      ),
      createBlock("h2", "Things to try right now"),
      createBlock("todo", "Pull one of the dangling tag charms at the top and let it spring back", false),
      createBlock("todo", "Click the little teal wren bird to hear a chirp or send it flying", false),
      createBlock("todo", "Type `# `, `[] `, `- `, or `> ` at the start of a line for instant formatting", false),
      createBlock("quote", "Someone sent you a reminder. Your phone didn't ask for a 7-day free trial."),
      createBlock("h2", "Offline on Android & Windows"),
      createBlock(
        "bullet",
        "Everything saves automatically to IndexedDB right inside your browser."
      ),
      createBlock(
        "bullet",
        "Tap Add to Home Screen on Android or Install App on Windows to open it completely offline anytime."
      ),
      createBlock(
        "bullet",
        "Use Export Backup (.json) or Export .md in the top menu to move notes between devices."
      ),
    ],
  };

  const grocery: Note = {
    id: createId("note"),
    title: "Lazy Sunday errands",
    pinned: false,
    archived: false,
    trashed: false,
    paperTint: "sand",
    tags: ["errands", "quick"],
    createdAt: now - 7200_000,
    updatedAt: now - 3600_000,
    blocks: [
      createBlock("todo", "Fresh coffee beans", true),
      createBlock("todo", "Sourdough loaf", false),
      createBlock("todo", "Notebook pens that don't smudge", false),
      createBlock("paragraph", "Maybe take the long walk back through the park."),
    ],
  };

  return {
    notes: [welcome, grocery],
    tagColors: {
      welcome: "forest",
      ideas: "amber",
      errands: "terracotta",
      quick: "sky",
    },
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this environment."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(NOTES_STORE)) {
        db.createObjectStore(NOTES_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
  });
}

export async function loadAllData(): Promise<{
  notes: Note[];
  tagColors: Record<string, TagColor>;
  settings: AppSettings;
}> {
  try {
    const db = await openDatabase();
    const tx = db.transaction([NOTES_STORE, META_STORE], "readonly");
    const notesReq = tx.objectStore(NOTES_STORE).getAll();
    const tagColorsReq = tx.objectStore(META_STORE).get("tagColors");
    const settingsReq = tx.objectStore(META_STORE).get("settings");
    const initializedReq = tx.objectStore(META_STORE).get("initialized");

    const result = await new Promise<{
      notes: Note[];
      tagColors: Record<string, TagColor>;
      settings: AppSettings;
      initialized: boolean;
    }>((resolve, reject) => {
      tx.oncomplete = () => {
        resolve({
          notes: (notesReq.result as Note[]) ?? [],
          tagColors: (tagColorsReq.result as Record<string, TagColor>) ?? {},
          settings: {
            ...DEFAULT_SETTINGS,
            ...((settingsReq.result as Partial<AppSettings>) ?? {}),
          },
          initialized: Boolean(initializedReq.result),
        });
      };
      tx.onerror = () => reject(tx.error ?? new Error("Failed reading IndexedDB"));
    });
    db.close();

    if (!result.initialized && result.notes.length === 0) {
      const seed = createWelcomeNotes();
      await saveInitialSeed(seed.notes, seed.tagColors, result.settings);
      return {
        notes: seed.notes,
        tagColors: seed.tagColors,
        settings: result.settings,
      };
    }

    return {
      notes: result.notes.sort((a, b) => b.updatedAt - a.updatedAt),
      tagColors: result.tagColors,
      settings: result.settings,
    };
  } catch {
    const seed = createWelcomeNotes();
    return {
      notes: seed.notes,
      tagColors: seed.tagColors,
      settings: DEFAULT_SETTINGS,
    };
  }
}

async function saveInitialSeed(
  notes: Note[],
  tagColors: Record<string, TagColor>,
  settings: AppSettings
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction([NOTES_STORE, META_STORE], "readwrite");
  const notesStore = tx.objectStore(NOTES_STORE);
  const metaStore = tx.objectStore(META_STORE);
  for (const n of notes) {
    notesStore.put(n);
  }
  metaStore.put(tagColors, "tagColors");
  metaStore.put(settings, "settings");
  metaStore.put(true, "initialized");
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function persistNote(note: Note): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction([NOTES_STORE, META_STORE], "readwrite");
    tx.objectStore(NOTES_STORE).put(note);
    tx.objectStore(META_STORE).put(true, "initialized");
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful no-op when IndexedDB is unavailable
  }
}

export async function persistAllNotes(notes: Note[]): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction([NOTES_STORE, META_STORE], "readwrite");
    const store = tx.objectStore(NOTES_STORE);
    store.clear();
    for (const n of notes) {
      store.put(n);
    }
    tx.objectStore(META_STORE).put(true, "initialized");
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful no-op
  }
}

export async function removeNoteFromDb(noteId: string): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction(NOTES_STORE, "readwrite");
    tx.objectStore(NOTES_STORE).delete(noteId);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful no-op
  }
}

export async function persistTagColors(tagColors: Record<string, TagColor>): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction(META_STORE, "readwrite");
    tx.objectStore(META_STORE).put(tagColors, "tagColors");
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful no-op
  }
}

export async function persistSettings(settings: AppSettings): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction(META_STORE, "readwrite");
    tx.objectStore(META_STORE).put(settings, "settings");
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful no-op
  }
}
