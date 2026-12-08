"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppSettings,
  Note,
  SidebarFilter,
  TagColor,
} from "@/types/note";
import {
  createBlock,
  createId,
  DEFAULT_SETTINGS,
  loadAllData,
  persistAllNotes,
  persistNote,
  persistSettings,
  persistTagColors,
  removeNoteFromDb,
} from "@/lib/storage";
import { getNotePlainText } from "@/lib/markdown";
import { CharmItem, DanglingCharms } from "@/components/DanglingCharms";
import { PaperEditor } from "@/components/PaperEditor";
import { WrenBird } from "@/components/WrenBird";
import { BackupModal } from "@/components/BackupModal";
import {
  BirdBadgeIcon,
  MenuIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SunMoonIcon,
} from "@/components/Icons";

const CHARM_COLORS: TagColor[] = [
  "terracotta",
  "sky",
  "forest",
  "amber",
  "plum",
  "teal",
];

const CHARM_LENGTHS = [24, 38, 18, 34, 26, 40];

export default function HomePage() {
  const [loaded, setLoaded] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [tagColors, setTagColors] = useState<Record<string, TagColor>>({});
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<SidebarFilter>({ kind: "all" });
  const [backupOpen, setBackupOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [swReady, setSwReady] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [birdReaction, setBirdReaction] = useState<{
    id: number;
    text: string;
  } | null>(null);

  const typingTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const triggerBirdReaction = useCallback((text: string) => {
    setBirdReaction({ id: Date.now(), text });
  }, []);

  const markTypingActivity = useCallback(() => {
    setIsTyping(true);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => setIsTyping(false), 3200);
  }, []);

  // Load notes + settings from IndexedDB
  useEffect(() => {
    let active = true;
    loadAllData().then((data) => {
      if (!active) return;
      setNotes(data.notes);
      setTagColors(data.tagColors);
      setSettings(data.settings);
      const firstActive =
        data.notes.find((n) => !n.trashed && !n.archived) ?? data.notes[0] ?? null;
      setActiveNoteId(firstActive?.id ?? null);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Register Service Worker & track online status
  useEffect(() => {
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then(() => setSwReady(true))
        .catch(() => {});
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Apply theme attribute
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme);
  }, [settings.theme]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      persistSettings(next);
      return next;
    });
  }, []);

  // Auto-assign colors to any newly introduced tags
  const ensureTagColors = useCallback(
    (tags: string[]) => {
      let changed = false;
      const next = { ...tagColors };
      let idx = Object.keys(next).length;
      for (const t of tags) {
        if (!next[t]) {
          next[t] = CHARM_COLORS[idx % CHARM_COLORS.length];
          idx += 1;
          changed = true;
        }
      }
      if (changed) {
        setTagColors(next);
        persistTagColors(next);
      }
    },
    [tagColors]
  );

  const handleCreateNote = useCallback(() => {
    const now = Date.now();
    const initialTags = filter.kind === "tag" ? [filter.tag] : [];
    const created: Note = {
      id: createId("note"),
      title: "",
      blocks: [createBlock("paragraph", "")],
      tags: initialTags,
      pinned: filter.kind === "pinned",
      archived: false,
      trashed: false,
      paperTint: "cream",
      createdAt: now,
      updatedAt: now,
    };
    setNotes((prev) => [created, ...prev]);
    persistNote(created);
    setActiveNoteId(created.id);
    if (filter.kind === "trash" || filter.kind === "archive") {
      setFilter({ kind: "all" });
    }
    triggerBirdReaction("fresh sheet!");
  }, [filter, triggerBirdReaction]);

  const handleChangeNote = useCallback(
    (updated: Note) => {
      setNotes((prev) =>
        prev.map((n) => (n.id === updated.id ? updated : n))
      );
      persistNote(updated);
      ensureTagColors(updated.tags);
    },
    [ensureTagColors]
  );

  const handleDuplicateNote = useCallback(
    (source: Note) => {
      const now = Date.now();
      const copy: Note = {
        ...source,
        id: createId("note"),
        title: source.title ? `${source.title} (copy)` : "Untitled (copy)",
        pinned: false,
        blocks: source.blocks.map((b) => ({ ...b, id: createId("blk") })),
        createdAt: now,
        updatedAt: now,
      };
      setNotes((prev) => [copy, ...prev]);
      persistNote(copy);
      setActiveNoteId(copy.id);
      notify("Duplicated note");
    },
    [notify]
  );

  const handleTrashNote = useCallback(
    (noteId: string) => {
      setNotes((prev) =>
        prev.map((n) => {
          if (n.id !== noteId) return n;
          const next = { ...n, trashed: true, pinned: false, updatedAt: Date.now() };
          persistNote(next);
          return next;
        })
      );
      notify("Moved to Trash");
    },
    [notify]
  );

  const handleRestoreNote = useCallback(
    (noteId: string) => {
      setNotes((prev) =>
        prev.map((n) => {
          if (n.id !== noteId) return n;
          const next = { ...n, trashed: false, archived: false, updatedAt: Date.now() };
          persistNote(next);
          return next;
        })
      );
      notify("Restored note");
    },
    [notify]
  );

  const handleDeleteForever = useCallback(
    (noteId: string) => {
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      removeNoteFromDb(noteId);
      setActiveNoteId((curr) => (curr === noteId ? null : curr));
      notify("Deleted permanently");
    },
    [notify]
  );

  const handleEmptyTrash = useCallback(() => {
    const trashedIds = notes.filter((n) => n.trashed).map((n) => n.id);
    if (trashedIds.length === 0) return;
    setNotes((prev) => prev.filter((n) => !n.trashed));
    for (const id of trashedIds) removeNoteFromDb(id);
    if (activeNoteId && trashedIds.includes(activeNoteId)) {
      setActiveNoteId(null);
    }
    notify(`Emptied ${trashedIds.length} note(s) from Trash`);
  }, [notes, activeNoteId, notify]);

  const handleImportNotes = useCallback(
    (
      imported: Note[],
      newTagColors: Record<string, TagColor>,
      mode: "merge" | "replace"
    ) => {
      const mergedColors = { ...tagColors, ...newTagColors };
      setTagColors(mergedColors);
      persistTagColors(mergedColors);

      if (mode === "replace") {
        setNotes(imported);
        persistAllNotes(imported);
        setActiveNoteId(imported[0]?.id ?? null);
        return;
      }

      setNotes((prev) => {
        const byId = new Map(prev.map((n) => [n.id, n]));
        for (const item of imported) {
          byId.set(item.id, item);
        }
        const combined = Array.from(byId.values()).sort(
          (a, b) => b.updatedAt - a.updatedAt
        );
        persistAllNotes(combined);
        return combined;
      });
      if (imported[0]) setActiveNoteId(imported[0].id);
    },
    [tagColors]
  );

  // Build dangling tag charms from active non-trashed notes
  const charms = useMemo<CharmItem[]>(() => {
    const counts = new Map<string, number>();
    for (const n of notes) {
      if (n.trashed) continue;
      for (const t of n.tags) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag, count], idx) => ({
        tag,
        count,
        color: tagColors[tag] ?? CHARM_COLORS[idx % CHARM_COLORS.length],
        baseLength: CHARM_LENGTHS[idx % CHARM_LENGTHS.length],
      }));
  }, [notes, tagColors]);

  // Filtered and sorted notes for sidebar
  const visibleNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (filter.kind === "trash") return n.trashed;
        if (n.trashed) return false;
        if (filter.kind === "archive") return n.archived;
        if (n.archived) return false;
        if (filter.kind === "pinned") return n.pinned;
        if (filter.kind === "todos") {
          return n.blocks.some((b) => b.type === "todo");
        }
        if (filter.kind === "tag") {
          return n.tags.includes(filter.tag);
        }
        return true;
      })
      .filter((n) => {
        if (!q) return true;
        const text = getNotePlainText(n).toLowerCase();
        const tags = n.tags.join(" ").toLowerCase();
        return text.includes(q) || tags.includes(q);
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [notes, filter, searchQuery]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) ?? visibleNotes[0] ?? null,
    [notes, activeNoteId, visibleNotes]
  );

  // Quick keyboard shortcut for new note
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        handleCreateNote();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleCreateNote]);

  const activeCharmTag = filter.kind === "tag" ? filter.tag : null;

  return (
    <div className={`wren-shell ${settings.showGrid ? "with-grid" : ""}`}>
      {/* Top Navigation Bar */}
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="sketch-btn icon-only"
            onClick={() => updateSettings({ sidebarOpen: !settings.sidebarOpen })}
            aria-label="Toggle sidebar"
            title="Toggle note list"
          >
            <MenuIcon />
          </button>

          <div className="brand-mark">
            <span>Wrennote</span>
            <span className="brand-subtitle">
              {isOnline ? (swReady ? "Offline Ready" : "Local Device") : "Offline Mode"}
            </span>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="sketch-btn primary"
            onClick={handleCreateNote}
          >
            <PlusIcon />
            New note
          </button>

          <button
            type="button"
            className={`sketch-btn ${settings.birdEnabled ? "active" : ""}`}
            onClick={() => updateSettings({ birdEnabled: !settings.birdEnabled })}
            title={settings.birdEnabled ? "Shoo the wren bird" : "Call the wren bird back"}
          >
            <BirdBadgeIcon active={settings.birdEnabled} />
            {settings.birdEnabled ? "Wren" : "No Wren"}
          </button>

          <button
            type="button"
            className={`sketch-btn ${settings.soundEnabled ? "active" : ""}`}
            onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
            title="Toggle gentle chirp & spring sounds"
          >
            {settings.soundEnabled ? "♪ Sound" : "Muted"}
          </button>

          <button
            type="button"
            className="sketch-btn icon-only"
            onClick={() =>
              updateSettings({
                theme: settings.theme === "paper" ? "twilight" : "paper",
              })
            }
            title="Switch between Warm Paper & Twilight Olive"
            aria-label="Toggle theme"
          >
            <SunMoonIcon dark={settings.theme === "twilight"} />
          </button>

          <button
            type="button"
            className="sketch-btn"
            onClick={() => setBackupOpen(true)}
          >
            Backup / Offline
          </button>
        </div>
      </header>

      {/* Paperwren-inspired Dangling Springy Tag Charms */}
      <DanglingCharms
        charms={charms}
        activeTag={activeCharmTag}
        soundEnabled={settings.soundEnabled}
        onSelectTag={(tag) =>
          setFilter(tag ? { kind: "tag", tag } : { kind: "all" })
        }
      />

      {/* Main 2-Pane Workspace */}
      <main className="workspace-body">
        <aside
          className={`sidebar ${settings.sidebarOpen ? "" : "collapsed"}`}
          data-wren-perch="sidebar-top"
          data-wren-align="right"
        >
          <div className="sidebar-top">
            <div className="search-box">
              <span className="search-icon">
                <SearchIcon />
              </span>
              <input
                type="text"
                className="search-input"
                placeholder="Search notes or #tags..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                >
                  ×
                </button>
              )}
            </div>

            <div className="filter-pills">
              <button
                type="button"
                className={`filter-pill ${filter.kind === "all" ? "active" : ""}`}
                onClick={() => setFilter({ kind: "all" })}
              >
                All
              </button>
              <button
                type="button"
                className={`filter-pill ${filter.kind === "pinned" ? "active" : ""}`}
                onClick={() => setFilter({ kind: "pinned" })}
              >
                Pinned
              </button>
              <button
                type="button"
                className={`filter-pill ${filter.kind === "todos" ? "active" : ""}`}
                onClick={() => setFilter({ kind: "todos" })}
              >
                Todos
              </button>
              <button
                type="button"
                className={`filter-pill ${filter.kind === "archive" ? "active" : ""}`}
                onClick={() => setFilter({ kind: "archive" })}
              >
                Archive
              </button>
              <button
                type="button"
                className={`filter-pill ${filter.kind === "trash" ? "active" : ""}`}
                onClick={() => setFilter({ kind: "trash" })}
              >
                Trash
              </button>
              {filter.kind === "tag" && (
                <button
                  type="button"
                  className="filter-pill active"
                  onClick={() => setFilter({ kind: "all" })}
                >
                  #{filter.tag} ×
                </button>
              )}
            </div>

            {filter.kind === "trash" && visibleNotes.length > 0 && (
              <button
                type="button"
                className="sketch-btn"
                style={{ color: "var(--tag-terracotta)", justifyContent: "center" }}
                onClick={handleEmptyTrash}
              >
                Empty Trash ({visibleNotes.length})
              </button>
            )}
          </div>

          <div className="notes-list">
            {!loaded ? (
              <div style={{ padding: "18px", color: "var(--ink-faint)", fontSize: "0.84rem" }}>
                Opening your local notebook...
              </div>
            ) : visibleNotes.length === 0 ? (
              <div style={{ padding: "18px", color: "var(--ink-faint)", fontSize: "0.84rem", lineHeight: 1.5 }}>
                Nothing here yet. No ads, no 7-day trial — just click <strong>New note</strong> when ready.
              </div>
            ) : (
              visibleNotes.map((item) => {
                const snippet = item.blocks
                  .map((b) => b.text)
                  .filter(Boolean)
                  .join(" ")
                  .slice(0, 90);
                const isSelected = activeNote?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`note-list-item ${isSelected ? "active" : ""}`}
                    onClick={() => {
                      setActiveNoteId(item.id);
                      if (typeof window !== "undefined" && window.innerWidth <= 860) {
                        updateSettings({ sidebarOpen: false });
                      }
                    }}
                  >
                    <div className="note-item-title-row">
                      <span className="note-item-title">
                        {item.title.trim() || "Untitled note"}
                      </span>
                      {item.pinned && (
                        <span style={{ color: "var(--ink-accent)" }}>
                          <PinIcon filled />
                        </span>
                      )}
                    </div>
                    <div className="note-item-snippet">
                      {snippet || "Empty page..."}
                    </div>
                    <div className="note-item-meta">
                      <div className="note-item-tags">
                        {item.tags.slice(0, 3).map((t) => (
                          <span key={t} className="mini-tag-dot">
                            #{t}
                          </span>
                        ))}
                      </div>
                      <span>
                        {new Date(item.updatedAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div
            className="sidebar-footer"
            data-wren-perch="sidebar-footer"
            data-wren-align="right"
          >
            <span>{notes.filter((n) => !n.trashed).length} local notes</span>
            <button
              type="button"
              className="filter-pill"
              onClick={() => updateSettings({ showGrid: !settings.showGrid })}
            >
              {settings.showGrid ? "Grid: On" : "Grid: Off"}
            </button>
          </div>
        </aside>

        {/* Active Paper Editor */}
        <section className="editor-stage">
          {activeNote ? (
            <PaperEditor
              note={activeNote}
              tagColors={tagColors}
              soundEnabled={settings.soundEnabled}
              onChangeNote={handleChangeNote}
              onDuplicateNote={handleDuplicateNote}
              onTrashNote={handleTrashNote}
              onRestoreNote={handleRestoreNote}
              onDeleteForever={handleDeleteForever}
              onTypingActivity={markTypingActivity}
              onBirdReaction={triggerBirdReaction}
            />
          ) : (
            <div
              className="paper-sheet"
              data-wren-perch="paper-top"
              data-wren-align="right"
              style={{
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                padding: "32px",
              }}
            >
              <h2 style={{ margin: "0 0 8px", color: "var(--ink-accent)" }}>
                One quiet notebook.
              </h2>
              <p
                style={{
                  margin: "0 0 18px",
                  maxWidth: "360px",
                  color: "var(--ink-muted)",
                  lineHeight: 1.5,
                }}
              >
                No accounts. No ads. Nothing in your way. Everything stays right here on
                your device.
              </p>
              <button
                type="button"
                className="sketch-btn primary"
                onClick={handleCreateNote}
              >
                <PlusIcon />
                Write your first note
              </button>
            </div>
          )}
        </section>
      </main>

      {/* Autonomous Perched & Flying Wren Companion */}
      <WrenBird
        enabled={settings.birdEnabled}
        soundEnabled={settings.soundEnabled}
        isTyping={isTyping}
        reaction={birdReaction}
      />

      {backupOpen && (
        <BackupModal
          notes={notes}
          tagColors={tagColors}
          onClose={() => setBackupOpen(false)}
          onImportNotes={handleImportNotes}
          onNotify={notify}
        />
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
}
