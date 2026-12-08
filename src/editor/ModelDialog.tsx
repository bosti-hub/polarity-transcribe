// Coding with a language model of the researcher's choice, without the app connecting to it:
// step 1 makes a package (instructions and the pseudonymised transcript in numbered fragments,
// whole or in parts) to paste or attach in a chat; step 2 reads the answer back as proposals.
// Pseudonymisation is not optional here: the rules are always applied, and nothing can be copied
// or saved before the researcher confirms the transcript is pseudonymised and checked.

import { Check, ClipboardCopy, FolderDown, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, Callout, cx, Dialog, Field, Segmented } from "@/components/ui";
import { anonymizeText, anonymizeTranscript, findDetails } from "@/lib/anonymize";
import { coderOf } from "@/lib/agreement";
import {
  buildFragments,
  buildPrompt,
  fragmentLabel,
  KEEP_ROUNDS,
  normalizeName,
  partText,
  pasteText,
  readAnswer,
  roundFor,
  splitParts,
  type ReadAnswer,
} from "@/lib/coding";
import { useT } from "@/lib/i18n";
import { copyText } from "@/lib/clipboard";
import { FirstTime } from "@/components/FirstTime";
import { HelpLink } from "@/help/HelpLink";
import { api, errorMessage } from "@/lib/api";
import { participantCodes } from "@/lib/interviews";
import { pickFolder } from "@/lib/platform";
import { useApp } from "@/lib/store";
import { formatClock } from "@/lib/transcript";
import type { AnonymizeRule, Code, Coding, Language, Project, Proposal, Round, Study, Transcript } from "@/lib/types";

type Step = "package" | "answer";

/** Interviews longer than this go in parts by default. */
const PARTS_FROM_MINUTES = 20;
const PART_MINUTES = 15;

/** Speaker names that mean the interviewer: their words are context, not coded. */
function looksLikeInterviewer(name: string, study: Study | undefined, project: Project): boolean {
  const n = normalizeName(name);
  if (!n) return false;
  const known = [study?.interviewerLabel, study?.interviewer, project.interviewer].filter((x): x is string => !!x?.trim()).map(normalizeName);
  return known.includes(n) || /^(interviewer|interviewster|interviewee?r|onderzoeker|researcher|moderator|gespreksleider)\b/.test(n);
}

export function ModelDialog({
  open,
  onOpenChange,
  lang,
  codes,
  getTranscript,
  rules,
  keep,
  glossary,
  study,
  project,
  rounds,
  codings,
  proposals,
  onRounds,
  onProposals,
  onCoder,
  onCheck,
  onHelp,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Language of the instructions (the interface language). */
  lang: Language;
  codes: Code[];
  getTranscript: () => Transcript;
  /** All pseudonymisation rules of the interview and its study. */
  rules: AnonymizeRule[];
  keep: string[];
  glossary: string[];
  study: Study | undefined;
  project: Project;
  rounds: Round[];
  codings: Coding[];
  proposals: Proposal[];
  onRounds: (rounds: Round[]) => void;
  onProposals: (proposals: Proposal[]) => void;
  /** The answer as the codings of a second coder (the language model), to compare with. */
  onCoder: (codings: Coding[]) => void;
  /** Close and open the pseudonymisation check. */
  onCheck: () => void;
  onHelp?: (topic: string) => void;
}) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [step, setStep] = useState<Step>("package");

  // What the package holds is fixed when the dialog opens.
  const snapshot = useMemo(() => {
    if (!open) return null;
    const real = getTranscript();
    const anon = anonymizeTranscript(real, rules).transcript;
    return {
      realSpeakers: real.speakers,
      anon,
      fragments: buildFragments(anon),
      details: findDetails(real, { glossary, rules, keep }).length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const contextKey = `pt.coding.context:${study?.id ?? project.id}`;
  const [context, setContext] = useState("");
  const [speakers, setSpeakers] = useState<string[]>([]);
  const [inParts, setInParts] = useState(true);
  const [how, setHow] = useState<"paste" | "attach">("paste");
  const [confirmed, setConfirmed] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  // Read the answer as proposals to decide on, or as a second coder to compare with (only inside a study with a codebook).
  const canSecondCoder = !!study && codes.length > 0;
  const [as, setAs] = useState<"proposals" | "coder">("proposals");
  const effectiveAs = canSecondCoder ? as : "proposals";
  const modelName = t("studyCoding.modelName");
  const meName = useApp((s) => s.settings.coderName) || t("coding.me");

  useEffect(() => {
    if (!open || !snapshot) return;
    setConfirmed(false);
    setCopied(null);
    setContext(localStorage.getItem(contextKey) ?? "");
    const all = snapshot.anon.speakers.filter((s) => snapshot.anon.paragraphs.some((p) => p.speaker === s.id));
    // Check interviewer identity against both the original and pseudonymised names so a pseudonymised
    // interviewer ("Floris" -> "[I]") is still recognised as interviewer and excluded from coding.
    const realName = (id: string) => snapshot.realSpeakers.find((x) => x.id === id)?.name ?? "";
    const coded = all.filter((s) => !looksLikeInterviewer(realName(s.id), study, project) && !looksLikeInterviewer(s.name, study, project));
    setSpeakers((coded.length ? coded : all).map((s) => s.id));
    setInParts(snapshot.anon.duration > PARTS_FROM_MINUTES * 60);
    if (rounds.length > 0 && proposals.length === 0 && codings.length === 0) setStep("answer");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, snapshot]);

  // Clear "Copied" badge when package contents change so the researcher knows to copy again.
  useEffect(() => {
    setCopied(null);
  }, [speakers, context, inParts, how]);

  const anon = snapshot?.anon;
  const fragments = useMemo(() => snapshot?.fragments ?? [], [snapshot]);
  const parts = useMemo(() => splitParts(fragments, inParts ? PART_MINUTES : null), [fragments, inParts]);
  const names = (id: string) => anon?.speakers.find((s) => s.id === id)?.name || id;
  const present = anon ? anon.speakers.filter((s) => anon.paragraphs.some((p) => p.speaker === s.id)) : [];
  const safeCodes = useMemo(
    () => (rules.length ? codes.map((c) => ({ ...c, name: anonymizeText(c.name, rules), description: anonymizeText(c.description, rules) })) : codes),
    [codes, rules],
  );

  const prompt = useMemo(
    () =>
      buildPrompt({
        lang,
        codes: safeCodes,
        coded: present.filter((s) => speakers.includes(s.id)).map((s) => s.name),
        others: present.filter((s) => !speakers.includes(s.id)).map((s) => s.name),
        context: anonymizeText(context, rules),
        parts: parts.length,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, safeCodes, speakers, context, rules, parts.length, anon],
  );
  const texts = useMemo(() => parts.map((p, i) => partText(fragments, p, i, parts.length, names, lang)), [parts, fragments, lang, anon]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = confirmed && speakers.length > 0 && fragments.length > 0;

  /** Remember which fragment is which passage, so the answer can be read back. */
  const remember = () => {
    const { round, isNew } = roundFor(fragments, parts, speakers, rounds);
    if (isNew) onRounds([...rounds, round].slice(-KEEP_ROUNDS));
    localStorage.setItem(contextKey, context);
  };

  const copy = async (key: string, text: string) => {
    if (!ready) return;
    remember();
    try {
      await copyText(text);
      setCopied(key);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const save = async () => {
    if (!ready) return;
    const folder = await pickFolder();
    if (!folder) return;
    remember();
    const sep = folder.includes("\\") ? "\\" : "/";
    const who = participantCodes(project, study).replace(/[^\p{L}\p{N}, -]/gu, "");
    const base = `${t("model.fileName")}${who ? ` ${who}` : ""}`;
    try {
      for (let i = 0; i < texts.length; i++) {
        const name = texts.length > 1 ? `${base} - ${t("model.filePart", { i: i + 1, n: texts.length })}.txt` : `${base}.txt`;
        await api.writeFile(`${folder}${sep}${name}`, new TextEncoder().encode(texts[i]));
      }
      toast(t("model.saved", { folder }), "ok");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  // ---- step 2: the answer, read against the package it fits best (the newest on a tie)
  const read = useMemo((): { result: ReadAnswer; round: Round } | null => {
    if (!answer.trim() || rounds.length === 0) return null;
    const myCodings = codings.filter((c) => coderOf(c, meName) === meName);
    let best: { result: ReadAnswer; round: Round } | null = null;
    for (const round of [...rounds].reverse()) {
      const result = readAnswer(
        answer,
        round,
        safeCodes,
        effectiveAs === "coder" ? { codings: codings.filter((c) => c.coder === modelName), proposals: [] } : { codings: myCodings, proposals },
      );
      const score = result.proposals.length + result.known;
      if (!best || score > best.result.proposals.length + best.result.known) best = { result, round };
    }
    return best;
  }, [answer, rounds, safeCodes, codings, proposals, effectiveAs, modelName, meName]);

  const addableCount = read ? (effectiveAs === "coder" ? read.result.proposals.filter((p) => p.code).length : read.result.proposals.length) : 0;

  const add = () => {
    if (!read || addableCount === 0) return;
    if (effectiveAs === "coder") {
      // Only codes of the codebook: a model's new code names are not added to it this way.
      const made: Coding[] = read.result.proposals
        .filter((p) => p.code)
        .map((p) => ({ id: crypto.randomUUID(), code: p.code, s: p.s, e: p.e, speaker: p.speaker, memo: p.reason, createdAt: Date.now(), origin: "model", coder: modelName }));
      onCoder(made);
      toast(t("model.addedCoder", { n: made.length, name: modelName }), "ok");
      setAnswer("");
      onOpenChange(false);
      return;
    }
    onProposals(read.result.proposals);
    toast(t("model.added", { n: read.result.proposals.length }), "ok");
    setAnswer("");
    onOpenChange(false);
  };

  const partLabel = (i: number) => {
    const [a, b] = parts[i];
    const total = fragments.length ? fragments[fragments.length - 1].n : 0;
    const from = fragments.find((f) => f.n === a);
    const to = fragments.find((f) => f.n === b);
    return `${from ? formatClock(from.s) : ""}–${to ? formatClock(to.e) : ""} · ${fragmentLabel(a, total)}–${fragmentLabel(b, total)}`;
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("model.title")}
      description={t("model.description")}
      width={620}
      footer={
        step === "answer" ? (
          <>
            <HelpLink
              topic="coding-llm"
              className="mr-auto"
              onOpen={(topic) => {
                onOpenChange(false);
                if (onHelp) onHelp(topic);
                else useApp.getState().go({ name: "help", topic });
              }}
            />
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common.close")}
            </Button>
            <Button onClick={add} disabled={addableCount === 0}>
              {t(effectiveAs === "coder" ? "model.addCodings" : "model.addProposals", { n: addableCount })}
            </Button>
          </>
        ) : (
          <>
            <HelpLink
              topic="coding-llm"
              className="mr-auto"
              onOpen={(topic) => {
                onOpenChange(false);
                if (onHelp) onHelp(topic);
                else useApp.getState().go({ name: "help", topic });
              }}
            />
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common.close")}
            </Button>
            <Button variant="secondary" onClick={() => setStep("answer")} disabled={rounds.length === 0}>
              {t("model.stepAnswer")}
            </Button>
          </>
        )
      }
    >
      <div className="mb-4">
        <Segmented
          value={step}
          onChange={setStep}
          options={[
            { value: "package", label: t("model.stepPackage") },
            { value: "answer", label: t("model.stepAnswer") },
          ]}
        />
      </div>

      {step === "package" && anon && (
        <div className="flex flex-col gap-4">
          <FirstTime
            id="model"
            text={t("tips.model")}
            topic="coding-llm"
            onHelp={(topic) => {
              onOpenChange(false);
              if (onHelp) onHelp(topic);
              else useApp.getState().go({ name: "help", topic });
            }}
          />
          <Callout>{t("model.which")}</Callout>
          {codes.length === 0 && <Callout tone="warn">{t("model.openCoding")}</Callout>}

          <Field label={t("model.speakers")}>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {present.map((s) => (
                <label key={s.id} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={speakers.includes(s.id)}
                    onChange={(e) => setSpeakers(e.target.checked ? [...speakers, s.id] : speakers.filter((x) => x !== s.id))}
                    className="size-4 accent-[var(--accent)]"
                  />
                  {s.name}
                </label>
              ))}
            </div>
            {speakers.length === 0 && <p className="mt-1 text-xs text-danger">{t("model.noSpeakers")}</p>}
          </Field>

          <Field label={t("model.context")}>
            <textarea
              value={context}
              rows={2}
              spellCheck
              onChange={(e) => setContext(e.target.value)}
              placeholder={t("model.contextPlaceholder")}
              className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </Field>

          <Field label={t("model.split")} hint={t("model.splitHint")}>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                size="sm"
                value={inParts ? "parts" : "whole"}
                onChange={(v) => setInParts(v === "parts")}
                options={[
                  { value: "parts", label: t("model.parts") },
                  { value: "whole", label: t("model.whole") },
                ]}
              />
              <span className="text-xs text-muted">
                {parts.length > 1 ? t("model.summary", { fragments: fragments.length, parts: parts.length }) : t("model.summaryOne", { fragments: fragments.length })}
              </span>
            </div>
          </Field>

          <section className={cx("rounded-xl border p-3", confirmed ? "border-ok/40 bg-ok/5" : "border-line bg-surface-2")}>
            <h4 className="flex items-center gap-1.5 text-[13px] font-semibold">
              <ShieldCheck className="size-4" />
              {t("model.pseudo")}
            </h4>
            <ul className="mt-1.5 flex flex-col gap-1 text-xs leading-relaxed text-fg-2">
              <li>{rules.length > 0 ? t("model.pseudoRules", { n: rules.length }) : t("model.pseudoNoRules")}</li>
              <li className={cx(snapshot && snapshot.details > 0 && "text-warn")}>
                {snapshot && snapshot.details > 0 ? t("model.pseudoDetails", { n: snapshot.details }) : t("model.pseudoClean")}{" "}
                {snapshot && snapshot.details > 0 && (
                  <button className="font-medium text-accent underline-offset-2 hover:underline" onClick={onCheck}>
                    {t("model.checkNow")}
                  </button>
                )}
              </li>
            </ul>
            <label className="mt-2.5 flex items-start gap-2 text-sm">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
              <span>{t("model.confirm")}</span>
            </label>
          </section>

          <div className={cx("flex flex-col gap-3", !ready && "pointer-events-none opacity-50")} aria-disabled={!ready}>
            <Field label={t("model.how")}>
              <Segmented
                size="sm"
                value={how}
                onChange={setHow}
                options={[
                  { value: "paste", label: t("model.paste") },
                  { value: "attach", label: t("model.attach") },
                ]}
              />
            </Field>
            {how === "paste" ? (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs leading-relaxed text-muted">{texts.length > 1 ? t("model.pasteHint") : t("model.pasteHintOne")}</p>
                {texts.map((text, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5">
                    <span className="text-sm font-medium">{texts.length > 1 ? t("model.part", { i: i + 1 }) : t("model.partOne")}</span>
                    <span className="flex-1 truncate text-xs text-muted tabular-nums">{partLabel(i)}</span>
                    <Button
                      size="sm"
                      disabled={!ready}
                      variant={copied === `part${i}` ? "soft" : "secondary"}
                      icon={copied === `part${i}` ? <Check className="size-3.5" /> : <ClipboardCopy className="size-3.5" />}
                      onClick={() => void copy(`part${i}`, pasteText(prompt, text, i, texts.length, lang))}
                    >
                      {copied === `part${i}` ? t("model.copied") : t("model.copy")}
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="text-xs leading-relaxed text-muted">{t("model.attachHint")}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={!ready}
                    variant={copied === "prompt" ? "soft" : "secondary"}
                    icon={copied === "prompt" ? <Check className="size-3.5" /> : <ClipboardCopy className="size-3.5" />}
                    onClick={() => void copy("prompt", prompt)}
                  >
                    {copied === "prompt" ? t("model.copied") : t("model.copyPrompt")}
                  </Button>
                  <Button size="sm" disabled={!ready} variant="secondary" icon={<FolderDown className="size-3.5" />} onClick={() => void save()}>
                    {texts.length > 1 ? t("model.saveFiles") : t("model.saveFile")}
                  </Button>
                </div>
              </div>
            )}
          </div>
          {!confirmed && <p className="-mt-1 text-xs text-muted">{t("model.confirmFirst")}</p>}

          {confirmed && (
            <details className="rounded-lg border border-line">
              <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-fg-2">{t("model.preview")}</summary>
              <textarea
                readOnly
                rows={12}
                value={how === "paste" ? pasteText(prompt, texts[0] ?? "", 0, texts.length, lang) : `${prompt}\n\n${texts[0] ?? ""}`}
                className="block w-full resize-y border-t border-line bg-surface-2 px-3 py-2 font-mono text-[11px] leading-relaxed text-fg-2 outline-none"
              />
            </details>
          )}
        </div>
      )}

      {step === "answer" && (
        <div className="flex flex-col gap-3">
          {rounds.length === 0 ? (
            <Callout tone="warn">{t("model.noRound")}</Callout>
          ) : (
            <>
              <p className="text-sm text-fg-2">{t("model.answerHint")}</p>
              {canSecondCoder && (
                <Field label={t("model.readAs")} hint={effectiveAs === "coder" ? t("model.readAsCoderHint") : t("model.readAsProposalsHint")}>
                  <Segmented
                    size="sm"
                    value={effectiveAs}
                    onChange={setAs}
                    options={[
                      { value: "proposals", label: t("model.readAsProposals") },
                      { value: "coder", label: t("model.readAsCoder", { name: modelName }) },
                    ]}
                  />
                </Field>
              )}
              <textarea
                value={answer}
                rows={10}
                spellCheck={false}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="F012 | … | …"
                className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-xs leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
              {read && <AnswerSummary read={read} latest={rounds[rounds.length - 1]} asCoder={effectiveAs === "coder"} />}
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}

function AnswerSummary({ read, latest, asCoder }: { read: { result: ReadAnswer; round: Round }; latest: Round; asCoder: boolean }) {
  const t = useT();
  const { result, round } = read;
  const shownCount = asCoder ? result.proposals.filter((p) => p.code).length : result.proposals.length;
  const count = (kind: string) => result.problems.filter((p) => p.kind === kind);
  const done = round.parts.map((_, i) => i).filter((i) => result.covered[i]);
  const missing = round.parts.map((_, i) => i).filter((i) => !result.covered[i]);
  const list = (ix: number[]) => ix.map((i) => i + 1).join(", ");
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p>
        <strong>{shownCount > 0 ? t("model.found", { n: shownCount }) : t("model.nothing")}</strong>
        {result.known > 0 && <span className="text-muted"> · {t("model.known", { n: result.known })}</span>}
      </p>
      {round.id !== latest.id && <Callout tone="warn">{t("model.olderRound", { date: new Date(round.createdAt).toLocaleString() })}</Callout>}
      {result.newCodes.length > 0 && (
        <p className="text-xs text-fg-2">
          {t(asCoder ? "model.newCodesSkipped" : "model.newCodes", { list: result.newCodes.map((c) => `${c.name} (${c.count})`).join(", ") })}
        </p>
      )}
      {round.parts.length > 1 && (
        <p className="text-xs text-fg-2">
          {done.length > 0 && t("model.partsDone", { list: list(done) })} {missing.length > 0 && <span className="text-warn">{t("model.partsMissing", { list: list(missing) })}</span>}
        </p>
      )}
      {!result.ended && result.proposals.length > 0 && <Callout tone="warn">{t("model.notEnded")}</Callout>}
      {result.problems.length > 0 && (
        <details className="rounded-lg border border-line text-xs">
          <summary className="cursor-pointer px-3 py-1.5 text-fg-2">
            {[
              count("unread").length && t("model.unread", { n: count("unread").length }),
              count("unknownFragment").length && t("model.unknownFragment", { n: count("unknownFragment").length }),
              count("notCoded").length && t("model.notCoded", { n: count("notCoded").length }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </summary>
          <ul className="max-h-40 overflow-y-auto border-t border-line px-3 py-1.5 font-mono text-[11px] text-muted">
            {result.problems.map((p, i) => (
              <li key={i} className="truncate">
                {p.line}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
