"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BlockType, Note, NoteBlock, TagColor } from "@/types/note";
import { createBlock } from "@/lib/storage";
import {
  blocksToMarkdown,
  downloadTextFile,
  getNoteStats,
  markdownToBlocks,
  noteToMarkdown,
  sanitizeFilename,
} from "@/lib/markdown";
import { playSoftTick } from "@/lib/sound";
import {
  DownloadIcon,
  PinIcon,
  SketchCheckbox,
  SketchDivider,
  TrashIcon,
  TwigAccent,
} from "@/components/Icons";

interface PaperEditorProps {
  note: Note;
  tagColors: Record<string, TagColor>;
  soundEnabled: boolean;
  onChangeNote: (updated: Note, options?: { skipHistory?: boolean }) => void;
  onDuplicateNote: (note: Note) => void;
  onTrashNote: (noteId: string) => void;
  onRestoreNote: (noteId: string) => void;
  onDeleteForever: (noteId: string) => void;
  onTypingActivity: () => void;
  onBirdReaction: (text: string) => void;
}

const TAG_COLOR_ORDER: TagColor[] = [
  "forest",
  "terracotta",
  "sky",
  "amber",
  "plum",
  "teal",
];

const TAG_CSS_VARS: Record<TagColor, string> = {
  terracotta: "var(--tag-terracotta)",
  sky: "var(--tag-sky)",
  forest: "var(--tag-forest)",
  amber: "var(--tag-amber)",
  plum: "var(--tag-plum)",
  teal: "var(--tag-teal)",
};

function renderInlineFormatted(text: string): React.ReactNode[] {
  if (!text) return ["\u00A0"];
  // Tokenize links, code, bold, italic, strikethrough safely without dangerouslySetInnerHTML
  const pattern =
    /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|`[^`]+`|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*]+\*)/g;
  const parts = text.split(pattern);

  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return <code key={idx}>{part.slice(1, -1)}</code>;
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("~~") && part.endsWith("~~") && part.length >= 4) {
      return <del key={idx}>{part.slice(2, -2)}</del>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length >= 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
        >
          {linkMatch[1]}
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function AutoTextarea({
  value,
  placeholder,
  autoFocus,
  textareaRef,
  onChange,
  onKeyDown,
  onFocus,
  onBlur,
}: {
  value: string;
  placeholder?: string;
  autoFocus?: boolean;
  textareaRef: (el: HTMLTextAreaElement | null) => void;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onFocus: () => void;
  onBlur: () => void;
}) {
  const localRef = useRef<HTMLTextAreaElement | null>(null);

  const resize = useCallback(() => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    resize();
  }, [value, resize]);

  return (
    <textarea
      ref={(el) => {
        localRef.current = el;
        textareaRef(el);
        if (el) {
          el.style.height = "auto";
          el.style.height = `${el.scrollHeight}px`;
        }
      }}
      className="block-textarea"
      rows={1}
      value={value}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onChange={(e) => {
        onChange(e);
        resize();
      }}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onBlur={onBlur}
    />
  );
}

export function PaperEditor({
  note,
  tagColors,
  soundEnabled,
  onChangeNote,
  onDuplicateNote,
  onTrashNote,
  onRestoreNote,
  onDeleteForever,
  onTypingActivity,
  onBirdReaction,
}: PaperEditorProps) {
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const [activeBlockId, setActiveBlockId] = useState<string | null>(
    note.blocks[0]?.id ?? null
  );
  const [rawMode, setRawMode] = useState(false);
  const [rawMarkdown, setRawMarkdown] = useState("");
  const [newTagInput, setNewTagInput] = useState("");
  const [undoStack, setUndoStack] = useState<Note[]>([]);
  const [redoStack, setRedoStack] = useState<Note[]>([]);

  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const pendingFocusRef = useRef<{ id: string; pos: number } | null>(null);
  const lastNoteIdRef = useRef<string>(note.id);

  // Reset local editor history when switching notes
  useEffect(() => {
    if (lastNoteIdRef.current !== note.id) {
      lastNoteIdRef.current = note.id;
      setUndoStack([]);
      setRedoStack([]);
      setRawMode(false);
      setFocusedBlockId(null);
      setActiveBlockId(note.blocks[0]?.id ?? null);
    }
  }, [note.id, note.blocks]);

  // Apply deferred focus & caret placement after block splits/merges
  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending) return;
    const el = textareaRefs.current[pending.id];
    if (el) {
      el.focus();
      const pos = Math.min(pending.pos, el.value.length);
      el.setSelectionRange(pos, pos);
      pendingFocusRef.current = null;
    }
  });

  const commitChange = useCallback(
    (updater: (prev: Note) => Note, pushHistory = true) => {
      onTypingActivity();
      if (pushHistory) {
        setUndoStack((prev) => [...prev.slice(-39), note]);
        setRedoStack([]);
      }
      const next = updater(note);
      onChangeNote({ ...next, updatedAt: Date.now() });
    },
    [note, onChangeNote, onTypingActivity]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, note]);
    onChangeNote(previous, { skipHistory: true });
  }, [undoStack, note, onChangeNote]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, note]);
    onChangeNote(next, { skipHistory: true });
  }, [redoStack, note, onChangeNote]);

  const stats = useMemo(() => getNoteStats(note), [note]);

  const focusBlockAt = (id: string, pos: number) => {
    setFocusedBlockId(id);
    setActiveBlockId(id);
    pendingFocusRef.current = { id, pos };
  };

  const getNumberedIndex = (index: number): number => {
    let count = 1;
    for (let i = index - 1; i >= 0; i -= 1) {
      if (note.blocks[i]?.type === "numbered") count += 1;
      else break;
    }
    return count;
  };

  const applyBlockType = (type: BlockType) => {
    const targetId = activeBlockId ?? note.blocks[0]?.id;
    if (!targetId) return;
    commitChange((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === targetId
          ? {
              ...b,
              type,
              ...(type === "todo" ? { checked: Boolean(b.checked) } : {}),
            }
          : b
      ),
    }));
    focusBlockAt(targetId, 9999);
  };

  const wrapSelection = (before: string, after = before) => {
    const targetId = focusedBlockId ?? activeBlockId;
    if (!targetId) return;
    const el = textareaRefs.current[targetId];
    const blk = note.blocks.find((b) => b.id === targetId);
    if (!blk) return;

    const start = el ? el.selectionStart : blk.text.length;
    const end = el ? el.selectionEnd : blk.text.length;
    const selected = blk.text.slice(start, end) || "text";
    const nextText =
      blk.text.slice(0, start) + before + selected + after + blk.text.slice(end);

    commitChange((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === targetId ? { ...b, text: nextText } : b
      ),
    }));
    focusBlockAt(targetId, start + before.length + selected.length + after.length);
  };

  const handleBlockChange = (block: NoteBlock, rawValue: string) => {
    // Instant markdown prefix shortcuts
    let nextType: BlockType = block.type;
    let nextText = rawValue;
    let nextChecked = block.checked;

    if (block.type === "paragraph") {
      if (rawValue.startsWith("### ")) {
        nextType = "h3";
        nextText = rawValue.slice(4);
      } else if (rawValue.startsWith("## ")) {
        nextType = "h2";
        nextText = rawValue.slice(3);
      } else if (rawValue.startsWith("# ")) {
        nextType = "h1";
        nextText = rawValue.slice(2);
      } else if (rawValue.startsWith("[] ")) {
        nextType = "todo";
        nextText = rawValue.slice(3);
        nextChecked = false;
      } else if (rawValue.startsWith("[ ] ")) {
        nextType = "todo";
        nextText = rawValue.slice(4);
        nextChecked = false;
      } else if (rawValue.startsWith("[x] ") || rawValue.startsWith("[X] ")) {
        nextType = "todo";
        nextText = rawValue.slice(4);
        nextChecked = true;
      } else if (rawValue.startsWith("- ") || rawValue.startsWith("* ")) {
        nextType = "bullet";
        nextText = rawValue.slice(2);
      } else if (rawValue.startsWith("1. ")) {
        nextType = "numbered";
        nextText = rawValue.slice(3);
      } else if (rawValue.startsWith("> ")) {
        nextType = "quote";
        nextText = rawValue.slice(2);
      } else if (rawValue.trim() === "```") {
        nextType = "code";
        nextText = "";
      } else if (rawValue.trim() === "---") {
        // Turn into divider + append a fresh paragraph below
        const fresh = createBlock("paragraph", "");
        commitChange((prev) => {
          const idx = prev.blocks.findIndex((b) => b.id === block.id);
          const nextBlocks = [...prev.blocks];
          nextBlocks[idx] = { ...block, type: "divider", text: "" };
          nextBlocks.splice(idx + 1, 0, fresh);
          return { ...prev, blocks: nextBlocks };
        });
        focusBlockAt(fresh.id, 0);
        return;
      }
    }

    commitChange((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === block.id
          ? {
              ...b,
              type: nextType,
              text: nextText,
              ...(nextType === "todo" ? { checked: Boolean(nextChecked) } : {}),
            }
          : b
      ),
    }));
  };

  const handleBlockKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    block: NoteBlock,
    index: number
  ) => {
    const mod = e.ctrlKey || e.metaKey;

    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) handleRedo();
      else handleUndo();
      return;
    }
    if (mod && e.key.toLowerCase() === "y") {
      e.preventDefault();
      handleRedo();
      return;
    }
    if (mod && e.key.toLowerCase() === "b") {
      e.preventDefault();
      wrapSelection("**");
      return;
    }
    if (mod && e.key.toLowerCase() === "i") {
      e.preventDefault();
      wrapSelection("*");
      return;
    }
    if (mod && e.key.toLowerCase() === "e") {
      e.preventDefault();
      wrapSelection("`");
      return;
    }

    const el = e.currentTarget;
    const caret = el.selectionStart;
    const selEnd = el.selectionEnd;

    if (e.key === "Enter") {
      // Code block uses Enter for newlines unless Shift/Ctrl+Enter
      if (block.type === "code" && !e.shiftKey && !mod) {
        return;
      }
      e.preventDefault();

      // Empty list/todo/quote exits back to paragraph
      if (
        block.text.trim() === "" &&
        (block.type === "todo" ||
          block.type === "bullet" ||
          block.type === "numbered" ||
          block.type === "quote")
      ) {
        commitChange((prev) => ({
          ...prev,
          blocks: prev.blocks.map((b) =>
            b.id === block.id ? { ...b, type: "paragraph" } : b
          ),
        }));
        focusBlockAt(block.id, 0);
        return;
      }

      const before = block.text.slice(0, caret);
      const after = block.text.slice(selEnd);
      const nextType: BlockType =
        block.type === "todo" || block.type === "bullet" || block.type === "numbered"
          ? block.type
          : "paragraph";
      const created = createBlock(nextType, after, false);

      commitChange((prev) => {
        const nextBlocks = [...prev.blocks];
        nextBlocks[index] = { ...block, text: before };
        nextBlocks.splice(index + 1, 0, created);
        return { ...prev, blocks: nextBlocks };
      });
      focusBlockAt(created.id, 0);
      return;
    }

    if (e.key === "Backspace" && caret === 0 && selEnd === 0) {
      if (block.type !== "paragraph") {
        e.preventDefault();
        commitChange((prev) => ({
          ...prev,
          blocks: prev.blocks.map((b) =>
            b.id === block.id ? { ...b, type: "paragraph" } : b
          ),
        }));
        focusBlockAt(block.id, 0);
        return;
      }
      if (index > 0) {
        e.preventDefault();
        const prevBlock = note.blocks[index - 1];
        if (prevBlock.type === "divider") {
          commitChange((prev) => ({
            ...prev,
            blocks: prev.blocks.filter((b) => b.id !== prevBlock.id),
          }));
          focusBlockAt(block.id, 0);
          return;
        }
        const mergePos = prevBlock.text.length;
        commitChange((prev) => {
          const nextBlocks = [...prev.blocks];
          nextBlocks[index - 1] = {
            ...prevBlock,
            text: prevBlock.text + block.text,
          };
          nextBlocks.splice(index, 1);
          return { ...prev, blocks: nextBlocks };
        });
        focusBlockAt(prevBlock.id, mergePos);
      }
      return;
    }

    if (e.key === "ArrowUp" && caret === 0 && index > 0) {
      const prevBlock = note.blocks[index - 1];
      if (prevBlock && prevBlock.type !== "divider") {
        e.preventDefault();
        focusBlockAt(prevBlock.id, prevBlock.text.length);
      }
      return;
    }

    if (e.key === "ArrowDown" && caret === block.text.length && index < note.blocks.length - 1) {
      const nextBlock = note.blocks[index + 1];
      if (nextBlock && nextBlock.type !== "divider") {
        e.preventDefault();
        focusBlockAt(nextBlock.id, 0);
      }
    }
  };

  const toggleTodo = (block: NoteBlock) => {
    const nextChecked = !block.checked;
    playSoftTick(soundEnabled);
    commitChange((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === block.id ? { ...b, checked: nextChecked } : b
      ),
    }));
    if (nextChecked) {
      onBirdReaction("nice! checked off ✓");
    }
  };

  const addTag = (raw: string) => {
    const clean = raw.trim().toLowerCase().replace(/^#/, "").replace(/\s+/g, "-");
    if (!clean) return;
    if (!note.tags.includes(clean)) {
      commitChange((prev) => ({
        ...prev,
        tags: [...prev.tags, clean],
      }));
    }
    setNewTagInput("");
  };

  const removeTag = (tag: string) => {
    commitChange((prev) => ({
      ...prev,
      tags: prev.tags.filter((t) => t !== tag),
    }));
  };

  const toggleRawMode = () => {
    if (!rawMode) {
      setRawMarkdown(blocksToMarkdown(note.blocks));
      setRawMode(true);
    } else {
      const parsedBlocks = markdownToBlocks(rawMarkdown);
      commitChange((prev) => ({
        ...prev,
        blocks: parsedBlocks,
      }));
      setRawMode(false);
    }
  };

  const activeBlock = note.blocks.find((b) => b.id === (focusedBlockId ?? activeBlockId));

  const paperClass =
    note.paperTint === "sage"
      ? "paper-sheet tint-sage"
      : note.paperTint === "sand"
        ? "paper-sheet tint-sand"
        : "paper-sheet";

  const cyclePaperTint = () => {
    const order: Array<"cream" | "sage" | "sand"> = ["cream", "sage", "sand"];
    const curr = note.paperTint ?? "cream";
    const next = order[(order.indexOf(curr) + 1) % order.length];
    commitChange((prev) => ({ ...prev, paperTint: next }));
  };

  return (
    <div className={paperClass} data-wren-perch="paper-top" data-wren-align="right">
      <TwigAccent className="paper-twig" />

      {/* Paper top action bar */}
      <div className="paper-header">
        <div className="paper-header-left">
          <span className="save-badge" title="Stored locally in IndexedDB on this device">
            <span className="save-dot" />
            Saved on device
          </span>
          {note.trashed && (
            <span
              className="save-badge"
              style={{ color: "var(--tag-terracotta)", fontWeight: 600 }}
            >
              In Trash
            </span>
          )}
        </div>

        <div className="paper-header-right">
          {!note.trashed ? (
            <>
              <button
                type="button"
                className={`sketch-btn icon-only ${note.pinned ? "active" : ""}`}
                onClick={() => {
                  const nextPin = !note.pinned;
                  commitChange((prev) => ({ ...prev, pinned: nextPin }));
                  if (nextPin) onBirdReaction("pinned! 📌");
                }}
                title={note.pinned ? "Unpin note" : "Pin note"}
              >
                <PinIcon filled={note.pinned} />
              </button>

              <button
                type="button"
                className="sketch-btn"
                onClick={cyclePaperTint}
                title="Cycle paper tint (cream / sage / sand)"
              >
                Paper: {note.paperTint ?? "cream"}
              </button>

              <button
                type="button"
                className={`sketch-btn ${rawMode ? "active" : ""}`}
                onClick={toggleRawMode}
                title="Toggle Raw Markdown editor"
              >
                {rawMode ? "Rich View" : "MD"}
              </button>

              <button
                type="button"
                className="sketch-btn"
                onClick={() =>
                  downloadTextFile(
                    `${sanitizeFilename(note.title)}.md`,
                    noteToMarkdown(note),
                    "text/markdown;charset=utf-8"
                  )
                }
                title="Download this note as Markdown (.md)"
              >
                <DownloadIcon />
                .md
              </button>

              <button
                type="button"
                className="sketch-btn"
                onClick={() => onDuplicateNote(note)}
                title="Duplicate note"
              >
                Copy
              </button>

              <button
                type="button"
                className={`sketch-btn ${note.archived ? "active" : ""}`}
                onClick={() =>
                  commitChange((prev) => ({
                    ...prev,
                    archived: !prev.archived,
                    pinned: false,
                  }))
                }
                title={note.archived ? "Unarchive note" : "Archive note"}
              >
                {note.archived ? "Unarchive" : "Archive"}
              </button>

              <button
                type="button"
                className="sketch-btn icon-only"
                onClick={() => onTrashNote(note.id)}
                title="Move note to Trash"
              >
                <TrashIcon />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="sketch-btn primary"
                onClick={() => onRestoreNote(note.id)}
              >
                Restore note
              </button>
              <button
                type="button"
                className="sketch-btn"
                style={{ color: "var(--tag-terracotta)" }}
                onClick={() => onDeleteForever(note.id)}
              >
                Delete forever
              </button>
            </>
          )}
        </div>
      </div>

      {/* Formatting Toolbar */}
      {!rawMode && !note.trashed && (
        <div className="format-toolbar" aria-label="Formatting tools">
          <button
            type="button"
            className="tool-btn"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Undo (Ctrl+Z)"
          >
            ↶
          </button>
          <button
            type="button"
            className="tool-btn"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo (Ctrl+Shift+Z)"
          >
            ↷
          </button>
          <span className="tool-sep" />
          <button
            type="button"
            className={`tool-btn ${activeBlock?.type === "paragraph" ? "active" : ""}`}
            onClick={() => applyBlockType("paragraph")}
          >
            Text
          </button>
          <button
            type="button"
            className={`tool-btn ${activeBlock?.type === "h1" ? "active" : ""}`}
            onClick={() => applyBlockType("h1")}
          >
            H1
          </button>
          <button
            type="button"
            className={`tool-btn ${activeBlock?.type === "h2" ? "active" : ""}`}
            onClick={() => applyBlockType("h2")}
          >
            H2
          </button>
          <button
            type="button"
            className={`tool-btn ${activeBlock?.type === "todo" ? "active" : ""}`}
            onClick={() => applyBlockType("todo")}
          >
            ☑ Todo
          </button>
          <button
            type="button"
            className={`tool-btn ${activeBlock?.type === "bullet" ? "active" : ""}`}
            onClick={() => applyBlockType("bullet")}
          >
            • List
          </button>
          <button
            type="button"
            className={`tool-btn ${activeBlock?.type === "numbered" ? "active" : ""}`}
            onClick={() => applyBlockType("numbered")}
          >
            1.
          </button>
          <button
            type="button"
            className={`tool-btn ${activeBlock?.type === "quote" ? "active" : ""}`}
            onClick={() => applyBlockType("quote")}
          >
            “ Quote
          </button>
          <button
            type="button"
            className={`tool-btn ${activeBlock?.type === "code" ? "active" : ""}`}
            onClick={() => applyBlockType("code")}
          >
            {"</>"}
          </button>
          <button
            type="button"
            className="tool-btn"
            onClick={() => {
              const divider = createBlock("divider", "");
              const after = createBlock("paragraph", "");
              commitChange((prev) => ({
                ...prev,
                blocks: [...prev.blocks, divider, after],
              }));
              focusBlockAt(after.id, 0);
            }}
          >
            —
          </button>
          <span className="tool-sep" />
          <button
            type="button"
            className="tool-btn"
            onMouseDown={(e) => {
              e.preventDefault();
              wrapSelection("**");
            }}
            title="Bold (**text**)"
          >
            <strong>B</strong>
          </button>
          <button
            type="button"
            className="tool-btn"
            onMouseDown={(e) => {
              e.preventDefault();
              wrapSelection("*");
            }}
            title="Italic (*text*)"
          >
            <em>I</em>
          </button>
          <button
            type="button"
            className="tool-btn"
            onMouseDown={(e) => {
              e.preventDefault();
              wrapSelection("~~");
            }}
            title="Strikethrough (~~text~~)"
          >
            <del>S</del>
          </button>
          <button
            type="button"
            className="tool-btn"
            onMouseDown={(e) => {
              e.preventDefault();
              wrapSelection("`");
            }}
            title="Inline Code (`code`)"
          >
            {"`c`"}
          </button>
        </div>
      )}

      {/* Main Editable Paper Scroll */}
      <div className="paper-scroll">
        <input
          type="text"
          className="note-title-input"
          placeholder="Untitled note..."
          value={note.title}
          disabled={note.trashed}
          onChange={(e) =>
            commitChange((prev) => ({ ...prev, title: e.target.value }))
          }
          onKeyDown={(e) => {
            if (e.key === "Enter" && note.blocks[0]) {
              e.preventDefault();
              focusBlockAt(note.blocks[0].id, 0);
            }
          }}
        />

        {/* Tags */}
        <div className="note-tags-row">
          {note.tags.map((tag, idx) => {
            const color =
              tagColors[tag] ?? TAG_COLOR_ORDER[idx % TAG_COLOR_ORDER.length];
            return (
              <span
                key={tag}
                className="note-tag-chip"
                style={{ backgroundColor: TAG_CSS_VARS[color] }}
              >
                #{tag}
                {!note.trashed && (
                  <button
                    type="button"
                    className="note-tag-remove"
                    aria-label={`Remove tag ${tag}`}
                    onClick={() => removeTag(tag)}
                  >
                    ×
                  </button>
                )}
              </span>
            );
          })}
          {!note.trashed && (
            <input
              type="text"
              className="tag-add-input"
              placeholder="+ add tag"
              value={newTagInput}
              onChange={(e) => setNewTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addTag(newTagInput);
                }
              }}
              onBlur={() => {
                if (newTagInput.trim()) addTag(newTagInput);
              }}
            />
          )}
        </div>

        {/* Raw Markdown mode OR Rich Block Stack */}
        {rawMode ? (
          <textarea
            className="raw-md-textarea"
            value={rawMarkdown}
            onChange={(e) => {
              onTypingActivity();
              setRawMarkdown(e.target.value);
            }}
            placeholder="Write or paste full Markdown here..."
          />
        ) : (
          <div className="blocks-stack">
            {note.blocks.map((block, index) => {
              if (block.type === "divider") {
                return (
                  <div
                    key={block.id}
                    className="block-row"
                    onClick={() => {
                      if (index === note.blocks.length - 1) {
                        const fresh = createBlock("paragraph", "");
                        commitChange((prev) => ({
                          ...prev,
                          blocks: [...prev.blocks, fresh],
                        }));
                        focusBlockAt(fresh.id, 0);
                      }
                    }}
                  >
                    <div style={{ width: "100%", color: "var(--border-strong)" }}>
                      <SketchDivider />
                    </div>
                  </div>
                );
              }

              const isFocused = focusedBlockId === block.id;
              const rowClass = [
                "block-row",
                block.type === "h1" ? "block-h1" : "",
                block.type === "h2" ? "block-h2" : "",
                block.type === "h3" ? "block-h3" : "",
                block.type === "quote" ? "block-quote" : "",
                block.type === "code" ? "block-code" : "",
                block.type === "todo" && block.checked ? "block-todo-done" : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <div key={block.id} className={rowClass}>
                  {(block.type === "todo" ||
                    block.type === "bullet" ||
                    block.type === "numbered") && (
                    <div className="block-gutter">
                      {block.type === "todo" && (
                        <button
                          type="button"
                          className="sketch-checkbox"
                          onClick={() => toggleTodo(block)}
                          aria-label={block.checked ? "Uncheck item" : "Check item"}
                        >
                          <SketchCheckbox checked={Boolean(block.checked)} />
                        </button>
                      )}
                      {block.type === "bullet" && (
                        <span style={{ color: "var(--ink-accent)", fontWeight: 700 }}>
                          •
                        </span>
                      )}
                      {block.type === "numbered" && (
                        <span
                          style={{
                            color: "var(--ink-accent)",
                            fontSize: "0.86rem",
                            fontWeight: 600,
                          }}
                        >
                          {getNumberedIndex(index)}.
                        </span>
                      )}
                    </div>
                  )}

                  {isFocused || note.trashed || block.type === "code" ? (
                    <AutoTextarea
                      value={block.text}
                      placeholder={
                        index === 0 && note.blocks.length === 1
                          ? "Start typing... (try `# `, `[] `, `- `, `> `, or `---`)"
                          : block.type === "code"
                            ? "Write code..."
                            : ""
                      }
                      textareaRef={(el) => {
                        textareaRefs.current[block.id] = el;
                      }}
                      onChange={(e) => handleBlockChange(block, e.target.value)}
                      onKeyDown={(e) => handleBlockKeyDown(e, block, index)}
                      onFocus={() => {
                        setFocusedBlockId(block.id);
                        setActiveBlockId(block.id);
                      }}
                      onBlur={() => {
                        setFocusedBlockId((curr) => (curr === block.id ? null : curr));
                      }}
                    />
                  ) : (
                    <div
                      className="block-rendered"
                      onClick={() => focusBlockAt(block.id, block.text.length)}
                    >
                      {block.text ? (
                        renderInlineFormatted(block.text)
                      ) : (
                        <span style={{ color: "var(--ink-faint)" }}>
                          {index === 0 && note.blocks.length === 1
                            ? "Start typing... (try `# `, `[] `, `- `, `> `, or `---`)"
                            : "\u00A0"}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {!note.trashed && (
              <div
                style={{ minHeight: "90px", cursor: "text" }}
                onClick={() => {
                  const last = note.blocks[note.blocks.length - 1];
                  if (last && last.type !== "divider") {
                    focusBlockAt(last.id, last.text.length);
                  } else {
                    const fresh = createBlock("paragraph", "");
                    commitChange((prev) => ({
                      ...prev,
                      blocks: [...prev.blocks, fresh],
                    }));
                    focusBlockAt(fresh.id, 0);
                  }
                }}
              />
            )}
          </div>
        )}
      </div>

      {/* Footer stats */}
      <div className="paper-footer">
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          <span>{stats.words} words</span>
          <span>{stats.chars} chars</span>
          {stats.todosTotal > 0 && (
            <span>
              {stats.todosDone}/{stats.todosTotal} todos done
            </span>
          )}
        </div>
        <span>
          Updated{" "}
          {new Date(note.updatedAt).toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </div>
    </div>
  );
}
