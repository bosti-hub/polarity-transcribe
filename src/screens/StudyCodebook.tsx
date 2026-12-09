// The study's codebook, managed in one place: names, descriptions (also given to a language
// model), colours, subcodes and memos, with how often each code is used across the interviews.
// Coding itself happens in the editor's Codes panel.

import { GitMerge, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, cx, Select, TextInput } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { CODE_COLORS, codeColor, codeTree, harmonizeColors, hueOf, mergeCodebook, newCode, normalizeName, updateCode } from "@/lib/coding";
import { MergeCodesDialog, mergeInStudy, mergeNote, restoreInterviews, toastMerged } from "@/components/MergeCodes";
import { useT } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { Code, Study } from "@/lib/types";

const AREA =
  "w-full resize-y rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-[13px] leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20";

export function StudyCodebook({ study, counts }: { study: Study; counts: Map<string, { passages: number; interviews: number }> }) {
  const t = useT();
  const codes = useMemo(() => study.codes ?? [], [study.codes]);
  const [draft, setDraft] = useState("");
  // Codes ticked to merge, and whether the merge dialog is open.
  const [selected, setSelected] = useState<string[]>([]);
  const [merging, setMerging] = useState(false);
  const lang = useApp((s) => s.settings.uiLanguage);
  // Subcodes made before their colour followed the main code get its hue (once).
  useEffect(() => {
    const fixed = harmonizeColors(codes);
    if (fixed) void save(fixed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [study.id]);

  const save = async (next: Code[]) => {
    const { putStudy, toast } = useApp.getState();
    putStudy({ ...study, codes: next });
    try {
      putStudy(await api.updateStudy(study.id, { codes: next }));
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  /** Merge in the codebook and in every interview of the study; the toast can undo it. */
  const merge = async (sources: string[], target: string, name: string) => {
    const before = codes;
    const names = sources.filter((id) => id !== target).map((id) => codes.find((c) => c.id === id)?.name ?? "");
    const next = mergeCodebook(codes, sources, target, { name, note: mergeNote(t, lang, names) });
    await save(next);
    const { before: interviews, moved } = await mergeInStudy(study.id, sources, target);
    useApp.getState().bumpLibrary();
    setSelected([]);
    toastMerged(t, moved, next.find((c) => c.id === target)?.name ?? "", async () => {
      await save(before);
      await restoreInterviews(interviews);
      useApp.getState().bumpLibrary();
    });
  };

  const add = () => {
    const name = draft.trim();
    if (!name) return;
    if (codes.some((c) => normalizeName(c.name) === normalizeName(name) && !c.parent)) {
      useApp.getState().toast(t("coding.exists", { name }), "info");
      return;
    }
    void save([...codes, newCode(name, codes)]);
    setDraft("");
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] text-fg-2">{t("studyCoding.codebookHint")}</p>
      {codes.length === 0 && <p className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-8 text-center text-[13px] text-fg-2">{t("coding.empty")}</p>}
      {codes.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          {codeTree(codes).map(({ code, sub }) => (
            <CodeLine
              key={code.id}
              code={code}
              sub={sub}
              mains={codes.filter((c) => !c.parent && c.id !== code.id)}
              hasSubcodes={codes.some((c) => c.parent === code.id)}
              count={counts.get(code.id)}
              selected={selected.includes(code.id)}
              onSelect={(on) => setSelected(on ? [...selected, code.id] : selected.filter((x) => x !== code.id))}
              onChange={(c) => void save(updateCode(codes, c))}
              onDelete={() => void save(codes.filter((x) => x.id !== code.id).map((x) => (x.parent === code.id ? { ...x, parent: undefined } : x)))}
            />
          ))}
        </ul>
      )}
      {selected.length > 0 && (
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 self-start rounded-xl border border-line bg-surface px-3 py-2 shadow-card">
          <span className="text-[13px] font-medium">{t("merge.selected", { n: selected.length })}</span>
          {selected.length < 2 && <span className="text-xs text-muted">{t("merge.pickMore")}</span>}
          <Button size="sm" icon={<GitMerge className="size-3.5" />} onClick={() => setMerging(true)}>
            {t("merge.open")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
            {t("merge.clear")}
          </Button>
        </div>
      )}
      <MergeCodesDialog
        open={merging}
        codes={codes}
        initial={selected}
        usage={(id) => counts.get(id)?.passages ?? 0}
        onClose={() => setMerging(false)}
        onMerge={merge}
      />
      <form
        className="flex max-w-md gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <TextInput value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("coding.newPlaceholder")} aria-label={t("coding.add")} className="h-9" />
        <Button type="submit" variant="secondary" icon={<Plus className="size-4" />} disabled={!draft.trim()}>
          {t("coding.add")}
        </Button>
      </form>
    </div>
  );
}

function CodeLine({
  code,
  sub,
  mains,
  hasSubcodes,
  count,
  selected,
  onSelect,
  onChange,
  onDelete,
}: {
  code: Code;
  sub: boolean;
  mains: Code[];
  hasSubcodes: boolean;
  count?: { passages: number; interviews: number };
  selected: boolean;
  onSelect: (on: boolean) => void;
  onChange: (code: Code) => void;
  onDelete: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(code.name);
  const [description, setDescription] = useState(code.description);
  const [memo, setMemo] = useState(code.memo);
  const [deleting, setDeleting] = useState(false);
  // A change from elsewhere (a merge, an undo) shows here too.
  useEffect(() => {
    setName(code.name);
    setDescription(code.description);
    setMemo(code.memo);
  }, [code.name, code.description, code.memo]);
  const save = (patch: Partial<Code>) => onChange({ ...code, ...patch });
  return (
    <li className={cx("grid gap-2 px-4 py-3 md:grid-cols-[minmax(12rem,16rem)_1fr_1fr_auto]", sub && "bg-surface-2/50 md:pl-10", selected && "bg-accent/5")}>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={selected}
            onChange={(e) => onSelect(e.target.checked)}
            aria-label={t("merge.select", { name: code.name })}
            className="size-4 shrink-0 accent-[var(--accent)]"
          />
          <span className="size-3 shrink-0 rounded-full" style={{ background: codeColor(code) }} />
          <TextInput
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name.trim() !== code.name && save({ name: name.trim() })}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            aria-label={t("coding.name")}
            className="h-8 text-[13px] font-medium"
          />
        </div>
        <p className="text-xs text-muted">{count ? t("studyCoding.used", { n: count.passages, k: count.interviews }) : t("studyCoding.unused")}</p>
        {sub ? (
          <p className="text-[11px] text-muted">{t("coding.colorFromMain")}</p>
        ) : (
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t("coding.color")}>
            {CODE_COLORS.map((c, i) => (
              <button
                key={c}
                role="radio"
                aria-checked={hueOf(code.color) === i}
                aria-label={`${t("coding.color")} ${i + 1}`}
                onClick={() => save({ color: i })}
                className={cx("size-3.5 rounded-full ring-offset-1 ring-offset-surface", hueOf(code.color) === i && "ring-2 ring-fg-2")}
                style={{ background: c }}
              />
            ))}
          </div>
        )}
        {!hasSubcodes && mains.length > 0 && (
          <label className="flex flex-col gap-0.5 text-[11px] text-muted">
            {t("coding.under")}
            <Select value={code.parent ?? ""} onChange={(e) => save({ parent: e.target.value || undefined })} className="h-7 w-full min-w-0 text-xs">
              <option value="">{t("coding.mainCode")}</option>
              {mains.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </label>
        )}
      </div>
      <textarea
        value={description}
        rows={3}
        spellCheck
        onChange={(e) => setDescription(e.target.value)}
        onBlur={() => description !== code.description && save({ description })}
        placeholder={t("coding.descriptionPlaceholder")}
        aria-label={t("coding.description")}
        className={AREA}
      />
      <textarea
        value={memo}
        rows={3}
        spellCheck
        onChange={(e) => setMemo(e.target.value)}
        onBlur={() => memo !== code.memo && save({ memo })}
        placeholder={t("coding.memoPlaceholder")}
        aria-label={t("coding.memo")}
        className={AREA}
      />
      <div className="flex items-start">
        {deleting ? (
          <div className="flex flex-col gap-1">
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
    </li>
  );
}
