"use client";

import React, { useRef, useState } from "react";
import { Note, TagColor } from "@/types/note";
import {
  buildBackupBundle,
  downloadTextFile,
  markdownFileToNote,
  noteToMarkdown,
  parseBackupBundle,
  sanitizeFilename,
} from "@/lib/markdown";

interface BackupModalProps {
  notes: Note[];
  tagColors: Record<string, TagColor>;
  onClose: () => void;
  onImportNotes: (
    imported: Note[],
    newTagColors: Record<string, TagColor>,
    mode: "merge" | "replace"
  ) => void;
  onNotify: (msg: string) => void;
}

export function BackupModal({
  notes,
  tagColors,
  onClose,
  onImportNotes,
  onNotify,
}: BackupModalProps) {
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const mdInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceOnImport, setReplaceOnImport] = useState(false);

  const supportsDirectoryPicker =
    typeof window !== "undefined" &&
    "showDirectoryPicker" in window;

  const handleExportJson = () => {
    const content = buildBackupBundle(notes, tagColors);
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `wrennote-backup-${dateStamp}.wrennote.json`,
      content,
      "application/json;charset=utf-8"
    );
    onNotify("Exported full backup (.json)");
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseBackupBundle(text);
    if (!parsed) {
      onNotify("Could not read that backup file.");
      return;
    }
    onImportNotes(
      parsed.notes,
      parsed.tagColors,
      replaceOnImport ? "replace" : "merge"
    );
    onNotify(`Imported ${parsed.notes.length} notes!`);
    e.target.value = "";
  };

  const handleImportMarkdown = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const imported: Note[] = [];
    for (const file of files) {
      const content = await file.text();
      imported.push(markdownFileToNote(file.name, content));
    }
    onImportNotes(imported, {}, "merge");
    onNotify(`Imported ${imported.length} Markdown note(s)!`);
    e.target.value = "";
  };

  const handleExportToFolder = async () => {
    try {
      const picker = (
        window as unknown as {
          showDirectoryPicker?: () => Promise<{
            getFileHandle: (
              name: string,
              opts: { create: boolean }
            ) => Promise<{
              createWritable: () => Promise<{
                write: (data: string) => Promise<void>;
                close: () => Promise<void>;
              }>;
            }>;
          }>;
        }
      ).showDirectoryPicker;
      if (!picker) return;
      const dir = await picker();
      const activeNotes = notes.filter((n) => !n.trashed);
      for (const note of activeNotes) {
        const filename = `${sanitizeFilename(note.title)}-${note.id.slice(-4)}.md`;
        const handle = await dir.getFileHandle(filename, { create: true });
        const writable = await handle.createWritable();
        await writable.write(noteToMarkdown(note));
        await writable.close();
      }
      onNotify(`Saved ${activeNotes.length} .md files to your folder!`);
    } catch {
      // User cancelled picker
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h2 className="modal-title">Device Storage & Backup</h2>
        <p className="modal-desc">
          Everything you write is saved offline inside IndexedDB on this device. Use
          these tools to back up notes or move them between Windows and Android.
        </p>

        <div className="modal-actions-grid">
          <button type="button" className="sketch-btn primary" onClick={handleExportJson}>
            Export Full Backup (.wrennote.json)
          </button>

          <button
            type="button"
            className="sketch-btn"
            onClick={() => jsonInputRef.current?.click()}
          >
            Import Backup (.json)
          </button>

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "0.8rem",
              color: "var(--ink-muted)",
              padding: "2px 4px",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={replaceOnImport}
              onChange={(e) => setReplaceOnImport(e.target.checked)}
            />
            Replace existing notes on JSON import (unchecked = merge safely)
          </label>

          <button
            type="button"
            className="sketch-btn"
            onClick={() => mdInputRef.current?.click()}
          >
            Import Markdown / Text files (.md, .txt)
          </button>

          {supportsDirectoryPicker && (
            <button
              type="button"
              className="sketch-btn"
              onClick={handleExportToFolder}
            >
              Save all notes as .md to a local folder
            </button>
          )}
        </div>

        <div
          style={{
            marginTop: "16px",
            padding: "10px 12px",
            borderRadius: "12px",
            background: "var(--bg-hover)",
            fontSize: "0.78rem",
            lineHeight: 1.45,
            color: "var(--ink-muted)",
          }}
        >
          <strong style={{ color: "var(--ink-primary)" }}>
            Offline &ldquo;Add to Home Screen&rdquo; tip:
          </strong>{" "}
          Open Wrennote once in Chrome/Edge, tap <em>Add to Home screen</em> (Android) or{" "}
          <em>Install app</em> (Windows). Our built-in Service Worker caches the app
          locally so it opens and saves notes with zero internet.
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "14px" }}>
          <button type="button" className="sketch-btn" onClick={onClose}>
            Close
          </button>
        </div>

        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: "none" }}
          onChange={handleImportJson}
        />
        <input
          ref={mdInputRef}
          type="file"
          accept=".md,.markdown,.txt,text/markdown,text/plain"
          multiple
          style={{ display: "none" }}
          onChange={handleImportMarkdown}
        />
      </div>
    </div>
  );
}
