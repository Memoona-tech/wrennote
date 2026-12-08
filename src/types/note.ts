export type BlockType =
  | "paragraph"
  | "h1"
  | "h2"
  | "h3"
  | "todo"
  | "bullet"
  | "numbered"
  | "quote"
  | "code"
  | "divider";

export interface NoteBlock {
  id: string;
  type: BlockType;
  text: string;
  checked?: boolean;
}

export type TagColor =
  | "terracotta"
  | "sky"
  | "forest"
  | "amber"
  | "plum"
  | "teal";

export interface TagMeta {
  name: string;
  color: TagColor;
}

export interface Note {
  id: string;
  title: string;
  blocks: NoteBlock[];
  tags: string[];
  pinned: boolean;
  archived: boolean;
  trashed: boolean;
  paperTint?: "cream" | "sage" | "sand";
  createdAt: number;
  updatedAt: number;
}

export interface AppSettings {
  theme: "paper" | "twilight";
  birdEnabled: boolean;
  soundEnabled: boolean;
  sidebarOpen: boolean;
  showGrid: boolean;
}

export interface BackupBundle {
  app: "wrennote";
  version: number;
  exportedAt: number;
  notes: Note[];
  tagColors: Record<string, TagColor>;
}

export type SidebarFilter =
  | { kind: "all" }
  | { kind: "pinned" }
  | { kind: "todos" }
  | { kind: "archive" }
  | { kind: "trash" }
  | { kind: "tag"; tag: string };
