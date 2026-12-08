// The Codes panel: the codebook, coding the selected text with a code, the passages each code
// has in this interview, and a language model's proposals waiting to be accepted or rejected.

import { Check, ChevronDown, ChevronRight, Play, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, cx, IconButton, Select, Switch, TextInput } from "@/components/ui";
import { PanelTitle } from "@/editor/panels";
import { CODE_COLORS, codeColor, codeTree, codingCounts } from "@/lib/coding";
import { useT } from "@/lib/i18n";
import type { Code, Coding, Proposal } from "@/lib/types";

const AREA =
  "w-full resize-y rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20";

export function CodesPanel({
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
  onAccept,
  onReject,
  onModel,
  coderName,
  onCoderName,
  coders,
  viewCoder,
  onViewCoder,
}: {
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
  onChangeCode: (code: Code) => void;
  onDeleteCode: (id: string) => void;
  onRemoveCoding: (id: string) => void;
  onAccept: (ids: string[]) => void;
  onReject: (ids: string[]) => void;
  onModel: () => void;
  /** The researcher's name as a coder ("" = not given). */
  coderName: string;
  onCoderName: (name: string) => void;
  /** The coders who coded in this interview. */
  coders: string[];
  /** Whose coding is shown ("" = everyone's). */
  viewCoder: string;
  onViewCoder: (coder: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const [coder, setCoder] = useState(coderName);
  // More than one coder in this interview: show who coded what.
  const several = useMemo(() => new Set(codings.map((c) => c.coder ?? "")).size > 1, [codings]);
  const [draft, setDraft] = useState("");
  const counts = useMemo(() => codingCounts(codings), [codings]);
  const byId = useMemo(() => new Map(codes.map((c) => [c.id, c])), [codes]);

  const add = () => {
    const name = draft.trim();
    if (!name) return;
    onAddCode(name);
    setDraft("");
  };

  return (
    <div>
      <PanelTitle hint={inStudy ? t("coding.hintStudy") : t("coding.hintAlone")}>{t("coding.title")}</PanelTitle>
      <div className="mb-3 flex flex-col gap-2.5">
        <Button variant="secondary" size="sm" icon={<Sparkles className="size-3.5" />} onClick={onModel} className="self-start">
          {t("coding.withModel")}
        </Button>
        <label className="flex items-center gap-2 text-xs text-fg-2">
          <span className="shrink-0">{t("coding.coder")}</span>
          <TextInput
            value={coder}
            onChange={(e) => setCoder(e.target.value)}
            onBlur={() => coder.trim() !== coderName && onCoderName(coder.trim())}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            placeholder={t("coding.coderPlaceholder")}
            className="h-7 text-xs"
          />
        </label>
        {coders.length > 1 && (
          <label className="flex items-center gap-2 text-xs text-fg-2">
            <span className="shrink-0">{t("coding.showOf")}</span>
            <Select value={viewCoder} onChange={(e) => onViewCoder(e.target.value)} className="h-7 text-xs">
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
      </div>

      {proposals.length > 0 && (
        <Proposals proposals={proposals} byId={byId} passage={passage} meta={meta} onPlay={onPlay} onAccept={onAccept} onReject={onReject} />
      )}

      <h4 className="mt-4 mb-1.5 text-xs font-semibold text-fg-2">
        {t("coding.codebook")} {codes.length > 0 && <span className="font-normal text-muted">({codes.length})</span>}
      </h4>
      {codes.length === 0 && <p className="mb-2 text-xs leading-relaxed text-muted">{t("coding.empty")}</p>}
      <ul className="flex flex-col">
        {codeTree(codes).map(({ code, sub }) => (
          <CodeRow
            key={code.id}
            code={code}
            sub={sub}
            mains={codes.filter((c) => !c.parent && c.id !== code.id)}
            hasSubcodes={codes.some((c) => c.parent === code.id)}
            showCoder={several}
            count={counts.get(code.id) ?? 0}
            open={open === code.id}
            inStudy={inStudy}
            onToggle={() => setOpen(open === code.id ? null : code.id)}
            onApply={() => onApply(code)}
            onChange={onChangeCode}
            onDelete={() => {
              setOpen(null);
              onDeleteCode(code.id);
            }}
            codings={codings.filter((c) => c.code === code.id)}
            passage={passage}
            meta={meta}
            onPlay={onPlay}
            onRemoveCoding={onRemoveCoding}
          />
        ))}
      </ul>
      <form
        className="mt-2 flex gap-1.5"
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
  open,
  inStudy,
  onToggle,
  onApply,
  onChange,
  onDelete,
  codings,
  passage,
  meta,
  onPlay,
  onRemoveCoding,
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
  open: boolean;
  inStudy: boolean;
  onToggle: () => void;
  onApply: () => void;
  onChange: (code: Code) => void;
  onDelete: () => void;
  codings: Coding[];
  passage: (s: number, e: number) => string;
  meta: (speaker: string, s: number) => string;
  onPlay: (s: number) => void;
  onRemoveCoding: (id: string) => void;
}) {
  const t = useT();
  const [name, setName] = useState(code.name);
  const [description, setDescription] = useState(code.description);
  const [memo, setMemo] = useState(code.memo);
  const [deleting, setDeleting] = useState(false);
  const color = codeColor(code);
  const save = (patch: Partial<Code>) => onChange({ ...code, ...patch });

  return (
    <li className={cx("rounded-lg", open && "mb-1 border border-line bg-surface-2", sub && "ml-4")}>
      <div className="group flex items-center gap-1.5 rounded-lg px-1.5 py-1 hover:bg-surface-3">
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
            <label className="flex items-center gap-2 text-xs text-fg-2">
              <span className="shrink-0">{t("coding.under")}</span>
              <Select value={code.parent ?? ""} onChange={(e) => save({ parent: e.target.value || undefined })} className="h-7 text-xs">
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
            onBlur={() => name.trim() && name.trim() !== code.name && save({ name: name.trim() })}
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
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={t("coding.color")}>
            {CODE_COLORS.map((c, i) => (
              <button
                key={c}
                role="radio"
                aria-checked={code.color % CODE_COLORS.length === i}
                aria-label={`${t("coding.color")} ${i + 1}`}
                onClick={() => save({ color: i })}
                className={cx("size-4 rounded-full ring-offset-1 ring-offset-surface-2", code.color % CODE_COLORS.length === i && "ring-2 ring-fg-2")}
                style={{ background: c }}
              />
            ))}
          </div>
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
                  <li key={c.id} className="group/p flex items-start gap-1 rounded-md border-l-2 bg-surface px-2 py-1.5" style={{ borderColor: color }}>
                    <button onClick={() => onPlay(c.s)} className="min-w-0 flex-1 text-left">
                      <p className="line-clamp-3 text-xs leading-relaxed">{passage(c.s, c.e)}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
                        <Play className="size-2.5" />
                        {meta(c.speaker, c.s)}
                        {c.origin === "model" && <Sparkles className="size-2.5" aria-label={t("coding.fromModel")} />}
                        {showCoder && <span>· {c.coder || t("coding.me")}</span>}
                      </p>
                    </button>
                    <IconButton label={t("coding.removeCoding")} size="sm" className="opacity-0 group-hover/p:opacity-100 focus:opacity-100" onClick={() => onRemoveCoding(c.id)}>
                      <X className="size-3.5" />
                    </IconButton>
                  </li>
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
            <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} className="self-start text-muted" onClick={() => setDeleting(true)}>
              {t("coding.remove")}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function Proposals({
  proposals,
  byId,
  passage,
  meta,
  onPlay,
  onAccept,
  onReject,
}: {
  proposals: Proposal[];
  byId: Map<string, Code>;
  passage: (s: number, e: number) => string;
  meta: (speaker: string, s: number) => string;
  onPlay: (s: number) => void;
  onAccept: (ids: string[]) => void;
  onReject: (ids: string[]) => void;
}) {
  const t = useT();
  const sorted = useMemo(() => [...proposals].sort((a, b) => a.s - b.s || a.n - b.n), [proposals]);
  const all = sorted.map((p) => p.id);
  return (
    <section className="rounded-xl border border-accent/30 bg-accent/5 p-2.5">
      <h4 className="flex items-center gap-1.5 text-[13px] font-semibold">
        <Sparkles className="size-3.5 text-accent" />
        {t("coding.proposals", { n: proposals.length })}
      </h4>
      <p className="mt-0.5 text-xs leading-relaxed text-muted">{t("coding.proposalsHint")}</p>
      <div className="mt-2 flex gap-1.5">
        <Button size="sm" variant="secondary" icon={<Check className="size-3.5" />} onClick={() => onAccept(all)}>
          {t("coding.acceptAll")}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onReject(all)}>
          {t("coding.rejectAll")}
        </Button>
      </div>
      <ul className="mt-2.5 flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
        {sorted.map((p) => {
          const code = p.code ? byId.get(p.code) : undefined;
          const label = code?.name ?? p.newCode ?? t("coding.deleted");
          return (
            <li key={p.id} className="rounded-lg border border-line bg-surface p-2">
              <div className="flex items-center gap-1.5">
                <span
                  className={cx("flex min-w-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium", !code && "border-dashed")}
                  style={{ borderColor: code ? codeColor(code) : undefined }}
                >
                  {code && <Swatch color={codeColor(code)} className="size-2" />}
                  <span className="truncate">{label}</span>
                  {!code && p.newCode && <span className="shrink-0 font-normal text-muted">· {t("coding.newCode")}</span>}
                </span>
                <span className="flex-1" />
                <IconButton label={t("coding.accept")} size="sm" onClick={() => onAccept([p.id])}>
                  <Check className="size-3.5" />
                </IconButton>
                <IconButton label={t("coding.reject")} size="sm" onClick={() => onReject([p.id])}>
                  <X className="size-3.5" />
                </IconButton>
              </div>
              <button onClick={() => onPlay(p.s)} className="mt-1.5 w-full text-left">
                <p className="line-clamp-4 text-xs leading-relaxed">{passage(p.s, p.e)}</p>
                {p.reason && <p className="mt-1 text-[11px] leading-snug text-fg-2 italic">{p.reason}</p>}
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
