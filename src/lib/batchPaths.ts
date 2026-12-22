// Where a batch run writes its files. Pure functions, so they can be tested without the app.

/** The formats a batch can write: the reading and subtitle formats, not the QDA ones. */
export type BatchFormat = "txt" | "srt" | "vtt" | "docx" | "md";
export const BATCH_FORMATS: BatchFormat[] = ["txt", "srt", "vtt", "docx", "md"];

export interface OutputPlace {
  /** Next to each recording, or in one chosen folder. */
  destination: "source" | "folder";
  folder: string | null;
}

export interface SourceFile {
  path: string;
  /** The chosen folder the recording was found in; null for a file chosen on its own. */
  root: string | null;
}

const sepOf = (path: string) => (path.includes("\\") ? "\\" : "/");

/** File name without folder and extension: "D:\\a\\week 1.mp4" → "week 1". */
export function stemOf(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? path;
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

/** The folder a file is in, without a trailing separator (except the POSIX root "/"). */
export function folderOf(path: string): string {
  const i = Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/"));
  if (i < 0) return "";
  if (i === 0) return path[0];
  return path.slice(0, i);
}

/** The subfolder path of a file below the folder it was found in ("" when directly in it). */
export function subfolderOf(file: SourceFile): string {
  if (!file.root) return "";
  const parent = folderOf(file.path);
  const root = file.root.replace(/[\\/]+$/, "");
  if (parent.toLowerCase() === root.toLowerCase()) return "";
  if (!parent.toLowerCase().startsWith(root.toLowerCase())) return "";
  if (root && !/^[/\\]/.test(parent.slice(root.length))) return "";
  return parent.slice(root.length).replace(/^[\\/]+/, "");
}

/**
 * Where the transcript of `file` goes in `format`: beside the recording, or in the chosen
 * folder with the same subfolders as below the folder the recording was found in.
 */
export function outputPath(file: SourceFile, format: BatchFormat, place: OutputPlace): string {
  const sep = sepOf(file.path);
  const name = `${stemOf(file.path)}.${format}`;
  if (place.destination === "folder" && place.folder) {
    const base = place.folder.replace(/[\\/]+$/, "");
    const sub = subfolderOf(file);
    return sub ? `${base}${sep}${sub}${sep}${name}` : `${base}${sep}${name}`;
  }
  const folder = folderOf(file.path);
  if (!folder) return name;
  return folder.endsWith(sep) ? `${folder}${name}` : `${folder}${sep}${name}`;
}

/** "D:\\a\\week 1.txt" numbered: "D:\\a\\week 1 (2).txt". */
export function numbered(path: string, n: number): string {
  const dot = path.lastIndexOf(".");
  const sep = Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/"));
  return dot > sep ? `${path.slice(0, dot)} (${n})${path.slice(dot)}` : `${path} (${n})`;
}

/** Natural order for file paths: "week 2" before "week 10". */
export function comparePaths(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/** The container of a video's copy with subtitles (the same rule as crates/core/src/subtitles.rs). */
const CONTAINER = new Map([["mp4", "mp4"], ["m4v", "mp4"], ["mov", "mov"]]);

/** What is put behind the name of a video's copy with subtitles, per interface language. */
export const SUBTITLED = { nl: "ondertiteld", en: "subtitled" } as const;

/** "D:\\a\\week 1.webm" with its subtitles: "week 1 (ondertiteld).mkv", in the same place as the other output. */
export function videoCopyPath(file: SourceFile, place: OutputPlace, word: string): string {
  const ext = file.path.split(".").pop()?.toLowerCase() ?? "";
  return outputPath(file, "srt", place).replace(/\.srt$/, ` (${word}).${CONTAINER.get(ext) ?? "mkv"}`);
}

/**
 * The files without the copies with subtitles that an earlier run put beside their videos: a file
 * is one when it has such a name and the video it was made from is there too.
 */
export function withoutVideoCopies<F extends SourceFile>(files: F[]): F[] {
  const beside = (path: string, stem: string) => `${folderOf(path)}/${stem}`.toLowerCase();
  const there = new Set(files.map((f) => beside(f.path, stemOf(f.path))));
  return files.filter((f) => {
    const of = /^(.*) \((?:ondertiteld|subtitled)\)(?: \(\d+\))?$/.exec(stemOf(f.path));
    return !f.root || !of || !there.has(beside(f.path, of[1]));
  });
}

/**
 * Assign names before any disk checks. Include unchecked rows and reserve real numbered stems.
 * `copies` names the video copy of a file that gets one; it comes after the formats. Nothing is
 * planned over a recording of the run itself.
 */
export function planOutputs<F extends SourceFile>(files: F[], formats: BatchFormat[], place: OutputPlace, copies?: (file: F) => string | null) {
  const outputs = (file: F) => {
    const copy = copies?.(file);
    return [...formats.map((format) => outputPath(file, format, place)), ...(copy ? [copy] : [])];
  };
  const planned = new Map<string, string[]>();
  const reserved = new Set<string>(files.map((f) => f.path.toLowerCase()));
  const used = new Set<string>(files.map((f) => f.path.toLowerCase()));
  const sorted = [...files].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  for (const file of sorted) {
    for (const path of outputs(file)) reserved.add(path.toLowerCase());
  }
  for (const file of sorted) {
    planned.set(file.path, outputs(file).map((base) => {
      let path = base;
      if (used.has(base.toLowerCase())) {
        let n = 2;
        do path = numbered(base, n++);
        while (reserved.has(path.toLowerCase()));
        reserved.add(path.toLowerCase());
      }
      used.add(path.toLowerCase());
      return path;
    }));
  }
  return { planned, reserved };
}
