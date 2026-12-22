// The Codes panel: the codebook, coding the selected text with a code, the passages each code
// has in this interview, and a language model's proposals waiting to be accepted or rejected.

import { Check, ChevronDown, ChevronRight, Eye, EyeOff, GitMerge, Layers3, Merge, Play, Plus, Sparkles, StickyNote, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, cx, IconButton, Select, Switch, TextInput } from "@/components/ui";
import { PanelTitle } from "@/editor/panels";
import { FirstTime } from "@/components/FirstTime";
import { HelpLink } from "@/help/HelpLink";
import { anonymizeText } from "@/lib/anonymize";
import { CODE_COLORS, codeColor, codeLabel, codeTree, codingCounts, hueOf, isDoubt, normalizeName, proposalColors, reasonText } from "@/lib/coding";
import { useT } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { MergeCodesDialog } from "@/components/MergeCodes";
import type { AnonymizeRule, Code, Coding, Proposal } from "@/lib/types";

const AREA =
  "w-full resize-y rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20";

export function CodesPanel({
  focus,
  here,
  codes,
  inStudy,
  codings,
  proposals,
  show,
  onShow,
  passage,
  meta,
  onPlay,
  onApply,
  onAddCode,
  onChangeCode,
  onDeleteCode,
  onRemoveCoding,
  onChangeCodingMemo,
  onKeepCoding,
  onMergeCodes,
  layers,
  ownCount,
  hiddenLayers,
  onToggleLayer,
  onKeepLayer,
  onUndoLayer,
  onAccept,
  onReject,
  modelOn,
  onModel,
  onModelLog,
  coderName,
  coders,
  viewCoder,
  onViewCoder,
  pseudonyms,
  onHelp,
}: {
  /** A passage clicked in the text: its code or waiting proposal opens and scrolls into view. */
  focus: (({ kind: "coding"; code: string; id: string } | { kind: "proposal"; id: string }) & { n: number }) | null;
  /** Ids of the codings and proposals at the text cursor. */
  here: string[];
  codes: Code[];
  inStudy: boolean;
  codings: Coding[];
  proposals: Proposal[];
  show: boolean;
  onShow: (on: boolean) => void;
  /** The words spoken in a span. */
  passage: (s: number, e: number) => string;
  /** "Speaker · 12:34" for a passage. */
  meta: (speaker: string, s: number) => string;
  onPlay: (s: number) => void;
  /** Code the selected text. */
  onApply: (code: Code) => void;
  onAddCode: (name: string) => void;
  onChangeCode: (code: Code) => boolean | void;
  onDeleteCode: (id: string) => void;
  onRemoveCoding: (id: string) => void;
  onChangeCodingMemo: (id: string, memo: string) => void;
  /** Take a coding out of the language model's layer. */
  onKeepCoding: (id: string) => void;
  /** Merge codes into `target` (in a study: in every interview). */
  onMergeCodes: (sources: string[], target: string, name: string) => Promise<void>;
  /** The codings still in the language model's layer, per round (when the round was made). */
  layers: { round: string; codings: Coding[]; at: number }[];
  /** How many codings are the researcher's own (not in a model layer). */
  ownCount: number;
  /** The layers hidden from view: round ids, and "own". */
  hiddenLayers: Set<string>;
  onToggleLayer: (key: string) => void;
  onKeepLayer: (round: string) => void;
  onUndoLayer: (round: string) => void;
  onAccept: (ids: string[]) => void;
  onReject: (ids: string[]) => void;
  /** Coding with a language model is on offer here (see modelOffered). */
  modelOn: boolean;
  /** Code with a language model, or, where it is not on offer yet, ask whether to. */
  onModel: () => void;
  /** Open the log of what was shared with a language model, when there is one. */
  onModelLog?: () => void;
  /** The researcher's name as a coder ("" = not given). */
  coderName: string;
  /** The coders who coded in this interview. */
  coders: string[];
  /** Whose coding is shown ("" = everyone's). */
  viewCoder: string;
  onViewCoder: (coder: string) => void;
  /** Active pseudonym rules when "Show pseudonyms in transcript" is on (display only). */
  pseudonyms?: AnonymizeRule[];
  onHelp?: (topic: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(() => (focus?.kind === "coding" ? focus.code : null));
  const display = useMemo(() => {
    if (!pseudonyms?.length) return (text: string) => text;
    const rules = pseudonyms.map((r) => (r.replace ? r : { ...r, replace: "—" }));
    return (text: string) => anonymizeText(text, rules);
  }, [pseudonyms]);
  // The code "Merge with…" was chosen for.
  const [mergeFrom, setMergeFrom] = useState<string | null>(null);
  // More than one coder in this interview: show who coded what.
  const several = useMemo(() => new Set(codings.map((c) => c.coder ?? "")).size > 1, [codings]);
  const [draft, setDraft] = useState("");
  const tree = useMemo(() => codeTree(codes), [codes]);
  const counts = useMemo(() => codingCounts(codings), [codings]);
  const byId = useMemo(() => new Map(codes.map((c) => [c.id, c])), [codes]);
  const hereCodes = useMemo(() => new Set(codings.filter((c) => here.includes(c.id)).map((c) => c.code)), [codings, here]);
  const waiting = useRef<HTMLDetailsElement>(null);
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => {
    if (!focus) return;
    if (waiting.current && focus.kind === "proposal") waiting.current.open = true;
    if (focus.kind === "coding") setOpen(focus.code);
    setFlash(focus.id);
    // After any code row has opened: show the passage or proposal in view.
    const id = window.setTimeout(() => {
      const el =
        focus.kind === "proposal"
          ? document.querySelector(`[data-proposal="${focus.id}"]`)
          : (document.querySelector(`[data-coding="${focus.id}"]`) ?? document.querySelector(`[data-code-row="${focus.code}"]`));
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 60);
    return () => window.clearTimeout(id);
  }, [focus]);
  // The chosen passage stays marked while the cursor is in it.
  useEffect(() => {
    if (flash && !here.includes(flash)) setFlash(null);
  }, [here, flash]);

  const add = () => {
    const name = draft.trim();
    if (!name) return;
    onAddCode(name);
    setDraft("");
  };

  return (
    <div>
      <PanelTitle
        action={
          modelOn && (
            <Button variant="soft" size="sm" icon={<Sparkles className="size-3.5" />} onClick={onModel}>
              {t("coding.modelButton")}
            </Button>
          )
        }
      >
        {t("coding.title")} ({codes.length})
      </PanelTitle>
      <details className="mb-2 text-xs text-fg-2">
        <summary className="cursor-pointer font-medium">
          {t("coding.moreTools")}
          {viewCoder && <span className="ml-1 text-accent">· {viewCoder}</span>}
        </summary>
        <div className="mt-2 flex flex-col gap-2">
          {coderName && <p className="text-xs text-muted">{t("coding.codingAs", { name: coderName })}</p>}
          {coders.length > 1 && (
            <label className="flex items-center gap-2 text-xs text-fg-2">
              <span className="shrink-0">{t("coding.showOf")}</span>
              <Select value={viewCoder} onChange={(e) => onViewCoder(e.target.value)} className="h-7 min-w-0 flex-1 text-xs">
                <option value="">{t("studyCoding.allCoders")}</option>
                {coders.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {(codings.length > 0 || proposals.length > 0) && (
            <label className="flex items-center justify-between gap-2 text-xs text-fg-2">
              {t("coding.show")}
              <Switch checked={show} onChange={onShow} label={t("coding.show")} />
            </label>
          )}
          {(layers.length > 0 || hiddenLayers.has("own")) && (
            <Layers layers={layers} own={ownCount} hidden={hiddenLayers} inStudy={inStudy} onToggle={onToggleLayer} onKeep={onKeepLayer} onUndo={onUndoLayer} />
          )}
          <p>{inStudy ? t("coding.hintStudy") : t("coding.hintAlone")}</p>
          <HelpLink topic="coding-in-editor" onOpen={onHelp} />
          <FirstTime id="coding" text={t("tips.coding")} topic="coding-what-is" onHelp={onHelp} />
          {!modelOn && (
            <button type="button" onClick={onModel} className="self-start text-xs font-medium text-fg-2 underline-offset-2 hover:text-accent hover:underline">
              {t("modelUse.link")}
            </button>
          )}
          {!modelOn && onModelLog && (
            <button type="button" onClick={onModelLog} className="self-start text-xs font-medium text-fg-2 underline-offset-2 hover:text-accent hover:underline">
              {t("coding.modelLog")}
            </button>
          )}
        </div>
      </details>
      {/* Waiting for a decision, so in view as soon as an answer was read; folds away to code by hand. */}
      {proposals.length > 0 && (
        <details ref={waiting} open className="mb-3 text-xs">
          <summary className="mb-1.5 cursor-pointer font-medium text-accent">{t("coding.proposals", { n: proposals.length })}</summary>
          <Proposals
            proposals={proposals}
            codes={codes}
            byId={byId}
            here={here}
            flash={flash}
            passage={(s, e) => display(passage(s, e))}
            meta={(speaker, s) => display(meta(speaker, s))}
            display={display}
            onPlay={onPlay}
            onAccept={onAccept}
            onReject={onReject}
          />
        </details>
      )}
      <p className="mb-1.5 text-xs text-muted">{t("coding.quickHint")}</p>
      {codes.length === 0 && <p className="mb-2 text-xs leading-relaxed text-muted">{t("coding.empty")}</p>}
      <form
        className="mb-2 flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <TextInput value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("coding.newPlaceholder")} aria-label={t("coding.add")} className="h-8 text-xs" />
        <IconButton label={t("coding.add")} size="sm" type="submit" disabled={!draft.trim()}>
          <Plus className="size-4" />
        </IconButton>
      </form>
      <ul className="flex flex-col">
        {tree.map(({ code, sub }) => (
          <CodeRow
            key={code.id}
            code={code}
            sub={sub}
            mains={open === code.id ? codes.filter((c) => !c.parent && c.id !== code.id) : []}
            hasSubcodes={open === code.id && codes.some((c) => c.parent === code.id)}
            showCoder={several}
            count={counts.get(code.id) ?? 0}
            here={hereCodes.has(code.id)}
            hereCodings={here}
            flash={flash}
            open={open === code.id}
            inStudy={inStudy}
            onToggle={() => setOpen(open === code.id ? null : code.id)}
            onApply={() => onApply(code)}
            onChange={onChangeCode}
            onDelete={() => {
              setOpen(null);
              onDeleteCode(code.id);
            }}
            onMerge={codes.length > 1 ? () => setMergeFrom(code.id) : undefined}
            codings={open === code.id ? codings.filter((c) => c.code === code.id) : []}
            passage={(s, e) => display(passage(s, e))}
            meta={(speaker, s) => display(meta(speaker, s))}
            display={display}
            onPlay={onPlay}
            onRemoveCoding={onRemoveCoding}
            onChangeCodingMemo={onChangeCodingMemo}
            onKeepCoding={onKeepCoding}
          />
        ))}
      </ul>
      <MergeCodesDialog
        open={mergeFrom !== null}
        codes={codes}
        initial={mergeFrom ? [mergeFrom] : []}
        usage={(id) => counts.get(id) ?? 0}
        onClose={() => setMergeFrom(null)}
        onMerge={async (sources, target, name) => {
          await onMergeCodes(sources, target, name);
          setOpen(target);
        }}
      />
    </div>
  );
}

function Swatch({ color, className }: { color: string; className?: string }) {
  return <span className={cx("inline-block size-2.5 shrink-0 rounded-full", className)} style={{ background: color }} />;
}

function CodeRow({
  code,
  sub,
  mains,
  hasSubcodes,
  showCoder,
  count,
  here,
  hereCodings,
  flash,
  open,
  inStudy,
  onToggle,
  onApply,
  onChange,
  onDelete,
  codings,
  passage,
  meta,
  display,
  onPlay,
  onRemoveCoding,
  onChangeCodingMemo,
  onKeepCoding,
  onMerge,
}: {
  code: Code;
  /** A subcode: shown indented under its main code. */
  sub: boolean;
  /** The main codes it can be put under. */
  mains: Code[];
  /** It has subcodes itself, so it stays a main code. */
  hasSubcodes: boolean;
  /** Show who coded each passage (more than one coder). */
  showCoder: boolean;
  count: number;
  /** A passage of this code is at the text cursor. */
  here: boolean;
  hereCodings: string[];
  /** A passage to draw attention to for a moment (clicked in the text). */
  flash: string | null;
  open: boolean;
  inStudy: boolean;
  onToggle: () => void;
  onApply: () => void;
  onChange: (code: Code) => boolean | void;
  onDelete: () => void;
  codings: Coding[];
  passage: (s: number, e: number) => string;
  meta: (speaker: string, s: number) => string;
  display: (text: string) => string;
  onPlay: (s: number) => void;
  onRemoveCoding: (id: string) => void;
  onChangeCodingMemo: (id: string, memo: string) => void;
  onKeepCoding: (id: string) => void;
  onMerge?: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(code.name);
  const [description, setDescription] = useState(code.description);
  const [memo, setMemo] = useState(code.memo);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    setName(code.name);
    setDescription(code.description);
    setMemo(code.memo);
  }, [code.id, code.name, code.description, code.memo]);
  const color = codeColor(code);
  const save = (patch: Partial<Code>) => onChange({ ...code, ...patch }) !== false;

  return (
    <li data-code-row={code.id} className={cx("rounded-lg", open && "mb-1 border border-line bg-surface-2", sub && "ml-4")}>
      <div
        className={cx("group flex items-center gap-1.5 rounded-lg px-1.5 py-1 hover:bg-surface-3", here && "bg-surface-3")}
        style={here ? { boxShadow: `inset 3px 0 0 ${color}` } : undefined}
        title={here ? t("coding.hereHint") : undefined}
      >
        <button onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-2 text-left text-[13px]" aria-expanded={open} title={code.description || undefined}>
          {open ? <ChevronDown className="size-3.5 shrink-0 text-muted" /> : <ChevronRight className="size-3.5 shrink-0 text-muted" />}
          <Swatch color={color} />
          <span className="truncate">{code.name}</span>
          {count > 0 && <span className="shrink-0 text-xs text-muted tabular-nums">{t("coding.times", { n: count })}</span>}
        </button>
        {/* Keeps the selection in the transcript: the button must not take the focus on press. */}
        <IconButton label={t("coding.apply", { name: code.name })} size="sm" onMouseDown={(e) => e.preventDefault()} onClick={onApply}>
          <Plus className="size-3.5" />
        </IconButton>
      </div>
      {open && (
        <div className="flex flex-col gap-2 px-2.5 pt-1 pb-2.5">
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
          <TextInput
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              const trimmed = name.trim();
              if (!trimmed) setName(code.name);
              else if (trimmed !== code.name && !save({ name: trimmed })) setName(code.name);
            }}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            aria-label={t("coding.name")}
            className="h-8 text-xs"
          />
          <textarea
            value={description}
            rows={2}
            spellCheck
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() => description !== code.description && save({ description })}
            placeholder={t("coding.descriptionPlaceholder")}
            aria-label={t("coding.description")}
            className={AREA}
          />
          {sub ? (
            <p className="text-[11px] text-muted">{t("coding.colorFromMain")}</p>
          ) : (
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={t("coding.color")}>
            {CODE_COLORS.map((c, i) => (
              <button
                key={c}
                role="radio"
                aria-checked={hueOf(code.color) === i}
                aria-label={`${t("coding.color")} ${i + 1}`}
                onClick={() => save({ color: i })}
                className={cx("size-4 rounded-full ring-offset-1 ring-offset-surface-2", hueOf(code.color) === i && "ring-2 ring-fg-2")}
                style={{ background: c }}
              />
            ))}
          </div>
          )}
          <textarea
            value={memo}
            rows={2}
            spellCheck
            onChange={(e) => setMemo(e.target.value)}
            onBlur={() => memo !== code.memo && save({ memo })}
            placeholder={t("coding.memoPlaceholder")}
            aria-label={t("coding.memo")}
            className={AREA}
          />
          <div>
            <h5 className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">{t("coding.passages")}</h5>
            {codings.length === 0 ? (
              <p className="text-xs text-muted">{t("coding.noPassages")}</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {codings.map((c) => (
                  <PassageItem
                    key={c.id}
                    active={hereCodings.includes(c.id)}
                    flash={flash === c.id}
                    coding={c}
                    color={color}
                    showCoder={showCoder}
                    text={passage(c.s, c.e)}
                    meta={meta(c.speaker, c.s)}
                    memoText={c.memo ? display(c.memo) : ""}
                    onPlay={() => onPlay(c.s)}
                    onRemove={() => onRemoveCoding(c.id)}
                    onMemo={(m) => onChangeCodingMemo(c.id, m)}
                    onKeep={() => onKeepCoding(c.id)}
                  />
                ))}
              </ul>
            )}
          </div>
          {deleting ? (
            <div className="rounded-lg bg-danger/10 p-2 text-xs text-fg">
              <p>{t(inStudy ? "coding.removeConfirmStudy" : "coding.removeConfirm", { name: code.name })}</p>
              <div className="mt-2 flex gap-1.5">
                <Button size="sm" variant="danger" onClick={onDelete}>
                  {t("coding.remove")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setDeleting(false)}>
                  {t("common.cancel")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1">
              {onMerge && (
                <Button size="sm" variant="ghost" icon={<GitMerge className="size-3.5" />} className="text-muted" onClick={onMerge}>
                  {t("merge.with")}
                </Button>
              )}
              <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} className="text-muted" onClick={() => setDeleting(true)}>
                {t("coding.remove")}
              </Button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function PassageItem({
  active,
  flash,
  coding: c,
  color,
  showCoder,
  text,
  meta,
  memoText,
  onPlay,
  onRemove,
  onMemo,
  onKeep,
}: {
  /** At the text cursor. */
  active: boolean;
  flash: boolean;
  coding: Coding;
  color: string;
  showCoder: boolean;
  text: string;
  meta: string;
  memoText: string;
  onPlay: () => void;
  onRemove: () => void;
  onMemo: (memo: string) => void;
  onKeep: () => void;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(c.memo);
  useEffect(() => {
    if (!editing) setDraft(c.memo);
  }, [c.memo, editing]);
  const commit = () => {
    setEditing(false);
    const next = draft.trim();
    if (next !== c.memo) onMemo(next);
  };
  return (
    <li
      data-coding={c.id}
      className={cx("group/p flex flex-col gap-1 rounded-md border-l-2 bg-surface px-2 py-1.5 transition-shadow", flash && "anim-pop")}
      // At the cursor: a thin ring; the passage opened by clicking the text: a thick one.
      style={{ borderColor: color, ...(flash ? { boxShadow: `0 0 0 2.5px ${color}` } : active ? { boxShadow: `0 0 0 1px ${color}` } : {}) }}
    >
      <div className="flex items-start gap-1">
        <button onClick={onPlay} className="min-w-0 flex-1 text-left">
          <p className="line-clamp-3 text-xs leading-relaxed">{text}</p>
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
            <Play className="size-2.5" />
            {meta}
            {c.origin === "model" &&
              (c.round ? (
                <span title={t("coding.inLayer")} className="inline-flex">
                  <Sparkles className="size-2.5 text-accent" aria-label={t("coding.inLayer")} />
                </span>
              ) : (
                <Sparkles className="size-2.5" aria-label={t("coding.fromModel")} />
              ))}
            {showCoder && <span>· {c.coder || t("coding.me")}</span>}
          </p>
        </button>
        <IconButton
          label={t("coding.passageMemo")}
          size="sm"
          active={editing || !!c.memo}
          className={cx(!editing && !c.memo && "opacity-0 group-hover/p:opacity-100 focus:opacity-100")}
          onClick={() => setEditing((v) => !v)}
        >
          <StickyNote className="size-3.5" />
        </IconButton>
        {c.round && (
          <IconButton label={t("coding.keepCoding")} size="sm" className="opacity-0 group-hover/p:opacity-100 focus:opacity-100" onClick={onKeep}>
            <Check className="size-3.5" />
          </IconButton>
        )}
        <IconButton label={t("coding.removeCoding")} size="sm" className="opacity-0 group-hover/p:opacity-100 focus:opacity-100" onClick={onRemove}>
          <X className="size-3.5" />
        </IconButton>
      </div>
      {editing ? (
        <textarea
          autoFocus
          rows={2}
          spellCheck
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setDraft(c.memo);
              setEditing(false);
            } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              commit();
            }
          }}
          placeholder={t("coding.passageMemoPlaceholder")}
          aria-label={t("coding.passageMemo")}
          className={AREA}
        />
      ) : (
        c.memo && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded px-1 py-0.5 text-left text-[11px] leading-snug text-fg-2 italic hover:bg-surface-2"
            title={t("coding.passageMemo")}
          >
            {memoText}
          </button>
        )
      )}
    </li>
  );
}

function Proposals({
  proposals,
  codes,
  byId,
  here,
  flash,
  passage,
  meta,
  display,
  onPlay,
  onAccept,
  onReject,
}: {
  proposals: Proposal[];
  codes: Code[];
  byId: Map<string, Code>;
  here: string[];
  flash: string | null;
  passage: (s: number, e: number) => string;
  meta: (speaker: string, s: number) => string;
  display: (text: string) => string;
  onPlay: (s: number) => void;
  onAccept: (ids: string[]) => void;
  onReject: (ids: string[]) => void;
}) {
  const t = useT();
  const [confirmReject, setConfirmReject] = useState(false);
  const sorted = useMemo(() => [...proposals].sort((a, b) => a.s - b.s || a.n - b.n), [proposals]);
  const all = sorted.map((p) => p.id);
  // The colour each proposed new code will get, so its proposals already show in it.
  const colors = useMemo(() => proposalColors(codes, proposals), [codes, proposals]);
  useEffect(() => {
    if (proposals.length <= 1) setConfirmReject(false);
  }, [proposals.length]);
  return (
    <section className="rounded-xl border border-accent/30 bg-accent/5 p-2.5">
      <p className="text-xs leading-relaxed text-muted">{t("coding.proposalsHint")}</p>
      {confirmReject ? (
        <div className="mt-2 rounded-lg bg-danger/10 p-2 text-xs text-fg">
          <p>{t("coding.rejectAllConfirm", { n: proposals.length })}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                setConfirmReject(false);
                onReject(all);
              }}
            >
              {t("coding.rejectAll")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmReject(false)}>
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" icon={<Check className="size-3.5" />} onClick={() => onAccept(all)}>
            {t("coding.acceptAll")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => (proposals.length > 1 ? setConfirmReject(true) : onReject(all))}>
            {t("coding.rejectAll")}
          </Button>
        </div>
      )}
      <ul className="mt-2.5 flex max-h-[60vh] flex-col gap-2 overflow-y-auto p-0.5">
        {sorted.map((p) => {
          const code = p.code ? byId.get(p.code) : undefined;
          const fresh = !code && p.newCode ? colors.get(normalizeName(p.newCode)) : undefined;
          const color = code ? codeColor(code) : fresh !== undefined ? codeColor({ color: fresh }) : undefined;
          const ring = color ?? "var(--accent)";
          const active = here.includes(p.id);
          const flashed = flash === p.id;
          // A subcode is shown with its main code, so the whole name can be read.
          const label = code ? codeLabel(code, codes) : (p.newCode ?? t("coding.deleted"));
          return (
            <li
              key={p.id}
              data-proposal={p.id}
              className={cx("rounded-lg border border-line bg-surface p-2 transition-shadow", flashed && "anim-pop")}
              style={{
                ...(color ? { borderLeft: `3px solid ${color}` } : {}),
                ...(flashed ? { boxShadow: `0 0 0 2.5px ${ring}` } : active ? { boxShadow: `0 0 0 1px ${ring}` } : {}),
              }}
            >
              <div className="flex items-start gap-1.5">
                <button
                  type="button"
                  onClick={() => onPlay(p.s)}
                  className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5 text-left"
                >
                  <span
                    className="inline-flex min-w-0 max-w-full items-start gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] leading-snug font-medium"
                    style={color ? { background: `color-mix(in srgb, ${color} 14%, transparent)` } : undefined}
                  >
                    {color && <Swatch color={color} className="mt-[3px] size-2" />}
                    <span className="break-words">{label}</span>
                  </span>
                  {!code && p.newCode && <span className="text-[11px] text-muted">{t("coding.newCode")}</span>}
                  {isDoubt(p.reason) && (
                    <span className="rounded bg-warn-soft px-1 text-[11px] font-medium text-warn" title={t("coding.doubtHint")}>
                      {t("coding.doubt")}
                    </span>
                  )}
                </button>
                <IconButton label={t("coding.accept")} size="sm" onClick={() => onAccept([p.id])}>
                  <Check className="size-3.5" />
                </IconButton>
                <IconButton label={t("coding.reject")} size="sm" onClick={() => onReject([p.id])}>
                  <X className="size-3.5" />
                </IconButton>
              </div>
              <button type="button" onClick={() => onPlay(p.s)} className="mt-1.5 w-full text-left">
                <p className="line-clamp-4 text-xs leading-relaxed">{passage(p.s, p.e)}</p>
                {p.reason && <p className="mt-1 text-[11px] leading-snug text-fg-2 italic">{display(reasonText(p.reason))}</p>}
                <p className="mt-1 flex items-center gap-1 text-[11px] text-muted">
                  <Play className="size-2.5" />
                  {meta(p.speaker, p.s)}
                </p>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const layerAction = "inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-fg-2 hover:bg-surface-2 hover:text-fg";

/**
 * The layers of the coding, like layers in an image editor: the researcher's own coding, and one
 * layer per language model round. Each can be hidden; a model layer can be merged into the own
 * coding or deleted (until then it can always be deleted in one go).
 */
function Layers({
  layers,
  own,
  hidden,
  inStudy,
  onToggle,
  onKeep,
  onUndo,
}: {
  layers: { round: string; codings: Coding[]; at: number }[];
  own: number;
  hidden: Set<string>;
  inStudy: boolean;
  onToggle: (key: string) => void;
  onKeep: (round: string) => void;
  onUndo: (round: string) => void;
}) {
  const t = useT();
  const [confirm, setConfirm] = useState<{ round: string; kind: "keep" | "undo" } | null>(null);
  const locale = useApp((s) => s.settings.uiLanguage) === "nl" ? "nl-NL" : "en-GB";
  const eye = (key: string) => {
    const off = hidden.has(key);
    return (
      <button
        onClick={() => onToggle(key)}
        aria-pressed={!off}
        aria-label={t(off ? "coding.layerShow" : "coding.layerHide")}
        title={t(off ? "coding.layerShow" : "coding.layerHide")}
        className="grid size-6 shrink-0 place-items-center rounded-md text-fg-2 hover:bg-surface-2 hover:text-fg"
      >
        {off ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
      </button>
    );
  };
  const row = (key: string, icon: ReactNode, name: string, n: number) => (
    <div className={cx("flex items-start gap-1.5", hidden.has(key) && "opacity-60")}>
      {eye(key)}
      <span className="mt-1 shrink-0">{icon}</span>
      <span className="min-w-0 flex-1 pt-0.5">
        <span className="block font-medium text-fg">{name}</span>
        <span className="block text-[11px] text-muted">{hidden.has(key) ? t("coding.layerHidden") : t("coding.layerCount", { n })}</span>
      </span>
    </div>
  );
  return (
    <section className="mt-3 rounded-xl border border-line bg-surface-2 p-2.5">
      <h4 className="flex items-center gap-1.5 text-[13px] font-semibold">
        <Layers3 className="size-3.5 text-accent" />
        {t("coding.layerTitle")}
      </h4>
      <p className="mt-0.5 text-xs leading-relaxed text-muted">{t("coding.layerHint")}</p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {[...layers].reverse().map((l) => {
          const date = new Date(l.at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
          const asking = confirm?.round === l.round ? confirm.kind : null;
          return (
            <li key={l.round} className="rounded-lg border border-line bg-surface p-1.5 text-xs">
              {row(l.round, <Sparkles className="size-3.5 shrink-0 text-accent" />, t("coding.layerModel", { date }), l.codings.length)}
              {asking ? (
                <div className={cx("mt-1.5 rounded-lg p-2 text-fg", asking === "undo" ? "bg-danger/10" : "bg-accent/10")}>
                  <p>
                    {asking === "undo"
                      ? t(inStudy ? "coding.layerUndoConfirmStudy" : "coding.layerUndoConfirm", { n: l.codings.length })
                      : t("coding.layerKeepConfirm", { n: l.codings.length })}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant={asking === "undo" ? "danger" : "primary"}
                      icon={asking === "undo" ? <Trash2 className="size-3.5" /> : <Merge className="size-3.5" />}
                      onClick={() => {
                        setConfirm(null);
                        if (asking === "undo") onUndo(l.round);
                        else onKeep(l.round);
                      }}
                    >
                      {t(asking === "undo" ? "coding.layerUndo" : "coding.layerKeep")}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                      {t("common.cancel")}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-1 flex flex-wrap gap-0.5">
                  <button className={layerAction} onClick={() => setConfirm({ round: l.round, kind: "keep" })}>
                    <Merge className="size-3.5" />
                    {t("coding.layerKeep")}
                  </button>
                  <button className={cx(layerAction, "hover:text-danger")} onClick={() => setConfirm({ round: l.round, kind: "undo" })}>
                    <Trash2 className="size-3.5" />
                    {t("coding.layerUndo")}
                  </button>
                </div>
              )}
            </li>
          );
        })}
        <li className="rounded-lg border border-line bg-surface p-1.5 text-xs">{row("own", <StickyNote className="size-3.5 shrink-0 text-fg-2" />, t("coding.layerOwn"), own)}</li>
      </ul>
    </section>
  );
}
