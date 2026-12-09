// Binding a model's answer to the package it answers. A package numbers things (C01 for the
// codes of a codebook, F012 for the differences of two coders) in the order they had when the
// package was made. When that order changes before the answer is pasted (a code moved, added or
// deleted, a difference settled), the same numbers mean other things, and reading the answer
// against the order of now puts labels in the wrong place. So each package gets a reference made
// from what it numbers ("Kenmerk: CB-7F3A2C"), that the model is asked to repeat, and the numbering
// of the last packages is remembered on this computer: an answer is read against the numbering
// of the package it names, and an answer that names a package that is not known is not read.

/** A short, stable reference for a numbered list: the prefix and six hex digits (FNV-1a). */
export function packageRef(prefix: string, items: string[]): string {
  let h = 0x811c9dc5;
  for (const ch of items.join("\n")) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${prefix}-${(h >>> 8).toString(16).toUpperCase().padStart(6, "0")}`;
}

/** A pattern for the references of one kind ("CB-7F3A2C"). */
export function refPattern(prefix: string, flags = "i"): RegExp {
  return new RegExp(`\\b${prefix}-[0-9A-F]{6}\\b`, flags);
}

/** The references of one kind in an answer, upper case, each once. */
export function refsIn(text: string, prefix: string): string[] {
  return [...new Set([...text.matchAll(refPattern(prefix, "gi"))].map((m) => m[0].toUpperCase()))];
}

export interface RememberedPackage {
  ref: string;
  at: number;
  /** What the package numbered, in its order: item 1 is number 1. */
  items: string[];
}

const KEEP = 12;

function load(key: string): RememberedPackage[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter((p) => p && typeof p.ref === "string" && Array.isArray(p.items)) : [];
  } catch {
    return [];
  }
}

/** Remember a package's numbering (the newest few per key). */
export function rememberPackage(key: string, ref: string, items: string[], now = Date.now()): void {
  const list = [{ ref, at: now, items }, ...load(key).filter((p) => p.ref !== ref)].slice(0, KEEP);
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Without it, only answers to the package as it is now can be read.
  }
}

export function rememberedPackages(key: string): RememberedPackage[] {
  return load(key);
}

/**
 * Which numbering an answer is to be read with.
 * - "current": it names the package as it is now;
 * - "earlier": it names an earlier package of this computer, whose numbering is used;
 * - "unknown": it names a package that is not known (another study, another computer, or one
 *   copied long ago): not to be read;
 * - "several": it names more than one package: not to be read;
 * - "none": it names none; the numbering of now is used, and the caller checks what it can.
 */
export type Binding =
  | { status: "current" | "none"; ref?: string; items: string[] }
  | { status: "earlier"; ref: string; items: string[]; at: number }
  | { status: "unknown" | "several"; refs: string[] };

export function bindAnswer(text: string, prefix: string, current: { ref: string; items: string[] }, remembered: RememberedPackage[]): Binding {
  const refs = refsIn(text, prefix);
  if (refs.length === 0) return { status: "none", items: current.items };
  if (refs.length > 1) return { status: "several", refs };
  const [ref] = refs;
  if (ref === current.ref) return { status: "current", ref, items: current.items };
  const earlier = remembered.find((p) => p.ref === ref);
  if (earlier) return { status: "earlier", ref, items: earlier.items, at: earlier.at };
  return { status: "unknown", refs };
}
