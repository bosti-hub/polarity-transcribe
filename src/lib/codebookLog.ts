// The codebook log: what happened to a study's codebook, for the researcher's audit trail (how
// the codebook came about, for a methods section). The app's backend writes it (src-tauri
// studies.rs, crates/core study.rs): every change to the codes is logged code by code, unless the
// app makes it as one step (a merge, building the codebook), which is logged as that step.
// `codebookChanges` and `logCodebook` are the same rules for the browser mock.

import type { Code, CodebookEvent } from "./types";

/** What changed from one version of a codebook to the next (as the backend logs it). */
export function codebookChanges(old: Code[], next: Code[], at: number): CodebookEvent[] {
  const label = (codes: Code[], c: Code) => {
    const p = c.parent ? codes.find((x) => x.id === c.parent) : undefined;
    return p ? `${p.name} / ${c.name}` : c.name;
  };
  const nameOf = (codes: Code[], id?: string) => (id ? (codes.find((c) => c.id === id)?.name ?? "") : "");
  const out: CodebookEvent[] = [];
  const added = next.filter((c) => !old.some((o) => o.id === c.id)).map((c) => label(next, c));
  if (added.length) out.push({ at, kind: "added", names: added });
  const removed = old.filter((c) => !next.some((n) => n.id === c.id)).map((c) => label(old, c));
  if (removed.length) out.push({ at, kind: "removed", names: removed });
  for (const c of next) {
    const o = old.find((x) => x.id === c.id);
    if (!o) continue;
    if (o.name !== c.name) out.push({ at, kind: "renamed", code: c.id, from: o.name, to: c.name });
    if ((o.parent ?? "") !== (c.parent ?? "")) out.push({ at, kind: "moved", code: c.id, names: [c.name], from: nameOf(old, o.parent), to: nameOf(next, c.parent) });
    if (o.description.trim() !== c.description.trim()) out.push({ at, kind: "described", code: c.id, names: [c.name], text: c.description.trim() });
  }
  return out;
}

/** The log with events added: a new description of the code described last, within half an hour, replaces that event. */
export function logCodebook(log: CodebookEvent[], events: CodebookEvent[], max = 2000): CodebookEvent[] {
  const out = [...log];
  for (const e of events) {
    const last = out[out.length - 1];
    if (e.kind === "described" && last?.kind === "described" && last.code === e.code && e.at - last.at < 30 * 60 * 1000) out[out.length - 1] = e;
    else out.push(e);
  }
  return out.slice(-max);
}

/** When the codebook was last built with a model (the log, or for a study built before there was a log, the note in its memos). */
export function lastBuilt(log: CodebookEvent[] | undefined, codes: Code[]): { at: number; model: string } | null {
  const undone = new Set<number>();
  const list = log ?? [];
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    if (e.kind === "undone" && e.from === "built") {
      // The build before this undo is undone.
      const j = list.slice(0, i).map((x) => x.kind).lastIndexOf("built");
      if (j >= 0) undone.add(j);
    }
    if (e.kind === "built" && !undone.has(i)) return { at: e.at, model: e.model ?? "" };
  }
  if (list.some((e) => e.kind === "built")) return null;
  // Built before the log existed: the note applying the build left in the memos ("Codebook built
  // with … on …, from: …"). No time known.
  return codes.some((c) => /^(?:Codeboek samengesteld|Codebook built)\b/m.test(c.memo)) ? { at: 0, model: "" } : null;
}
