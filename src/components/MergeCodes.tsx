// Merging codes: two or more codes become one (the one the researcher keeps, optionally renamed).
// Every coding and waiting proposal of the others moves to it, in every interview of the study;
// their descriptions and memos are kept under the target's, with a dated note. Undone from the
// toast that follows, which puts back the codebook and the interviews as they were.

import { GitMerge, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, Dialog, Field, Select, TextInput } from "@/components/ui";
import { api } from "@/lib/api";
import { codeColor, codeLabel, codeTree, mergeCodebook, mergeCodings, mergeProposals, nameTaken, withoutCodings } from "@/lib/coding";
import { useT } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { Code, CodebookEvent, Coding, Language, Proposal, Study } from "@/lib/types";

/** An interview's codings and proposals before a merge, to put back. */
export interface MergeBefore {
  id: string;
  codings: Coding[];
  proposals: Proposal[];
}

/**
 * Merge in every interview of a study but `skip` (the open one, which its editor changes itself).
 * Returns what each changed interview held before, and how many passages moved.
 */
export async function mergeInStudy(studyId: string, sources: string[], target: string, skip?: string): Promise<{ before: MergeBefore[]; moved: number }> {
  return remapInStudy(studyId, [{ sources, target }], skip);
}

/**
 * Several merges at once (building a codebook for the study), each interview read and saved once.
 * Returns what each changed interview held before, and how many passages moved.
 */
export async function remapInStudy(studyId: string, merges: { sources: string[]; target: string }[], skip?: string): Promise<{ before: MergeBefore[]; moved: number }> {
  const list = (await api.listProjects()).filter((p) => p.studyId === studyId && p.id !== skip);
  const ids = new Set(merges.flatMap((m) => m.sources.filter((id) => id !== m.target)));
  const before: MergeBefore[] = [];
  let moved = 0;
  if (ids.size === 0) return { before, moved };
  for (const p of list) {
    const ex = await api.loadExtras(p.id).catch(() => null);
    if (!ex) continue;
    const codings = ex.codings ?? [];
    const proposals = ex.proposals ?? [];
    const hits = codings.filter((c) => ids.has(c.code)).length;
    if (hits === 0 && !proposals.some((x) => ids.has(x.code))) continue;
    moved += hits;
    before.push({ id: p.id, codings, proposals });
    let nextCodings = codings;
    let nextProposals = proposals;
    for (const m of merges) {
      nextCodings = mergeCodings(nextCodings, m.sources, m.target);
      nextProposals = mergeProposals(nextProposals, m.sources, m.target);
    }
    await api.saveExtras(p.id, { ...ex, codings: nextCodings, proposals: nextProposals });
  }
  return { before, moved };
}

/**
 * Deleted codes out of every interview of a study but `skip`: their codings and waiting proposals
 * go. Returns what each changed interview held before (to undo), and how many passages went.
 */
export async function removeInStudy(studyId: string, ids: string[], skip?: string): Promise<{ before: MergeBefore[]; removed: number }> {
  const list = (await api.listProjects()).filter((p) => p.studyId === studyId && p.id !== skip);
  const gone = new Set(ids);
  const before: MergeBefore[] = [];
  let removed = 0;
  for (const p of list) {
    const ex = await api.loadExtras(p.id).catch(() => null);
    if (!ex) continue;
    const codings = ex.codings ?? [];
    const proposals = ex.proposals ?? [];
    const next = withoutCodings({ codings, proposals }, gone);
    if (next.removed === 0 && next.proposals.length === proposals.length) continue;
    removed += next.removed;
    before.push({ id: p.id, codings, proposals });
    await api.saveExtras(p.id, { ...ex, codings: next.codings, proposals: next.proposals });
  }
  return { before, removed };
}

/** Put interviews back as they were before a merge. */
export async function restoreInterviews(before: MergeBefore[]): Promise<void> {
  for (const b of before) {
    const ex = await api.loadExtras(b.id).catch(() => null);
    if (ex) await api.saveExtras(b.id, { ...ex, codings: b.codings, proposals: b.proposals });
  }
}

/** The dated line added to the kept code's memo. */
export function mergeNote(t: ReturnType<typeof useT>, lang: Language, names: string[]): string {
  const date = new Date().toLocaleDateString(lang === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  return t("merge.note", { names: names.join(", "), date });
}

export function MergeCodesDialog({
  open,
  codes,
  initial,
  usage,
  onClose,
  onMerge,
}: {
  open: boolean;
  codes: Code[];
  /** The codes picked already (at least one). */
  initial: string[];
  /** How often a code is used, to choose and to show. */
  usage: (id: string) => number;
  onClose: () => void;
  /** Merge the picked codes into `target`, with an optional new name. */
  onMerge: (sources: string[], target: string, name: string) => Promise<void> | void;
}) {
  const t = useT();
  const [picked, setPicked] = useState<string[]>([]);
  const [target, setTarget] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const list = initial.filter((id) => codes.some((c) => c.id === id));
    setPicked(list);
    setTarget([...list].sort((a, b) => usage(b) - usage(a))[0] ?? "");
    setName("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const byId = useMemo(() => new Map(codes.map((c) => [c.id, c])), [codes]);
  const others = codeTree(codes).filter(({ code }) => !picked.includes(code.id));
  const kept = byId.get(target);
  const merged = picked.filter((id) => id !== target).map((id) => byId.get(id)!).filter(Boolean);
  const total = picked.reduce((n, id) => n + usage(id), 0);
  const subOfMerged = codes.filter((c) => c.parent && merged.some((m) => m.id === c.parent) && !picked.includes(c.id));

  const merge = async () => {
    if (!kept || merged.length === 0) return;
    // A new name a code outside the merge has already (in the same place) would make two codes of one name.
    const parent = kept.parent && !picked.includes(kept.parent) ? kept.parent : undefined;
    if (name.trim() && codes.some((c) => !picked.includes(c.id) && nameTaken([c], name, parent))) {
      useApp.getState().toast(t("coding.exists", { name: name.trim() }), "info");
      return;
    }
    setBusy(true);
    try {
      await onMerge(picked, target, name.trim());
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={t("merge.title")}
      description={t("merge.description")}
      width={520}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" icon={<GitMerge className="size-4" />} loading={busy} disabled={!kept || merged.length === 0} onClick={() => void merge()}>
            {picked.length >= 2 ? t("merge.confirm", { n: picked.length }) : t("merge.confirmNone")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-fg">{t("merge.keep")}</span>
          <ul className="flex flex-col gap-1">
            {picked.map((id) => {
              const c = byId.get(id);
              if (!c) return null;
              return (
                <li key={id} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 text-sm">
                  <input type="radio" name="merge-target" checked={target === id} onChange={() => setTarget(id)} className="size-4 accent-[var(--accent)]" aria-label={t("merge.keepThis", { name: c.name })} />
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: codeColor(c) }} />
                  <span className="min-w-0 flex-1 truncate">{codeLabel(c, codes)}</span>
                  <span className="shrink-0 text-xs text-muted tabular-nums">{t("merge.used", { n: usage(id) })}</span>
                  <button
                    type="button"
                    className="rounded p-0.5 text-muted hover:bg-surface-3 hover:text-fg"
                    aria-label={t("merge.drop", { name: c.name })}
                    onClick={() => {
                      const rest = picked.filter((x) => x !== id);
                      setPicked(rest);
                      if (target === id) setTarget(rest[0] ?? "");
                    }}
                  >
                    <X className="size-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
          {others.length > 0 && (
            <Select
              value=""
              onChange={(e) => {
                const id = e.target.value;
                if (!id) return;
                setPicked([...picked, id]);
                if (!target) setTarget(id);
              }}
              className="mt-1.5 h-8 text-xs"
              aria-label={t("merge.add")}
            >
              <option value="">{t("merge.add")}</option>
              {others.map(({ code, sub }) => (
                <option key={code.id} value={code.id}>
                  {sub ? "   " : ""}
                  {code.name}
                </option>
              ))}
            </Select>
          )}
          <span className="text-xs text-muted">{picked.length < 2 ? t("merge.pickMore") : t("merge.keepHint")}</span>
        </div>

        {kept && (
          <Field label={t("merge.name")}>
            <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder={kept.name} className="h-8 text-sm" />
          </Field>
        )}

        {kept && merged.length > 0 && (
          <div className="rounded-lg bg-surface-2 px-3 py-2 text-xs leading-relaxed text-fg-2">
            <p>{t("merge.summary", { list: merged.map((m) => m.name).join(", "), target: name.trim() || kept.name, n: total })}</p>
            <p className="mt-1">{t("merge.kept")}</p>
            {subOfMerged.length > 0 && <p className="mt-1">{t("merge.subcodes", { list: subOfMerged.map((c) => c.name).join(", "), target: kept.parent ? (byId.get(kept.parent)?.name ?? "") : name.trim() || kept.name })}</p>}
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** Shows the result with "Undo"; `undo` puts everything back. */
/** Save a study's codebook, shown at once and then as the backend has it. */
export async function saveStudyCodes(study: Study, next: Code[], codebookEvent?: Omit<CodebookEvent, "at">): Promise<void> {
  const { putStudy } = useApp.getState();
  putStudy({ ...study, codes: next });
  putStudy(await api.updateStudy(study.id, { codes: next, ...(codebookEvent ? { codebookEvent } : {}) }));
}

/**
 * Merge codes of a study, in its codebook (logged) and in every interview; the toast can undo it.
 * `sources` are all the codes merged, the target among them; `name` is the merged code's name.
 */
export async function mergeStudyCodes(study: Study, sources: string[], target: string, name: string, t: ReturnType<typeof useT>, lang: Language): Promise<void> {
  const before = study.codes ?? [];
  const names = sources.filter((id) => id !== target).map((id) => before.find((c) => c.id === id)?.name ?? "");
  const next = mergeCodebook(before, sources, target, { name, note: mergeNote(t, lang, names) });
  const into = next.find((c) => c.id === target)?.name ?? "";
  await saveStudyCodes(study, next, { kind: "merged", names: sources.map((id) => codeLabel(before.find((c) => c.id === id) as Code, before)), to: into });
  const { before: interviews, moved } = await mergeInStudy(study.id, sources, target);
  useApp.getState().bumpLibrary();
  toastMerged(t, moved, into, async () => {
    await saveStudyCodes(study, before, { kind: "undone", from: "merged" });
    await restoreInterviews(interviews);
    useApp.getState().bumpLibrary();
  });
}

export function toastMerged(t: ReturnType<typeof useT>, n: number, name: string, undo: () => Promise<void>) {
  useApp.getState().toast(t("merge.done", { n, name }), "ok", {
    label: t("merge.undo"),
    run: () =>
      void undo()
        .then(() => useApp.getState().toast(t("merge.undone"), "info"))
        .catch((e) => useApp.getState().toast(String(e), "error")),
  });
}
