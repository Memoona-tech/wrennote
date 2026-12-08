import { BackupBundle, Note, NoteBlock, TagColor } from "@/types/note";
import { createBlock, createId } from "@/lib/storage";

export function noteToMarkdown(note: Note): string {
  const lines: string[] = [];
  if (note.title.trim()) {
    lines.push(`# ${note.title.trim()}`);
    lines.push("");
  }
  if (note.tags.length > 0) {
    lines.push(`Tags: ${note.tags.map((t) => `#${t}`).join(" ")}`);
    lines.push("");
  }

  let numberedIndex = 1;
  for (const block of note.blocks) {
    if (block.type !== "numbered") {
      numberedIndex = 1;
    }
    switch (block.type) {
      case "h1":
        lines.push(`# ${block.text}`);
        break;
      case "h2":
        lines.push(`## ${block.text}`);
        break;
      case "h3":
        lines.push(`### ${block.text}`);
        break;
      case "todo":
        lines.push(`- [${block.checked ? "x" : " "}] ${block.text}`);
        break;
      case "bullet":
        lines.push(`- ${block.text}`);
        break;
      case "numbered":
        lines.push(`${numberedIndex}. ${block.text}`);
        numberedIndex += 1;
        break;
      case "quote":
        lines.push(`> ${block.text}`);
        break;
      case "code":
        lines.push("```");
        lines.push(block.text);
        lines.push("```");
        break;
      case "divider":
        lines.push("---");
        break;
      case "paragraph":
      default:
        lines.push(block.text);
        break;
    }
  }
  return lines.join("\n").trimEnd() + "\n";
}

export function blocksToMarkdown(blocks: NoteBlock[]): string {
  const lines: string[] = [];
  let numberedIndex = 1;
  for (const block of blocks) {
    if (block.type !== "numbered") numberedIndex = 1;
    switch (block.type) {
      case "h1":
        lines.push(`# ${block.text}`);
        break;
      case "h2":
        lines.push(`## ${block.text}`);
        break;
      case "h3":
        lines.push(`### ${block.text}`);
        break;
      case "todo":
        lines.push(`- [${block.checked ? "x" : " "}] ${block.text}`);
        break;
      case "bullet":
        lines.push(`- ${block.text}`);
        break;
      case "numbered":
        lines.push(`${numberedIndex}. ${block.text}`);
        numberedIndex += 1;
        break;
      case "quote":
        lines.push(`> ${block.text}`);
        break;
      case "code":
        lines.push("```");
        lines.push(block.text);
        lines.push("```");
        break;
      case "divider":
        lines.push("---");
        break;
      case "paragraph":
      default:
        lines.push(block.text);
        break;
    }
  }
  return lines.join("\n");
}

export function markdownToBlocks(markdown: string): NoteBlock[] {
  const rawLines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: NoteBlock[] = [];
  let inCode = false;
  let codeLines: string[] = [];

  for (const line of rawLines) {
    if (line.trim().startsWith("```")) {
      if (inCode) {
        blocks.push(createBlock("code", codeLines.join("\n")));
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(createBlock("divider", ""));
      continue;
    }
    if (line.startsWith("### ")) {
      blocks.push(createBlock("h3", line.slice(4)));
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push(createBlock("h2", line.slice(3)));
      continue;
    }
    if (line.startsWith("# ")) {
      blocks.push(createBlock("h1", line.slice(2)));
      continue;
    }
    const todoMatch = line.match(/^\s*[-*]\s+\[([ xX])\]\s?(.*)$/);
    if (todoMatch) {
      blocks.push(createBlock("todo", todoMatch[2], todoMatch[1].toLowerCase() === "x"));
      continue;
    }
    const bulletMatch = line.match(/^\s*[-*]\s+(.*)$/);
    if (bulletMatch) {
      blocks.push(createBlock("bullet", bulletMatch[1]));
      continue;
    }
    const numMatch = line.match(/^\s*\d+\.\s+(.*)$/);
    if (numMatch) {
      blocks.push(createBlock("numbered", numMatch[1]));
      continue;
    }
    if (line.startsWith("> ")) {
      blocks.push(createBlock("quote", line.slice(2)));
      continue;
    }

    blocks.push(createBlock("paragraph", line));
  }

  if (inCode && codeLines.length > 0) {
    blocks.push(createBlock("code", codeLines.join("\n")));
  }

  return blocks.length > 0 ? blocks : [createBlock("paragraph", "")];
}

export function markdownFileToNote(filename: string, content: string): Note {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  let title = filename.replace(/\.(md|markdown|txt)$/i, "");
  let bodyStart = 0;

  if (lines[0]?.startsWith("# ")) {
    title = lines[0].slice(2).trim() || title;
    bodyStart = 1;
    if (lines[1]?.trim() === "") bodyStart = 2;
  }

  const tags: string[] = [];
  if (lines[bodyStart]?.startsWith("Tags:")) {
    const tagLine = lines[bodyStart].slice(5);
    const matches = tagLine.match(/#([a-zA-Z0-9_-]+)/g);
    if (matches) {
      for (const m of matches) {
        tags.push(m.slice(1).toLowerCase());
      }
    }
    bodyStart += 1;
    if (lines[bodyStart]?.trim() === "") bodyStart += 1;
  }

  const blocks = markdownToBlocks(lines.slice(bodyStart).join("\n"));
  const now = Date.now();
  return {
    id: createId("note"),
    title,
    blocks,
    tags,
    pinned: false,
    archived: false,
    trashed: false,
    paperTint: "cream",
    createdAt: now,
    updatedAt: now,
  };
}

export function getNotePlainText(note: Note): string {
  return [note.title, ...note.blocks.map((b) => b.text)].join(" ").trim();
}

export function getNoteStats(note: Note): {
  words: number;
  chars: number;
  todosDone: number;
  todosTotal: number;
} {
  const allText = note.blocks.map((b) => b.text).join("\n").trim();
  const words = allText ? allText.split(/\s+/).filter(Boolean).length : 0;
  const chars = allText.length;
  const todos = note.blocks.filter((b) => b.type === "todo");
  return {
    words,
    chars,
    todosDone: todos.filter((t) => t.checked).length,
    todosTotal: todos.length,
  };
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, "-")
      .replace(/\s+/g, " ")
      .slice(0, 64) || "untitled-note"
  );
}

export function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8"): void {
  const androidBridge = (
    window as unknown as {
      WrenAndroid?: {
        saveFile?: (name: string, body: string, mimeType: string) => void;
      };
    }
  ).WrenAndroid;
  if (androidBridge?.saveFile) {
    androidBridge.saveFile(filename, content, mime);
    return;
  }

  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildBackupBundle(notes: Note[], tagColors: Record<string, TagColor>): string {
  const bundle: BackupBundle = {
    app: "wrennote",
    version: 1,
    exportedAt: Date.now(),
    notes,
    tagColors,
  };
  return JSON.stringify(bundle, null, 2);
}

export function parseBackupBundle(raw: string): BackupBundle | null {
  try {
    const parsed = JSON.parse(raw) as Partial<BackupBundle>;
    if (!parsed || !Array.isArray(parsed.notes)) return null;
    const notes: Note[] = parsed.notes.map((n) => ({
      id: typeof n.id === "string" ? n.id : createId("note"),
      title: typeof n.title === "string" ? n.title : "Untitled",
      blocks: Array.isArray(n.blocks) && n.blocks.length > 0 ? n.blocks : [createBlock("paragraph", "")],
      tags: Array.isArray(n.tags) ? n.tags.filter((t): t is string => typeof t === "string") : [],
      pinned: Boolean(n.pinned),
      archived: Boolean(n.archived),
      trashed: Boolean(n.trashed),
      paperTint: n.paperTint === "sage" || n.paperTint === "sand" ? n.paperTint : "cream",
      createdAt: typeof n.createdAt === "number" ? n.createdAt : Date.now(),
      updatedAt: typeof n.updatedAt === "number" ? n.updatedAt : Date.now(),
    }));
    return {
      app: "wrennote",
      version: 1,
      exportedAt: typeof parsed.exportedAt === "number" ? parsed.exportedAt : Date.now(),
      notes,
      tagColors: parsed.tagColors && typeof parsed.tagColors === "object" ? parsed.tagColors : {},
    };
  } catch {
    return null;
  }
}
