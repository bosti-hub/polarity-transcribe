// Native dialogs and file drops, with harmless fallbacks for browser development.

import { sanitizeFileName } from "@/export/common";
import { isTauri } from "./api";

export const AUDIO_EXTENSIONS = [
  "m4a", "m4b", "mp3", "mp2", "wav", "w64", "aac", "ogg", "oga", "opus", "spx", "flac", "wma",
  "aiff", "aif", "aifc", "amr", "awb", "3ga", "caf", "dss", "gsm", "mka", "weba",
  "mp4", "mov", "mkv", "webm", "m4v", "3gp", "3g2", "wmv", "avi", "ts", "mts", "m2ts", "mpg", "mpeg", "flv", "mxf",
];

/** Whether a file can be a video by its name (some hold only sound). */
export function isVideoPath(path: string): boolean {
  return /\.(mp4|mov|mkv|webm|m4v|3gp|3g2|wmv|avi|ts|mts|m2ts|mpe?g|flv|mxf)$/i.test(path);
}

export function isAudioPath(path: string): boolean {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return AUDIO_EXTENSIONS.includes(ext);
}

/** Ask the user for one or more recordings. Returns absolute paths (empty if cancelled). */
export async function pickAudioFiles(multiple: boolean): Promise<string[]> {
  if (!isTauri) return multiple ? ["C:/mock/interview-a.m4a", "C:/mock/interview-b.m4a"] : ["C:/mock/interview.m4a"];
  const { open } = await import("@tauri-apps/plugin-dialog");
  const picked = await open({ multiple, filters: [{ name: "Audio / video", extensions: AUDIO_EXTENSIONS }] });
  if (!picked) return [];
  return Array.isArray(picked) ? picked : [picked];
}

/** Ask where to save a file, starting in `folder` when given. Returns the chosen path or null. */
export async function pickSavePath(defaultName: string, extension: string, folder?: string | null): Promise<string | null> {
  const suffix = extension ? `.${extension.replace(/^\./, "")}` : "";
  const stem = suffix && defaultName.toLowerCase().endsWith(suffix.toLowerCase()) ? defaultName.slice(0, -suffix.length) : defaultName;
  const safe = extension ? sanitizeFileName(stem, extension.replace(/^\./, "")) : sanitizeFileName(stem, "x").slice(0, -2);
  if (!isTauri) return `C:/mock/${safe}`;
  const { save } = await import("@tauri-apps/plugin-dialog");
  const sep = folder?.includes("\\") ? "\\" : "/";
  const defaultPath = folder ? `${folder}${sep}${safe}` : safe;
  return save({ defaultPath, filters: [{ name: extension.toUpperCase(), extensions: [extension] }] });
}

/** Ask for a folder (for example to export a whole study into), starting in `start` when given. */
export async function pickFolder(start?: string | null): Promise<string | null> {
  if (!isTauri) return "C:/mock/export";
  const { open } = await import("@tauri-apps/plugin-dialog");
  const picked = await open({ directory: true, multiple: false, defaultPath: start ?? undefined });
  return typeof picked === "string" ? picked : null;
}

/** Ask for a REFI-QDA project (.qdpx) to import. */
export async function pickQdpxFile(): Promise<string | null> {
  if (!isTauri) return "C:/mock/Werkdruk uit MAXQDA.qdpx";
  const { open } = await import("@tauri-apps/plugin-dialog");
  const picked = await open({ multiple: false, filters: [{ name: "REFI-QDA", extensions: ["qdpx", "qdc"] }] });
  return typeof picked === "string" ? picked : null;
}

/** Ask for a transcript made outside the app (Word or text). */
export async function pickTranscriptFile(extensions: string[]): Promise<string | null> {
  if (!isTauri) return "C:/mock/Interview R05 handmatig.txt";
  const { open } = await import("@tauri-apps/plugin-dialog");
  const picked = await open({ multiple: false, filters: [{ name: "Transcript", extensions }] });
  return typeof picked === "string" ? picked : null;
}

/** Ask for a single file of the given kind (used for importing a model file). */
export async function pickFile(name: string, extensions: string[]): Promise<string | null> {
  if (!isTauri) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const picked = await open({ multiple: false, filters: [{ name, extensions }] });
  return typeof picked === "string" ? picked : null;
}

export interface DropHandlers {
  onHover?: (hovering: boolean) => void;
  onDrop?: (paths: string[]) => void;
  /** ZIP files (shared interviews or studies) dropped on the window. */
  onArchives?: (paths: string[]) => void;
  /** Anything else, such as folders, when no recording was dropped with it. */
  onOthers?: (paths: string[]) => void;
  /** Everything dropped, folders included; replaces the other three when given. */
  onAnything?: (paths: string[]) => void;
}

export function isArchivePath(path: string): boolean {
  return path.toLowerCase().endsWith(".zip");
}

/** Listen for files dragged onto the window. Returns an unsubscribe function. */
export function onFileDrop(handlers: DropHandlers): () => void {
  if (!isTauri) return () => {};
  let unlisten: (() => void) | null = null;
  let cancelled = false;
  void import("@tauri-apps/api/webview").then(async ({ getCurrentWebview }) => {
    const un = await getCurrentWebview().onDragDropEvent((event) => {
      const p = event.payload;
      if (p.type === "enter" || p.type === "over") handlers.onHover?.(true);
      else if (p.type === "leave") handlers.onHover?.(false);
      else if (p.type === "drop") {
        handlers.onHover?.(false);
        if (handlers.onAnything) {
          if (p.paths.length > 0) handlers.onAnything(p.paths);
          return;
        }
        const audio = p.paths.filter(isAudioPath);
        if (audio.length > 0) handlers.onDrop?.(audio);
        const archives = p.paths.filter(isArchivePath);
        if (archives.length > 0) handlers.onArchives?.(archives);
        const others = p.paths.filter((path) => !isAudioPath(path) && !isArchivePath(path));
        if (others.length > 0 && audio.length === 0) handlers.onOthers?.(others);
      }
    });
    if (cancelled) un();
    else unlisten = un;
  });
  return () => {
    cancelled = true;
    unlisten?.();
  };
}
