// The codebook log: every change to the study's codebook, newest first, grouped by day, with the
// model's answer and the package for a codebook built with a model. Saved as a text file for a
// methods section or an appendix (how the codebook came about).

import { Check, ClipboardCopy, FileDown } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, Dialog, Switch } from "@/components/ui";
import { anonymizeText } from "@/lib/anonymize";
import { api, errorMessage } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { useT, type TFn } from "@/lib/i18n";
import { pickSavePath } from "@/lib/platform";
import { useApp } from "@/lib/store";
import type { AnonymizeRule, CodebookEvent, Language, Study } from "@/lib/types";

const list = (names: string[] | undefined, max = 12) => {
  const all = names ?? [];
  return all.length > max ? `${all.slice(0, max).join(", ")} … (+${all.length - max})` : all.join(", ");
};

/** One event as a sentence. */
export function eventText(e: CodebookEvent, t: TFn): string {
  const main = (name?: string) => name || t("codebookLog.mainCode");
  switch (e.kind) {
    case "added":
      return (e.names?.length ?? 0) === 1 ? t("codebookLog.added1", { name: e.names?.[0] ?? "" }) : t("codebookLog.added", { n: e.names?.length ?? 0, list: list(e.names) });
    case "removed":
      return (e.names?.length ?? 0) === 1 ? t("codebookLog.removed1", { name: e.names?.[0] ?? "" }) : t("codebookLog.removed", { n: e.names?.length ?? 0, list: list(e.names) });
    case "renamed":
      return t("codebookLog.renamed", { from: e.from ?? "", to: e.to ?? "" });
    case "moved":
      return t("codebookLog.moved", { name: e.names?.[0] ?? "", from: main(e.from), to: main(e.to) });
    case "described":
      return e.text ? t("codebookLog.described", { name: e.names?.[0] ?? "" }) : t("codebookLog.undescribed", { name: e.names?.[0] ?? "" });
    case "merged":
      return t("codebookLog.merged", { list: list(e.names), to: e.to ?? "" });
    case "built":
      return t(e.model ? "codebookLog.builtModel" : "codebookLog.built", { model: e.model ?? "", before: e.before ?? 0, n: e.n ?? 0 });
    case "descriptions":
      return t(e.model ? "codebookLog.descriptionsModel" : "codebookLog.descriptions", { model: e.model ?? "", n: e.n ?? 0 });
    case "imported":
      return t("codebookLog.imported", { n: e.n ?? 0 });
    case "cleared":
      return t("codebookLog.cleared", { n: e.n ?? 0 });
    case "checked":
      return t("codebookLog.checked", { name: e.names?.[0] ?? "", interview: e.names?.[1] ?? "" });
    case "left":
      return t("codebookLog.left", { name: e.names?.[0] ?? "", interview: e.names?.[1] ?? "" });
    case "undone":
      return t("codebookLog.undone", {
        what: t(
          e.from === "built"
            ? "codebookLog.what.built"
            : e.from === "merged"
              ? "codebookLog.what.merged"
              : e.from === "descriptions"
                ? "codebookLog.what.descriptions"
                : e.from === "checked" || e.from === "left"
                  ? "codebookLog.what.later"
                  : e.from === "removed"
                    ? "codebookLog.what.removed"
                    : e.from === "cleared"
                      ? "codebookLog.what.cleared"
                      : "codebookLog.what.other",
        ),
      });
    default:
      return e.kind;
  }
}

const dayOf = (at: number, lang: Language) => new Date(at).toLocaleDateString(lang === "nl" ? "nl-NL" : "en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const timeOf = (at: number, lang: Language) => new Date(at).toLocaleTimeString(lang === "nl" ? "nl-NL" : "en-GB", { hour: "2-digit", minute: "2-digit" });

/** The log as Markdown, oldest first: for a methods section or an appendix. */
export function codebookLogMarkdown(study: Study, t: TFn, lang: Language): string {
  const out = [`# ${t("codebookLog.title")}: ${study.name}`, ""];
  let day = "";
  for (const e of study.codebookLog ?? []) {
    const d = dayOf(e.at, lang);
    if (d !== day) {
      out.push("", `## ${d}`, "");
      day = d;
    }
    out.push(`- ${timeOf(e.at, lang)} ${eventText(e, t)}`);
    if (e.kind === "described" && e.text) out.push(`  > ${e.text.replace(/\n+/g, " ")}`);
    if (e.kind === "built" && e.text) out.push("", `  ${t("codebookLog.answer")}:`, "", "  ```", ...e.text.split("\n").map((l) => `  ${l}`), "  ```", "");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
}

export function CodebookLogDialog({
  open,
  onClose,
  study,
  rules,
  blocked,
}: {
  open: boolean;
  onClose: () => void;
  study: Study;
  /** Every interview's pseudonymisation rules and the study's, as the codebook export uses them. */
  rules: AnonymizeRule[];
  /** Says so, and is true, when a pseudonymised file cannot be made now. */
  blocked: (anon: boolean) => boolean;
}) {
  const t = useT();
  const [pseudo, setPseudo] = useState(true);
  const lang = useApp((s) => s.settings.uiLanguage);
  const days = useMemo(() => {
    const out: { day: string; events: CodebookEvent[] }[] = [];
    for (const e of [...(study.codebookLog ?? [])].reverse()) {
      const day = dayOf(e.at, lang);
      if (out[out.length - 1]?.day !== day) out.push({ day, events: [] });
      out[out.length - 1].events.push(e);
    }
    return out;
  }, [study.codebookLog, lang]);

  const save = async () => {
    if (blocked(pseudo)) return;
    // Code names, descriptions and the study's name can hold names: pseudonymised like the codebook.
    const use = pseudo ? rules : [];
    const path = await pickSavePath(`${anonymizeText(study.name, use)} - ${t("codebookLog.file")}.md`, "md");
    if (!path) return;
    try {
      await api.writeFile(path, new TextEncoder().encode(anonymizeText(codebookLogMarkdown(study, t, lang), use)));
      useApp.getState().toast(t("coding.exported", { path }), "ok", { label: t("export.show"), run: () => void api.revealInFolder(path) });
    } catch (e) {
      useApp.getState().toast(errorMessage(e), "error");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t("codebookLog.title")}
      description={t("codebookLog.description")}
      width={640}
      footer={
        <>
          {rules.length > 0 && (
            <div className="mr-auto">
              <Switch checked={pseudo} onChange={setPseudo} label={t("export.anonymize")} />
            </div>
          )}
          <Button variant="ghost" icon={<FileDown className="size-4" />} disabled={days.length === 0} onClick={() => void save()}>
            {t("codebookLog.save")}
          </Button>
          <Button variant="primary" onClick={onClose}>
            {t("common.close")}
          </Button>
        </>
      }
    >
      {days.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong px-4 py-8 text-center text-[13px] text-fg-2">{t("codebookLog.empty")}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {days.map(({ day, events }) => (
            <section key={day}>
              <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-muted uppercase">{day}</h3>
              <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
                {events.map((e, i) => (
                  <li key={`${e.at}-${i}`} className="flex gap-3 px-3 py-2 text-[13px]">
                    <span className="w-11 shrink-0 text-xs text-muted tabular-nums">{timeOf(e.at, lang)}</span>
                    <div className="min-w-0 flex-1">
                      <p className={e.kind === "built" || e.kind === "cleared" ? "font-medium" : undefined}>{eventText(e, t)}</p>
                      {e.kind === "described" && e.text && <p className="mt-0.5 text-xs text-fg-2">{e.text}</p>}
                      {(e.text || e.package) && (e.kind === "built" || e.kind === "descriptions") && (
                        <div className="mt-1 flex flex-wrap gap-x-4">
                          {e.text && <Text label={t("codebookLog.answer")} text={e.text} />}
                          {e.package && <Text label={t("codebookLog.package")} text={e.package} />}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Dialog>
  );
}

/** A text kept with an event (the model's answer, the package), folded away, with a copy button. */
function Text({ label, text }: { label: string; text: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <details className="w-full text-xs">
      <summary className="cursor-pointer text-accent">{label}</summary>
      <div className="relative mt-1">
        <pre className="max-h-60 overflow-auto rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-fg-2">{text}</pre>
        <Button
          size="sm"
          variant="ghost"
          className="absolute top-1 right-1"
          icon={copied ? <Check className="size-3.5" /> : <ClipboardCopy className="size-3.5" />}
          onClick={() => void copyText(text).then(() => setCopied(true))}
        >
          {copied ? t("model.copied") : t("codebookLog.copy")}
        </Button>
      </div>
    </details>
  );
}
