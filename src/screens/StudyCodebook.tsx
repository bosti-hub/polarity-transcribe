// The study's codebook, managed in one place. On the left the codebook as a compact tree (one line
// per code, with how often it is used and whether it has a description), so its structure can be
// read at a glance; on the right the code chosen, to edit: name, main code, colour, description
// (also given to a language model) and memo. Ticking codes gives the actions for several codes at
// once: merging them, or moving them under another main code. Coding itself happens in the
// editor's Codes panel.

import { AlertCircle, CornerDownRight, GitMerge, Plus, Search, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, cx, Field, Select, TextInput } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { addByName, CODE_COLORS, codeColor, codeLabel, codeTree, harmonizeColors, hueOf, moveCodes, nameTaken, normalizeName, updateCode, withoutCode } from "@/lib/coding";
import { MergeCodesDialog, mergeStudyCodes, removeInStudy, restoreInterviews, saveStudyCodes } from "@/components/MergeCodes";
import { useT } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { Code, CodebookEvent, Study } from "@/lib/types";

const AREA =
  "w-full resize-y rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-[13px] leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20";

/** Which codes the tree shows. */
export type CodebookFilter = "all" | "undescribed" | "unused";

type Usage = Map<string, { passages: number; interviews: number }>;

export function StudyCodebook({
  study,
  counts,
  filter,
  onFilter,
}: {
  study: Study;
  counts: Usage;
  filter: CodebookFilter;
  onFilter: (f: CodebookFilter) => void;
}) {
  const t = useT();
  const codes = useMemo(() => study.codes ?? [], [study.codes]);
  const tree = useMemo(() => codeTree(codes), [codes]);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  // The code shown on the right, and the codes ticked for an action on several at once.
  const [active, setActive] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [merging, setMerging] = useState(false);
  const lang = useApp((s) => s.settings.uiLanguage);
  // Subcodes made before their colour followed the main code get its hue (once).
  useEffect(() => {
    const fixed = harmonizeColors(codes);
    if (fixed) void save(fixed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [study.id]);
  // The first code is shown until another is chosen; a code that went (merged, deleted) is let go.
  useEffect(() => {
    if (active && codes.some((c) => c.id === active)) return;
    setActive(tree[0]?.code.id ?? null);
  }, [active, codes, tree]);
  useEffect(() => {
    setSelected((s) => (s.every((id) => codes.some((c) => c.id === id)) ? s : s.filter((id) => codes.some((c) => c.id === id))));
  }, [codes]);

  const save = async (next: Code[], codebookEvent?: Omit<CodebookEvent, "at">) => {
    const { putStudy, toast } = useApp.getState();
    putStudy({ ...study, codes: next });
    try {
      putStudy(await api.updateStudy(study.id, { codes: next, ...(codebookEvent ? { codebookEvent } : {}) }));
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  /** Merge in the codebook and in every interview of the study; the toast can undo it. */
  const merge = async (sources: string[], target: string, name: string) => {
    try {
      await mergeStudyCodes(study, sources, target, name, t, lang);
      setSelected([]);
      setActive(target);
    } catch (e) {
      useApp.getState().toast(errorMessage(e), "error");
    }
  };

  /** Ticked codes under another main code (or made main codes); a main code with subcodes stays, and so does a name taken there. */
  const move = (to: string) => {
    const before = codes;
    const { codes: next, moved, taken } = moveCodes(
      codes,
      tree.map((x) => x.code.id).filter((id) => selected.includes(id)),
      to,
    );
    if (taken.length) useApp.getState().toast(t("codebook.taken", { list: taken.join(", ") }), "info");
    if (moved === 0) return;
    void save(next);
    setSelected([]);
    const where = to ? (codes.find((c) => c.id === to)?.name ?? "") : t("codebook.mainCodes");
    useApp.getState().toast(t(moved === 1 ? "codebook.moved1" : "codebook.moved", { n: moved, to: where }), "ok", { label: t("merge.undo"), run: () => void save(before) });
  };

  /** A code changed on the right; a new name or place is refused when a code there has that name already. */
  const change = (code: Code) => {
    const prev = codes.find((c) => c.id === code.id);
    const elsewhere = !prev || normalizeName(prev.name) !== normalizeName(code.name) || (prev.parent || undefined) !== (code.parent || undefined);
    if (elsewhere && nameTaken(codes, code.name, code.parent, code.id)) {
      useApp.getState().toast(t("coding.exists", { name: code.name }), "info");
      return false;
    }
    void save(updateCode(codes, code));
    return true;
  };

  /**
   * Delete a code from the codebook and its codings and waiting proposals from every interview of
   * the study (its subcodes become main codes and keep theirs); the toast can undo it.
   */
  const remove = async (code: Code) => {
    const { toast, bumpLibrary } = useApp.getState();
    const before = codes;
    try {
      await saveStudyCodes(study, withoutCode(codes, code.id));
      const { before: interviews, removed } = await removeInStudy(study.id, [code.id]);
      bumpLibrary();
      toast(t("codebook.deleted", { name: code.name, n: removed }), "ok", {
        label: t("merge.undo"),
        run: () =>
          void (async () => {
            await saveStudyCodes(study, before, { kind: "undone", from: "removed" });
            await restoreInterviews(interviews);
            useApp.getState().bumpLibrary();
          })()
            .then(() => useApp.getState().toast(t("codebook.deleteUndone"), "info"))
            .catch((e) => useApp.getState().toast(errorMessage(e), "error")),
      });
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  /** A new code by name ("Main / Sub" makes a subcode, and its main code when there is none). */
  const add = (name: string, parent?: string) => {
    if (!name.trim()) return false;
    const got = addByName(codes, name, parent);
    if (!got || got.existing) {
      useApp.getState().toast(t("coding.exists", { name: got ? codeLabel(got.code, codes) : name.trim() }), "info");
      if (got) setActive(got.code.id);
      return false;
    }
    void save(got.codes);
    setActive(got.code.id);
    return true;
  };

  // What the tree shows: the codes that fit the filter and the search, with their main code for context.
  const shown = useMemo(() => {
    const q = normalizeName(query);
    const fits = (c: Code) =>
      (filter === "all" || (filter === "undescribed" ? !c.description.trim() : !counts.get(c.id)?.passages)) && (!q || normalizeName(codeLabel(c, codes)).includes(q));
    const hit = new Set(codes.filter(fits).map((c) => c.id));
    return tree.filter(({ code }) => hit.has(code.id) || codes.some((c) => c.parent === code.id && hit.has(c.id))).map((x) => ({ ...x, context: !hit.has(x.code.id) }));
  }, [tree, codes, filter, query, counts]);
  const undescribed = codes.filter((c) => !c.description.trim()).length;
  const unused = codes.filter((c) => !counts.get(c.id)?.passages).length;
  const current = codes.find((c) => c.id === active);

  return (
    <div className="grid items-start gap-4 md:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
      <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card" aria-label={t("codebook.tree")}>
        {codes.length > 0 && (
          <div className="flex flex-col gap-2 border-b border-line px-3 py-2.5">
            {codes.length > 12 && (
              <label className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
                <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("codebook.search")} aria-label={t("codebook.search")} className="h-8 pl-8 text-[13px]" />
              </label>
            )}
            <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t("codebook.show")}>
              {(
                [
                  ["all", t("codebook.all", { n: codes.length })],
                  ["undescribed", t("codebook.undescribed", { n: undescribed })],
                  ["unused", t("codebook.unused", { n: unused })],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  role="radio"
                  aria-checked={filter === value}
                  onClick={() => onFilter(value)}
                  className={cx(
                    "rounded-full px-2.5 py-0.5 text-xs",
                    filter === value ? "bg-accent-soft font-medium text-accent" : "text-fg-2 hover:bg-surface-3",
                    value === "undescribed" && undescribed > 0 && filter !== value && "text-warn",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {codes.length === 0 ? (
          <p className="px-4 py-8 text-center text-[13px] text-fg-2">{t("coding.empty")}</p>
        ) : shown.length === 0 ? (
          <p className="px-4 py-6 text-center text-[13px] text-fg-2">{t("codebook.noneShown")}</p>
        ) : (
          <ul className="max-h-[70vh] overflow-y-auto py-1">
            {shown.map(({ code, sub, context }, i) => {
              const n = counts.get(code.id)?.passages ?? 0;
              return (
                <li
                  key={code.id}
                  className={cx(
                    "flex items-center gap-2 pr-3",
                    sub ? "pl-9" : "pl-3",
                    !sub && i > 0 && "mt-1 border-t border-line pt-1",
                    active === code.id && "bg-accent-soft",
                    selected.includes(code.id) && active !== code.id && "bg-accent/5",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(code.id)}
                    onChange={(e) => setSelected(e.target.checked ? [...selected, code.id] : selected.filter((x) => x !== code.id))}
                    aria-label={t("merge.select", { name: code.name })}
                    className="size-3.5 shrink-0 accent-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setActive(code.id)}
                    aria-current={active === code.id ? "true" : undefined}
                    className={cx("flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left", context && "opacity-50")}
                  >
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: codeColor(code) }} />
                    <span className={cx("truncate text-[13px]", !sub && "font-semibold")}>{code.name}</span>
                  </button>
                  {!code.description.trim() && (
                    <span title={t("codebook.noDescription")} aria-label={t("codebook.noDescription")} className="shrink-0 text-warn">
                      <AlertCircle className="size-3.5" />
                    </span>
                  )}
                  <span className={cx("w-6 shrink-0 text-right text-xs tabular-nums", n ? "text-fg-2" : "text-muted")} title={t("studyCoding.used", { n, k: counts.get(code.id)?.interviews ?? 0 })}>
                    {n || "–"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <form
          className="flex gap-2 border-t border-line px-3 py-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (add(draft)) setDraft("");
          }}
        >
          <TextInput value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("codebook.newMain")} aria-label={t("codebook.newMain")} className="h-8 text-[13px]" />
          <Button type="submit" size="sm" variant="secondary" icon={<Plus className="size-3.5" />} disabled={!draft.trim()}>
            {t("coding.add")}
          </Button>
        </form>
      </section>

      <aside className="min-w-0 md:sticky md:top-3">
        {selected.length > 0 ? (
          <Selection
            codes={codes}
            selected={tree.map((x) => x.code).filter((c) => selected.includes(c.id))}
            onMerge={() => setMerging(true)}
            onMove={move}
            onClear={() => setSelected([])}
          />
        ) : current ? (
          <CodeDetail
            key={current.id}
            code={current}
            codes={codes}
            count={counts.get(current.id)}
            onChange={change}
            onAddSub={(name) => add(name, current.id)}
            onDelete={() => void remove(current)}
          />
        ) : (
          <p className="rounded-2xl border border-dashed border-line-strong px-6 py-10 text-center text-[13px] text-fg-2">{t("studyCoding.codebookHint")}</p>
        )}
      </aside>
      <MergeCodesDialog
        open={merging}
        codes={codes}
        initial={selected}
        usage={(id) => counts.get(id)?.passages ?? 0}
        onClose={() => setMerging(false)}
        onMerge={merge}
      />
    </div>
  );
}

/** The actions for the ticked codes: merge them, or move them under another main code. */
function Selection({ codes, selected, onMerge, onMove, onClear }: { codes: Code[]; selected: Code[]; onMerge: () => void; onMove: (to: string) => void; onClear: () => void }) {
  const t = useT();
  const [to, setTo] = useState<string | null>(null);
  const mains = codes.filter((c) => !c.parent);
  // A main code with subcodes cannot become a subcode itself (one level of subcodes).
  const stuck = to ? selected.filter((c) => codes.some((x) => x.parent === c.id)).length : 0;
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center gap-2">
        <p className="flex-1 text-[15px] font-semibold">{t("merge.selected", { n: selected.length })}</p>
        <Button size="sm" variant="ghost" icon={<X className="size-3.5" />} onClick={onClear}>
          {t("merge.clear")}
        </Button>
      </div>
      <ul className="flex flex-wrap gap-1.5">
        {selected.map((c) => (
          <li key={c.id} className="flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-xs">
            <span className="size-2 rounded-full" style={{ background: codeColor(c) }} />
            {codeLabel(c, codes)}
          </li>
        ))}
      </ul>
      <Field label={t("codebook.moveTo")} hint={stuck ? t("codebook.stuck", { n: stuck }) : t("codebook.moveHint")}>
        <div className="flex gap-2">
          <Select value={to ?? "-"} onChange={(e) => setTo(e.target.value === "-" ? null : e.target.value)} className="h-8 min-w-0 flex-1 text-[13px]">
            <option value="-">{t("codebook.chooseMain")}</option>
            <option value="">{t("codebook.asMain")}</option>
            {mains.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="secondary" icon={<CornerDownRight className="size-3.5" />} disabled={to === null} onClick={() => to !== null && onMove(to)}>
            {t("codebook.move")}
          </Button>
        </div>
      </Field>
      <div className="flex flex-col gap-1.5 border-t border-line pt-3">
        <Button size="sm" icon={<GitMerge className="size-3.5" />} disabled={selected.length < 2} onClick={onMerge} className="self-start">
          {t("merge.open")}
        </Button>
        <p className="text-xs text-muted">{selected.length < 2 ? t("merge.pickMore") : t("codebook.mergeHint")}</p>
      </div>
    </div>
  );
}

/** One code to edit. Text is saved when the field is left. */
function CodeDetail({
  code,
  codes,
  count,
  onChange,
  onAddSub,
  onDelete,
}: {
  code: Code;
  codes: Code[];
  count?: { passages: number; interviews: number };
  /** False when the change is refused (a code there has that name already). */
  onChange: (code: Code) => boolean;
  onAddSub: (name: string) => boolean;
  onDelete: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(code.name);
  const [description, setDescription] = useState(code.description);
  const [memo, setMemo] = useState(code.memo);
  const [sub, setSub] = useState("");
  const [deleting, setDeleting] = useState(false);
  // A change from elsewhere (a merge, an undo) shows here too.
  useEffect(() => {
    setName(code.name);
    setDescription(code.description);
    setMemo(code.memo);
  }, [code.name, code.description, code.memo]);
  const save = (patch: Partial<Code>) => onChange({ ...code, ...patch });
  const subcodes = codes.filter((c) => c.parent === code.id);
  const mains = codes.filter((c) => !c.parent && c.id !== code.id);
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center gap-2">
        <span className="size-3.5 shrink-0 rounded-full" style={{ background: codeColor(code) }} />
        <TextInput
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => (name.trim() && name.trim() !== code.name && save({ name: name.trim() })) || setName(code.name)}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          aria-label={t("coding.name")}
          className="h-9 text-[15px] font-semibold"
        />
        {deleting ? (
          <div className="flex shrink-0 gap-1">
            <Button size="sm" variant="danger" onClick={onDelete}>
              {t("coding.remove")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDeleting(false)}>
              {t("common.cancel")}
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} aria-label={t("coding.remove")} onClick={() => setDeleting(true)} />
        )}
      </div>
      <p className="-mt-2 text-xs text-muted">
        {count ? t("studyCoding.used", { n: count.passages, k: count.interviews }) : t("studyCoding.unused")}
        {subcodes.length > 0 && ` · ${t("codebook.subcodes", { n: subcodes.length })}`}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("coding.under")} hint={subcodes.length > 0 ? t("codebook.hasSubcodes") : undefined}>
          <Select
            value={code.parent ?? ""}
            disabled={subcodes.length > 0 || mains.length === 0}
            onChange={(e) => save({ parent: e.target.value || undefined })}
            className="h-8 w-full min-w-0 text-[13px]"
          >
            <option value="">{t("coding.mainCode")}</option>
            {mains.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("coding.color")}>
          {code.parent ? (
            <p className="py-1.5 text-xs text-muted">{t("coding.colorFromMain")}</p>
          ) : (
            <div className="flex flex-wrap gap-1.5 py-1" role="radiogroup" aria-label={t("coding.color")}>
              {CODE_COLORS.map((c, i) => (
                <button
                  key={c}
                  role="radio"
                  aria-checked={hueOf(code.color) === i}
                  aria-label={`${t("coding.color")} ${i + 1}`}
                  onClick={() => save({ color: i })}
                  className={cx("size-4 rounded-full ring-offset-1 ring-offset-surface", hueOf(code.color) === i && "ring-2 ring-fg-2")}
                  style={{ background: c }}
                />
              ))}
            </div>
          )}
        </Field>
      </div>
      <Field label={t("coding.description")} hint={t("codebook.descriptionHint")}>
        <textarea
          value={description}
          rows={4}
          spellCheck
          onChange={(e) => setDescription(e.target.value)}
          onBlur={() => description !== code.description && save({ description })}
          placeholder={t("coding.descriptionPlaceholder")}
          aria-label={t("coding.description")}
          className={cx(AREA, !description.trim() && "border-warn/60")}
        />
      </Field>
      <Field label={t("coding.memo")}>
        <textarea
          value={memo}
          rows={4}
          spellCheck
          onChange={(e) => setMemo(e.target.value)}
          onBlur={() => memo !== code.memo && save({ memo })}
          placeholder={t("coding.memoPlaceholder")}
          aria-label={t("coding.memo")}
          className={AREA}
        />
      </Field>
      {!code.parent && (
        <form
          className="flex gap-2 border-t border-line pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (onAddSub(sub)) setSub("");
          }}
        >
          <TextInput value={sub} onChange={(e) => setSub(e.target.value)} placeholder={t("codebook.newSub", { name: code.name })} aria-label={t("codebook.newSub", { name: code.name })} className="h-8 text-[13px]" />
          <Button type="submit" size="sm" variant="secondary" icon={<Plus className="size-3.5" />} disabled={!sub.trim()}>
            {t("coding.add")}
          </Button>
        </form>
      )}
    </div>
  );
}
