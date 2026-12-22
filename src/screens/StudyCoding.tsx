// The study's Codes tab: every coded passage per code, a code × interview (or × attribute)
// matrix, codes that occur together, queries, an overview of how often and how widely each code
// is used, and comparing and merging the work of two coders (one of them may be a language
// model, which can also be asked for a third opinion on the differences).

import { changeCoding } from "@/lib/codingEdit";
import { BookOpen, Check, ClipboardCopy, Download, FileInput, FileOutput, History, ListChecks, Merge, MoreHorizontal, Sparkles, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, Callout, cx, Dialog, Field, Menu, MenuItem, MenuSeparator, Segmented, Select, Switch, TextInput } from "@/components/ui";
import { anonymizeCodes, anonymizeText, mergeRules } from "@/lib/anonymize";
import { coderOf, codersIn, compare, cooccurrence, mergeCoders, parseOpinions, settle, together, type Comparison, type Difference, type Opinion } from "@/lib/agreement";
import { api, errorMessage } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { codeColor, codedRowsCsv, codeLabel, codeMatrix, codeTree, fragmentLabel, matrixCsv, metaLine, normalizeName, passageText, type CodedRow } from "@/lib/coding";
import { bindAnswer, packageRef, rememberedPackages, rememberPackage } from "@/lib/packageRef";
import { prepare } from "@/export/index";
import { buildQdc, buildQdpx } from "@/export/qdpx";
import { codebookDocx, codebookMarkdown } from "@/export/codebook";
import { matrixDocx, matrixMarkdown, matrixShare, matrixXlsx, type MatrixTable } from "@/export/matrix";
import { CodebookExportDialog, type CodebookFormat } from "./StudyCodebookExport";
import type { CodebookPassages } from "@/export/codebook";
import { useT } from "@/lib/i18n";
import { interviewDate, isoDay, participantCodes, recordingOffset } from "@/lib/interviews";
import { pickSavePath } from "@/lib/platform";
import { useApp } from "@/lib/store";
import { formatClock, speakerName } from "@/lib/transcript";
import type { AnonymizeRule, Code, Coding, Language, Project, ProjectExtras, Study, Transcript } from "@/lib/types";
import { Loading, openAt, Unreadable, useStudyData, type StudyDatum } from "./StudyTools";
import { StudyCodebook, type CodebookFilter } from "./StudyCodebook";
import { StudyCodebookBuild } from "./StudyCodebookBuild";
import { CodebookGuide, guideKey, readGuide } from "./StudyCodebookGuide";
import { CodebookLogDialog } from "./StudyCodebookLog";
import { ClearCodesDialog } from "./StudyClearCodes";
import { FirstTime } from "@/components/FirstTime";
import { AllowModelDialog, setStudyModel } from "@/components/ModelChoice";
import { HelpLink } from "@/help/HelpLink";

type View = "passages" | "matrix" | "together" | "query" | "overview";
const ALL = "";

interface Item {
  project: Project;
  transcript: Transcript;
  extras: ProjectExtras;
}

const fail = (e: unknown) => useApp.getState().toast(errorMessage(e), "error");

/** The study's pseudonymisation rules for one interview. */
const rulesOf = (study: Study, extras: ProjectExtras) => mergeRules(extras.anonymize ?? [], study.pseudonyms);

/** The codes as an export of the whole study shows them: pseudonymised with every interview's rules and the study's. */
const codesForExport = (codes: Code[], study: Study, items: Item[], pseudo: boolean) =>
  pseudo ? anonymizeCodes(codes, mergeRules(items.flatMap((i) => i.extras.anonymize ?? []), study.pseudonyms)) : codes;

/** All distinct values of a participant attribute across the interview's participants (focus-group aware). */
function attributesOf(study: Study, project: Project, attribute: string, pseudo: boolean, merged?: Study["pseudonyms"]): string[] {
  const rules = pseudo ? (merged ?? study.pseudonyms) : [];
  const out: string[] = [];
  for (const id of project.participantIds) {
    const raw = study.participants.find((p) => p.id === id)?.attributes[attribute]?.trim();
    if (!raw) continue;
    const val = rules.length ? anonymizeText(raw, rules) : raw;
    if (val && !out.includes(val)) out.push(val);
  }
  return out;
}

/** The code ids matching `codeId`, plus any descendant subcodes when `withSubcodes` is enabled. */
function matchingCodeIds(codeId: string, codes: Code[], withSubcodes: boolean): Set<string> {
  const set = new Set<string>([codeId]);
  if (withSubcodes) {
    let added = true;
    while (added) {
      added = false;
      for (const c of codes) {
        if (c.parent && set.has(c.parent) && !set.has(c.id)) {
          set.add(c.id);
          added = true;
        }
      }
    }
  }
  return set;
}

/** The coded passages as rows, in codebook order, then participant, date and time. */
function rowsOf(items: { item: Item; codings: Coding[] }[], study: Study, codes: Code[], pseudo: boolean): CodedRow[] {
  const order = new Map(codeTree(codes).map(({ code }, i) => [code.id, i]));
  const out: (CodedRow & { order: number; when: number })[] = [];
  for (const { item, codings } of items) {
    if (codings.length === 0) continue;
    const rules = pseudo ? rulesOf(study, item.extras) : [];
    const offset = recordingOffset(item.project);
    const participant = participantCodes(item.project, study);
    const interview = rules.length ? anonymizeText(item.project.name, rules) : item.project.name;
    const dateObj = interviewDate(item.project);
    const date = isoDay(dateObj);
    const when = dateObj.getTime();
    const speakerCache = new Map<string, string>();
    const speakerOf = (id: string) => {
      let cached = speakerCache.get(id);
      if (cached === undefined) {
        const raw = speakerName(item.transcript, id);
        cached = rules.length ? anonymizeText(raw, rules) : raw;
        speakerCache.set(id, cached);
      }
      return cached;
    };
    for (const c of codings) {
      const o = order.get(c.code);
      if (o === undefined) continue;
      const rawText = passageText(item.transcript, c.s, c.e);
      out.push({
        projectId: item.project.id,
        code: c.code,
        participant,
        interview,
        date,
        s: c.s,
        time: formatClock(c.s + offset),
        speaker: speakerOf(c.speaker),
        text: rules.length ? anonymizeText(rawText, rules) : rawText,
        memo: rules.length && c.memo ? anonymizeText(c.memo, rules) : c.memo,
        order: o,
        when,
      });
    }
  }
  out.sort((a, b) => a.order - b.order || a.participant.localeCompare(b.participant) || a.when - b.when || a.s - b.s);
  return out.map(({ order: _o, when: _w, ...row }) => row);
}

/** Which part of the study's coding: the codebook, the analysis views, or the coders. */
export type CodingSection = "codebook" | "analysis" | "coders";

export function StudyCodes({ study, projects, onImport, section }: { study: Study; projects: Project[]; onImport: () => void; section: CodingSection }) {
  const t = useT();
  const lang = useApp((s) => s.settings.uiLanguage);
  const me = useApp((s) => s.settings.coderName) || t("coding.me");
  const data = useStudyData(projects, { transcripts: true, extras: true });
  const [view, setView] = useState<View>("passages");
  const [pseudo, setPseudo] = useState(true);
  const [coder, setCoder] = useState(ALL);
  const [only, setOnly] = useState("");
  const [includeSubcodes, setIncludeSubcodes] = useState(false);
  const [scope, setScope] = useState<{ ids: string[]; label: string } | null>(null);
  const [query, setQuery] = useState<Query>({ a: "", relation: "with", b: "", attribute: "", value: "", text: "", includeSubcodes: false });
  const codes = useMemo(() => codeTree(study.codes ?? []).map((x) => x.code), [study.codes]);
  const ids = useMemo(() => new Set(codes.map((c) => c.id)), [codes]);
  const [clearing, setClearing] = useState(false);
  const [building, setBuilding] = useState(false);
  const [exportingBook, setExportingBook] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [bookFilter, setBookFilter] = useState<CodebookFilter>("all");
  // Coding by hand is the default; a language model is on offer once it is switched on.
  const modelOn = study.languageModel === true;
  const [allowing, setAllowing] = useState(false);
  const [guideHidden, setGuideHidden] = useState(() => readGuide(study.id) === "hidden");
  useEffect(() => setGuideHidden(readGuide(study.id) === "hidden"), [study.id]);

  const items = useMemo(
    () => ((data ?? []) as StudyDatum[]).filter((d): d is Item => !!d.transcript && !!d.extras),
    [data],
  );
  const hasPseudonyms = useMemo(
    () => study.pseudonyms.length > 0 || items.some((i) => (i.extras.anonymize?.length ?? 0) > 0),
    [study.pseudonyms, items],
  );
  const coders = useMemo(() => codersIn(items.flatMap((i) => (i.extras.codings ?? []).filter((c) => ids.has(c.code))), me), [items, ids, me]);
  useEffect(() => {
    if (coder && !coders.includes(coder)) setCoder(ALL);
  }, [coder, coders]);
  useEffect(() => {
    if (only && !ids.has(only)) {
      setOnly("");
      setIncludeSubcodes(false);
    }
  }, [only, ids]);
  const coded = useMemo(
    () =>
      items.map((item) => {
        const all = (item.extras.codings ?? []).filter((c) => ids.has(c.code));
        return { item, codings: coder === ALL ? together(all) : all.filter((c) => coderOf(c, me) === coder) };
      }),
    [items, ids, coder, me],
  );
  const rows = useMemo(() => rowsOf(coded, study, codes, pseudo), [coded, study, codes, pseudo]);
  // How often each code is used, all coders together (for the codebook).
  const usage = useMemo(() => {
    const m = new Map<string, { passages: number; interviews: number }>();
    for (const i of items) {
      const here = new Set<string>();
      for (const c of together((i.extras.codings ?? []).filter((x) => ids.has(x.code)))) {
        const u = m.get(c.code) ?? { passages: 0, interviews: 0 };
        u.passages++;
        if (!here.has(c.code)) {
          u.interviews++;
          here.add(c.code);
        }
        m.set(c.code, u);
      }
    }
    return m;
  }, [items, ids]);
  const onlyHasSubcodes = useMemo(() => Boolean(only && codes.some((c) => c.parent === only)), [only, codes]);
  const visibleRows = useMemo(() => {
    const allowedCodes = only ? matchingCodeIds(only, codes, includeSubcodes && onlyHasSubcodes) : null;
    const allowedProjects = scope ? new Set(scope.ids) : null;
    if (!allowedCodes && !allowedProjects) return rows;
    return rows.filter((r) => (!allowedCodes || allowedCodes.has(r.code)) && (!allowedProjects || allowedProjects.has(r.projectId)));
  }, [rows, only, codes, includeSubcodes, onlyHasSubcodes, scope]);

  const saveCsv = async (text: string, file: string) => {
    const baseName = pseudo ? anonymizeText(study.name, study.pseudonyms) : study.name;
    const path = await pickSavePath(`${baseName} - ${file}.csv`, "csv");
    if (!path) return;
    try {
      await api.writeFile(path, new TextEncoder().encode(text));
      useApp.getState().toast(t("coding.exported", { path }), "ok", { label: t("export.show"), run: () => void api.revealInFolder(path) });
    } catch (e) {
      fail(e);
    }
  };

  /** A file made from the analysis (the matrix as Excel, Word or Markdown), saved where the researcher picks. */
  const saveFile = async (bytes: Uint8Array, file: string, extension: string) => {
    const baseName = pseudo ? anonymizeText(study.name, study.pseudonyms) : study.name;
    const path = await pickSavePath(`${baseName} - ${file}.${extension}`, extension);
    if (!path) return;
    try {
      await api.writeFile(path, bytes);
      useApp.getState().toast(t("coding.exported", { path }), "ok", { label: t("export.show"), run: () => void api.revealInFolder(path) });
    } catch (e) {
      fail(e);
    }
  };

  // Everyone's codings, with who coded them, as a REFI-QDA file for a fellow coder or a QDA program.
  const exportWork = async () => {
    const { settings, info } = useApp.getState();
    const allRules = pseudo ? mergeRules(items.flatMap((i) => i.extras.anonymize ?? []), study.pseudonyms) : [];
    const safeStudyName = pseudo ? anonymizeText(study.name, allRules) : study.name;
    const path = await pickSavePath(`${safeStudyName} - ${t("studyCoding.workFile")}.qdpx`, "qdpx");
    if (!path) return;
    try {
      const list = items.map((item) => {
        const rules = pseudo ? rulesOf(study, item.extras) : [];
        return {
          project: {
            ...item.project,
            name: anonymizeText(item.project.name, rules),
            notes: anonymizeText(item.project.notes, rules),
            interviewer: anonymizeText(item.project.interviewer, rules),
            // Tags are shared by the study's interviews: every interview's rules, as for the codes.
            tags: item.project.tags.map((tag) => anonymizeText(tag, allRules)),
          },
          transcript: prepare(item.transcript, { anonymize: rules }),
          date: isoDay(interviewDate(item.project)),
          codings: (item.extras.codings ?? []).filter((c) => ids.has(c.code)).map((c) => ({ code: c.code, s: c.s, e: c.e, memo: anonymizeText(c.memo, rules), coder: c.coder })),
        };
      });
      const safeStudy: Study = pseudo
        ? {
            ...study,
            name: safeStudyName,
            notes: anonymizeText(study.notes, allRules),
            interviewer: anonymizeText(study.interviewer, allRules),
            participants: study.participants.map((p) => ({
              ...p,
              notes: anonymizeText(p.notes, allRules),
              attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, v]) => [k, anonymizeText(v, allRules)])),
            })),
            codes: (study.codes ?? []).map((c) => ({
              ...c,
              name: anonymizeText(c.name, allRules),
              description: anonymizeText(c.description, allRules),
              memo: anonymizeText(c.memo, allRules),
            })),
          }
        : study;
      const bytes = buildQdpx(safeStudy, list, { uiLanguage: lang, projectName: safeStudy.name, version: info?.version ?? "", coderName: settings.coderName });
      await api.writeFile(path, bytes);
      useApp.getState().toast(t("coding.exported", { path }), "ok", { label: t("export.show"), run: () => void api.revealInFolder(path) });
    } catch (e) {
      fail(e);
    }
  };

  // The codebook as a Word or Markdown document, all coders together, to write the results with.
  const exportCodebook = async ({ format, passages, pseudo: anon }: { format: CodebookFormat; passages: CodebookPassages; pseudo: boolean }): Promise<boolean> => {
    const allRules = anon ? mergeRules(items.flatMap((i) => i.extras.anonymize ?? []), study.pseudonyms) : [];
    const name = anon ? anonymizeText(study.name, allRules) : study.name;
    const path = await pickSavePath(`${name} - ${t("codebookExport.file")}.${format}`, format);
    if (!path) return false;
    try {
      const all = items.map((item) => ({ item, codings: together((item.extras.codings ?? []).filter((c) => ids.has(c.code))) }));
      const safeCodes = codesForExport(codes, study, items, anon);
      if (format === "qdc") {
        await api.writeFile(path, buildQdc(safeCodes, useApp.getState().info?.version ?? ""));
        useApp.getState().toast(t("coding.exported", { path }), "ok", { label: t("export.show"), run: () => void api.revealInFolder(path) });
        return true;
      }
      const coded = all.filter((x) => x.codings.length > 0).length;
      const date = new Date().toLocaleDateString(lang === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
      const options = {
        title: `${t("codebookExport.file")}: ${name}`,
        subtitle: [t("codebookExport.interviews", { n: coded, total: items.length }), date, anon && allRules.length ? t("codebookExport.pseudonymised") : ""].filter(Boolean).join(" · "),
        lang,
        codes: safeCodes,
        rows: rowsOf(all, study, codes, anon),
        passages,
      };
      const bytes = format === "docx" ? await codebookDocx(options) : new TextEncoder().encode(codebookMarkdown(options));
      await api.writeFile(path, bytes);
      useApp.getState().toast(t("coding.exported", { path }), "ok", { label: t("export.show"), run: () => void api.revealInFolder(path) });
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  };

  if (!data) return <Loading />;
  const views: { value: View; label: string }[] = [
    { value: "passages", label: t("coding.viewPassages") },
    { value: "matrix", label: t("coding.viewMatrix") },
    { value: "together", label: t("studyCoding.together") },
    { value: "query", label: t("studyCoding.query") },
    { value: "overview", label: t("studyCoding.overview") },
  ];
  const exchange = (
    <>
      <Button size="sm" variant="ghost" icon={<FileInput className="size-3.5" />} onClick={onImport}>
        {t("qdpxImport.button")}
      </Button>
      <Button size="sm" variant="ghost" icon={<FileOutput className="size-3.5" />} disabled={!study.codes?.length && !items.some((i) => i.extras.codings?.length)} onClick={() => void exportWork()}>
        {t("studyCoding.exportWork")}
      </Button>
    </>
  );
  if (section === "codebook") {
    const withCodings = items.filter((i) => (i.extras.codings?.length ?? 0) > 0);
    const clearCounts = { codes: study.codes?.length ?? 0, codings: withCodings.reduce((n, i) => n + (i.extras.codings?.length ?? 0), 0), interviews: withCodings.length };
    const all = study.codes ?? [];
    const themes = all.filter((c) => !c.parent).length;
    const canClear = clearCounts.codes > 0 || clearCounts.codings > 0 || items.some((i) => i.extras.proposals?.length);
    return (
      <div className="flex flex-col gap-3">
        <Unreadable projects={data.unreadable} />
        <FirstTime id="codebook" text={t("tips.codebook")} topic="coding-codebook" />
        {items.length >= 2 && !guideHidden && (
          <CodebookGuide key={String(modelOn)} model={modelOn} total={projects.length} study={study} items={items} onBuild={() => setBuilding(true)} onShowUndescribed={() => setBookFilter("undescribed")} onHide={() => setGuideHidden(true)} />
        )}
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-fg-2">
            {all.length > 0 && <span>{t("codebook.summary", { n: all.length, k: themes })}</span>}
            <HelpLink topic="coding-codebook" />
          </p>
          {modelOn && (
            <Button size="sm" variant="secondary" icon={<Sparkles className="size-3.5" />} disabled={all.length < 2 || withCodings.length === 0} onClick={() => setBuilding(true)}>
              {t("build.button")}
            </Button>
          )}
          <Button size="sm" variant="ghost" icon={<History className="size-3.5" />} onClick={() => setLogOpen(true)}>
            {t("codebookLog.button")}
          </Button>
          <Menu
            trigger={
              <Button size="sm" variant="ghost" icon={<MoreHorizontal className="size-3.5" />}>
                {t("codebook.more")}
              </Button>
            }
          >
            <MenuItem icon={<BookOpen />} disabled={!all.length} onSelect={() => setExportingBook(true)}>
              {t("codebookExport.button")}
            </MenuItem>
            <MenuItem icon={<FileInput />} onSelect={onImport}>
              {t("qdpxImport.button")}
            </MenuItem>
            <MenuItem icon={<FileOutput />} disabled={!all.length && !items.some((i) => i.extras.codings?.length)} onSelect={() => void exportWork()}>
              {t("studyCoding.exportWork")}
            </MenuItem>
            {guideHidden && items.length >= 2 && (
              <>
                <MenuSeparator />
                <MenuItem
                  icon={<ListChecks />}
                  onSelect={() => {
                    localStorage.setItem(guideKey(study.id), "open");
                    setGuideHidden(false);
                  }}
                >
                  {t("guide.show")}
                </MenuItem>
              </>
            )}
            <MenuSeparator />
            <MenuItem icon={<Sparkles />} onSelect={() => (modelOn ? void setStudyModel(study, false) : setAllowing(true))}>
              {t(modelOn ? "modelUse.turnOff" : "modelUse.link")}
            </MenuItem>
            <MenuItem icon={<Trash2 />} danger disabled={!canClear} onSelect={() => setClearing(true)}>
              {t("studyCoding.clear")}
            </MenuItem>
          </Menu>
        </div>
        <StudyCodebook study={study} counts={usage} filter={bookFilter} onFilter={setBookFilter} />
        <AllowModelDialog
          open={allowing}
          inStudy
          onClose={() => setAllowing(false)}
          onAllow={async () => {
            if (await setStudyModel(study, true)) setAllowing(false);
          }}
        />
        <StudyCodebookBuild open={building} onClose={() => setBuilding(false)} study={study} items={items} />
        <CodebookLogDialog
          open={logOpen}
          onClose={() => setLogOpen(false)}
          study={study}
          rules={mergeRules(items.flatMap((i) => i.extras.anonymize ?? []), study.pseudonyms)}
        />
        <ClearCodesDialog study={study} counts={clearCounts} open={clearing} onClose={() => setClearing(false)} onExport={() => void exportWork()} />
        <CodebookExportDialog open={exportingBook} onClose={() => setExportingBook(false)} hasPseudonyms={hasPseudonyms} onExport={exportCodebook} />
      </div>
    );
  }
  if (section === "coders") {
    return (
      <div className="flex flex-col gap-3">
        <Unreadable projects={data.unreadable} />
        <FirstTime id="coders" text={t("tips.coders")} topic="coding-two-coders" />
        <div className="flex flex-wrap items-center gap-2.5">
          <HelpLink topic="coding-two-coders" className="mr-auto" />
          {hasPseudonyms && (
            <label className="flex items-center gap-2 text-[13px]">
              {t("export.anonymize")}
              <Switch checked={pseudo} onChange={setPseudo} label={t("export.anonymize")} />
            </label>
          )}
          {exchange}
        </div>
        {codes.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-10 text-center text-[13px] text-fg-2">{t("coding.studyEmpty")}</p>
        ) : (
          <CompareView items={items} codes={codes} coders={coders} me={me} study={study} pseudo={pseudo} lang={lang} />
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <Unreadable projects={data.unreadable} />
      <div className="flex flex-wrap items-center gap-2.5">
        <Segmented size="sm" value={view} onChange={setView} options={views} />
        <HelpLink topic="coding-analysis" />
        <div className="flex-1" />
        {coders.length > 1 && (
          <Select value={coder} onChange={(e) => setCoder(e.target.value)} className="h-8 w-auto text-xs" aria-label={t("coding.coder")}>
            <option value={ALL}>{t("studyCoding.allCoders")}</option>
            {coders.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        )}
        {hasPseudonyms && (
          <label className="flex items-center gap-2 text-[13px]">
            {t("export.anonymize")}
            <Switch checked={pseudo} onChange={setPseudo} label={t("export.anonymize")} />
          </label>
        )}
        {exchange}
      </div>

      {codes.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-10 text-center text-[13px] text-fg-2">{t("coding.studyEmpty")}</p>
      ) : view === "passages" ? (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              value={only}
              onChange={(e) => {
                setOnly(e.target.value);
                if (!e.target.value) setIncludeSubcodes(false);
              }}
              className="h-8 w-auto text-xs"
              aria-label={t("coding.allCodes")}
            >
              <option value="">{t("coding.allCodes")}</option>
              {codes.map((c) => (
                <option key={c.id} value={c.id}>
                  {codeLabel(c, codes)}
                </option>
              ))}
            </Select>
            {onlyHasSubcodes && (
              <label className="flex items-center gap-1.5 text-xs text-fg-2">
                <input
                  type="checkbox"
                  checked={includeSubcodes}
                  onChange={(e) => setIncludeSubcodes(e.target.checked)}
                  className="size-3.5 accent-[var(--accent)]"
                />
                {t("studyCoding.includeSubcodes")}
              </label>
            )}
            {scope && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent">
                {t("studyCoding.filterScope", { label: scope.label })}
                <button
                  type="button"
                  onClick={() => setScope(null)}
                  aria-label={t("studyCoding.clearScope")}
                  className="rounded-full p-0.5 hover:bg-accent/15"
                >
                  <X className="size-3" />
                </button>
              </span>
            )}
            <p className="flex-1 text-[13px] text-fg-2">{t("coding.studyHint")}</p>
            <Button
              size="sm"
              variant="secondary"
              icon={<Download className="size-3.5" />}
              disabled={!visibleRows.length}
              onClick={() => void saveCsv(codedRowsCsv(visibleRows, codesForExport(codes, study, items, pseudo), lang), t("coding.fileRows"))}
            >
              {t("coding.exportRows")}
            </Button>
          </div>
          <Passages rows={visibleRows} codes={codes} grouped={!only || (includeSubcodes && onlyHasSubcodes)} />
        </>
      ) : view === "matrix" ? (
        <MatrixView
          rows={rows}
          codes={codes}
          items={items}
          study={study}
          pseudo={pseudo}
          lang={lang}
          onSave={saveCsv}
          onSaveFile={saveFile}
          onPick={(codeId, colIds, label) => {
            setOnly(codeId);
            setIncludeSubcodes(false);
            setScope({ ids: colIds, label });
            setView("passages");
          }}
        />
      ) : view === "together" ? (
        <Together
          coded={coded}
          codes={codes}
          onPick={(a, b) => {
            setQuery({ a, relation: "with", b, attribute: "", value: "", text: "", includeSubcodes: false });
            setView("query");
          }}
        />
      ) : view === "query" ? (
        <QueryView query={query} onQuery={setQuery} coded={coded} rows={rows} codes={codes} study={study} pseudo={pseudo} lang={lang} onSave={saveCsv} />
      ) : view === "overview" ? (
        <Overview
          rows={rows}
          codes={codes}
          items={items}
          study={study}
          pseudo={pseudo}
          onPick={(codeId) => {
            setOnly(codeId);
            setScope(null);
            setView("passages");
          }}
        />
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ passages

/** Passages drawn at once: a study with thousands of them froze the window for seconds. */
const PASSAGES = 400;

function Passages({ rows, codes, grouped }: { rows: CodedRow[]; codes: Code[]; grouped: boolean }) {
  const t = useT();
  const [shown, setShown] = useState(PASSAGES);
  const byId = useMemo(() => new Map(codes.map((c) => [c.id, c])), [codes]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.code, (m.get(r.code) ?? 0) + 1);
    return m;
  }, [rows]);
  if (rows.length === 0) return <p className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-10 text-center text-[13px] text-fg-2">{t("studyCoding.noRows")}</p>;
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      {rows.slice(0, shown).map((r, i) => {
        const code = byId.get(r.code);
        const first = i === 0 || rows[i - 1].code !== r.code;
        return (
          <li key={`${r.projectId}-${r.code}-${r.s}-${i}`}>
            {first && grouped && code && (
              <div className={cx("flex items-center gap-2 bg-surface-2 px-4 py-2 text-[13px] font-semibold", code.parent && "pl-8")}>
                <span className="size-2.5 rounded-full" style={{ background: codeColor(code) }} />
                {codeLabel(code, codes)}
                <span className="font-normal text-muted">({counts.get(r.code) ?? 0})</span>
              </div>
            )}
            <button onClick={() => openAt(r.projectId, r.s)} className="w-full border-l-2 px-4 py-3 text-left hover:bg-surface-2" style={{ borderColor: codeColor(code) }}>
              {!grouped && code && <p className="mb-1 text-[11px] font-medium text-fg-2">{codeLabel(code, codes)}</p>}
              <p className="text-[13px] leading-relaxed">{r.text}</p>
              <p className="mt-1 text-xs text-muted">{metaLine([r.participant, r.interview, r.time, r.speaker])}</p>
              {r.memo && <p className="mt-1 text-xs text-fg-2 italic">{r.memo}</p>}
            </button>
          </li>
        );
      })}
      {rows.length > shown && (
        <li className="px-4 py-2 text-center">
          <Button size="sm" variant="ghost" onClick={() => setShown(shown + PASSAGES)}>
            {t("studyCoding.more", { n: rows.length - shown })}
          </Button>
        </li>
      )}
    </ul>
  );
}

// ------------------------------------------------------------------ matrix

function MatrixView({
  rows,
  codes,
  items,
  study,
  pseudo,
  lang,
  onSave,
  onSaveFile,
  onPick,
}: {
  rows: CodedRow[];
  codes: Code[];
  items: Item[];
  study: Study;
  pseudo: boolean;
  lang: Language;
  onSave: (text: string, file: string) => void;
  onSaveFile: (bytes: Uint8Array, file: string, extension: string) => void;
  onPick: (codeId: string, projectIds: string[], label: string) => void;
}) {
  const t = useT();
  const [by, setBy] = useState("");
  // The study's rules and every interview's together, as in the .qdpx: for the groups and the files.
  const allRules = useMemo(() => (pseudo ? mergeRules(items.flatMap((i) => i.extras.anonymize ?? []), study.pseudonyms) : []), [items, study.pseudonyms, pseudo]);
  const columns = useMemo(() => {
    const usedIds = new Set(rows.map((r) => r.projectId));
    const used = items.filter((i) => usedIds.has(i.project.id));
    if (!by) {
      const baseLabels = used.map((i) => participantCodes(i.project, study) || anonymizeText(i.project.name, pseudo ? rulesOf(study, i.extras) : []));
      const labelCounts = new Map<string, number>();
      for (const l of baseLabels) labelCounts.set(l, (labelCounts.get(l) ?? 0) + 1);
      return used.map((i, idx) => {
        const base = baseLabels[idx];
        const dup = (labelCounts.get(base) ?? 0) > 1;
        const label = dup ? `${base} (${isoDay(interviewDate(i.project))})` : base;
        return { key: i.project.id, label, ids: [i.project.id] };
      });
    }
    const groups = new Map<string, string[]>();
    for (const i of items) {
      const vals = attributesOf(study, i.project, by, pseudo, allRules);
      const list = vals.length > 0 ? vals : [t("studyCoding.unknown")];
      for (const v of list) {
        const arr = groups.get(v) ?? [];
        if (!arr.includes(i.project.id)) arr.push(i.project.id);
        groups.set(v, arr);
      }
    }
    return [...groups].sort((a, b) => a[0].localeCompare(b[0])).map(([label, ids]) => ({ key: `attr:${label}`, label: `${label} (${ids.length})`, ids }));
  }, [items, rows, by, study, pseudo, allRules, t]);
  // An interview in more than one column (a group interview with participants of different values).
  const shared = new Set(columns.flatMap((c) => c.ids)).size < columns.reduce((n, c) => n + c.ids.length, 0);
  const matrix = useMemo(
    () =>
      codeMatrix(
        rows,
        codes,
        columns.map((c) => c.ids),
      ),
    [rows, codes, columns],
  );
  const max = Math.max(1, ...matrix.counts.flat());
  // The codes' names pseudonymised in the files too (as in the codebook export).
  const fileCodes = anonymizeCodes(codes, allRules);
  /** The matrix as shown, for a file. */
  const table = (): MatrixTable => ({
    title: `${t("coding.matrixTitle")}: ${pseudo ? anonymizeText(study.name, allRules) : study.name}`,
    codes: fileCodes,
    labels: columns.map((c) => c.label),
    counts: matrix.counts,
    totals: matrix.totals,
    codeHead: t("coding.matrixCode"),
    totalHead: t("coding.total"),
  });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2.5">
        <p className="flex-1 text-[13px] text-fg-2">{t("coding.matrixHint")}</p>
        {study.attributes.length > 0 && (
          <Select value={by} onChange={(e) => setBy(e.target.value)} className="h-8 w-auto text-xs" aria-label={t("studyCoding.columns")}>
            <option value="">{t("studyCoding.perInterview")}</option>
            {study.attributes.map((a) => (
              <option key={a} value={a}>
                {t("studyCoding.perAttribute", { name: a })}
              </option>
            ))}
          </Select>
        )}
        <Menu
          trigger={
            <Button size="sm" variant="secondary" icon={<Download className="size-3.5" />} disabled={!rows.length}>
              {t("coding.exportMatrix")}
            </Button>
          }
        >
          <MenuItem onSelect={() => onSaveFile(matrixXlsx(table()), t("coding.fileMatrix"), "xlsx")}>{t("coding.matrixXlsx")}</MenuItem>
          <MenuItem onSelect={() => void matrixDocx(table()).then((b) => onSaveFile(b, t("coding.fileMatrix"), "docx"))}>{t("coding.matrixDocx")}</MenuItem>
          <MenuItem onSelect={() => onSaveFile(new TextEncoder().encode(matrixMarkdown(table())), t("coding.fileMatrix"), "md")}>{t("coding.matrixMd")}</MenuItem>
          <MenuItem onSelect={() => onSave(matrixCsv(fileCodes, columns.map((c) => c.label), matrix, t("coding.total"), lang), t("coding.fileMatrix"))}>
            {t("coding.matrixCsv")}
          </MenuItem>
        </Menu>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line bg-surface-2 text-xs text-fg-2">
              <th className="px-3 py-2 text-left font-medium" />
              {columns.map((c) => (
                <th key={c.key} className="px-3 py-2 text-right font-medium whitespace-nowrap">
                  {c.label}
                </th>
              ))}
              <th className="px-3 py-2 text-right font-semibold">{t("coding.total")}</th>
            </tr>
          </thead>
          <tbody>
            {codes.map((code, i) => (
              <tr key={code.id} className="border-b border-line last:border-0">
                <td className={cx("px-3 py-1.5 whitespace-nowrap", code.parent && "pl-7 text-fg-2")}>
                  <span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: codeColor(code) }} />
                  {code.name}
                </td>
                {matrix.counts[i].map((n, k) => (
                  <td key={columns[k].key} className="p-0 text-right tabular-nums">
                    {n > 0 ? (
                      <button
                        type="button"
                        onClick={() => onPick(code.id, columns[k].ids, columns[k].label)}
                        title={t("studyCoding.matrixCell", { code: codeLabel(code, codes), col: columns[k].label, n })}
                        className="h-full w-full px-3 py-1.5 text-right hover:ring-2 hover:ring-accent/40"
                        style={{ background: `color-mix(in srgb, ${codeColor(code)} ${matrixShare(n, max)}%, transparent)` }}
                      >
                        {n}
                      </button>
                    ) : (
                      <span className="block px-3 py-1.5" />
                    )}
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{matrix.totals[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shared && <p className="text-xs text-muted">{t("studyCoding.groupNote")}</p>}
    </div>
  );
}

// ------------------------------------------------------------------ codes that occur together

function Together({ coded, codes, onPick }: { coded: { codings: Coding[] }[]; codes: Code[]; onPick: (a: string, b: string) => void }) {
  const t = useT();
  const m = useMemo(() => cooccurrence(coded, codes), [coded, codes]);
  const max = Math.max(1, ...m.flatMap((row, i) => row.filter((_, j) => j !== i)));
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[13px] text-fg-2">{t("studyCoding.togetherHint")}</p>
      <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
        <table className="border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line bg-surface-2 text-xs text-fg-2">
              <th className="px-3 py-2" />
              {codes.map((c) => (
                <th key={c.id} className="h-28 px-1 align-bottom font-medium">
                  <span className="inline-block max-w-24 origin-bottom-left translate-x-3 -rotate-45 truncate whitespace-nowrap" title={codeLabel(c, codes)}>
                    {c.name}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {codes.map((row, i) => (
              <tr key={row.id} className="border-b border-line last:border-0">
                <td className={cx("px-3 py-1.5 whitespace-nowrap", row.parent && "pl-7 text-fg-2")}>
                  <span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: codeColor(row) }} />
                  {row.name}
                </td>
                {codes.map((col, j) => {
                  const n = m[i][j];
                  if (i === j)
                    return (
                      <td key={col.id} className="bg-surface-2 px-2 py-1.5 text-center text-xs text-muted tabular-nums">
                        {n}
                      </td>
                    );
                  return (
                    <td key={col.id} className="p-0 text-center tabular-nums">
                      {n > 0 ? (
                        <button
                          onClick={() => onPick(row.id, col.id)}
                          title={t("studyCoding.togetherCell", { a: codeLabel(row, codes), b: codeLabel(col, codes), n })}
                          className="h-full w-full px-2 py-1.5 hover:ring-2 hover:ring-accent/40"
                          style={{ background: `color-mix(in srgb, var(--accent) ${Math.round((n / max) * 30) + 6}%, transparent)` }}
                        >
                          {n}
                        </button>
                      ) : (
                        <span className="text-muted/40">·</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ queries

interface Query {
  a: string;
  relation: "with" | "without";
  b: string;
  attribute: string;
  value: string;
  text: string;
  includeSubcodes: boolean;
}

function QueryView({
  query,
  onQuery,
  coded,
  rows,
  codes,
  study,
  pseudo,
  lang,
  onSave,
}: {
  query: Query;
  onQuery: React.Dispatch<React.SetStateAction<Query>>;
  coded: { item: Item; codings: Coding[] }[];
  rows: CodedRow[];
  codes: Code[];
  study: Study;
  pseudo: boolean;
  lang: Language;
  onSave: (text: string, file: string) => void;
}) {
  const t = useT();
  const set = (patch: Partial<Query>) => onQuery((q) => ({ ...q, ...patch }));
  const [textDraft, setTextDraft] = useState(query.text);
  useEffect(() => setTextDraft(query.text), [query.text]);
  useEffect(() => {
    if (textDraft === query.text) return;
    const timer = window.setTimeout(() => onQuery((q) => (q.text === textDraft ? q : { ...q, text: textDraft })), 150);
    return () => window.clearTimeout(timer);
  }, [textDraft, query.text, onQuery]);

  const aHasSubcodes = useMemo(() => Boolean(query.a && codes.some((c) => c.parent === query.a)), [query.a, codes]);
  const values = useMemo(() => {
    if (!query.attribute) return [];
    const rules = pseudo ? study.pseudonyms : [];
    return [
      ...new Set(
        study.participants
          .map((p) => p.attributes[query.attribute]?.trim())
          .filter((v): v is string => !!v)
          .map((v) => (rules.length ? anonymizeText(v, rules) : v)),
      ),
    ].sort();
  }, [study, query.attribute, pseudo]);
  useEffect(() => {
    if (query.value && !values.includes(query.value)) onQuery((q) => ({ ...q, value: "" }));
  }, [query.value, values, onQuery]);
  const results = useMemo(() => {
    if (!query.a) return [];
    const allowedA = matchingCodeIds(query.a, codes, query.includeSubcodes && aHasSubcodes);
    const byProject = new Map(coded.map((c) => [c.item.project.id, c]));
    const needle = query.text.trim().toLowerCase();
    return rows.filter((r) => {
      if (!allowedA.has(r.code)) return false;
      const c = byProject.get(r.projectId);
      if (!c) return false;
      if (query.attribute && query.value && !attributesOf(study, c.item.project, query.attribute, pseudo).includes(query.value)) return false;
      if (needle && !r.text.toLowerCase().includes(needle) && !r.memo.toLowerCase().includes(needle)) return false;
      if (query.b && query.b !== query.a) {
        const own = c.codings.find((x) => x.code === r.code && Math.abs(x.s - r.s) < 0.001);
        const overlap = !!own && c.codings.some((x) => x !== own && x.code === query.b && Math.min(x.e, own.e) - Math.max(x.s, own.s) > 0.05);
        if (query.relation === "with" ? !overlap : overlap) return false;
      }
      return true;
    });
  }, [query, coded, rows, codes, aHasSubcodes, study, pseudo]);

  const codeOptions = codes.map((c) => (
    <option key={c.id} value={c.id}>
      {codeLabel(c, codes)}
    </option>
  ));
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card md:grid-cols-2">
        <Field label={t("studyCoding.passagesWith")}>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={query.a}
              onChange={(e) => {
                const a = e.target.value;
                set({ a, b: query.b === a ? "" : query.b, includeSubcodes: a ? query.includeSubcodes : false });
              }}
              className="h-8 min-w-0 flex-1 text-xs"
            >
              <option value="">{t("studyCoding.chooseCode")}</option>
              {codeOptions}
            </Select>
            {aHasSubcodes && (
              <label className="flex items-center gap-1.5 text-xs text-fg-2 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={query.includeSubcodes}
                  onChange={(e) => set({ includeSubcodes: e.target.checked })}
                  className="size-3.5 accent-[var(--accent)]"
                />
                {t("studyCoding.includeSubcodes")}
              </label>
            )}
          </div>
        </Field>
        <Field label={t("studyCoding.andCode")}>
          <div className="flex gap-2">
            <Select value={query.relation} onChange={(e) => set({ relation: e.target.value as Query["relation"] })} className="h-8 w-auto shrink-0 text-xs">
              <option value="with">{t("studyCoding.with")}</option>
              <option value="without">{t("studyCoding.without")}</option>
            </Select>
            <Select value={query.b} onChange={(e) => set({ b: e.target.value })} className="h-8 min-w-0 flex-1 text-xs">
              <option value="">{t("studyCoding.anyCode")}</option>
              {codes
                .filter((c) => c.id !== query.a)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {codeLabel(c, codes)}
                  </option>
                ))}
            </Select>
          </div>
        </Field>
        {study.attributes.length > 0 && (
          <Field label={t("studyCoding.participants")}>
            <div className="flex gap-2">
              <Select value={query.attribute} onChange={(e) => set({ attribute: e.target.value, value: "" })} className="h-8 w-auto max-w-[45%] shrink-0 text-xs">
                <option value="">{t("studyCoding.allParticipants")}</option>
                {study.attributes.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </Select>
              {query.attribute && (
                <Select value={query.value} onChange={(e) => set({ value: e.target.value })} className="h-8 min-w-0 flex-1 text-xs">
                  <option value="">{t("studyCoding.anyValue")}</option>
                  {values.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </Select>
              )}
            </div>
          </Field>
        )}
        <Field label={t("studyCoding.containing")}>
          <TextInput value={textDraft} onChange={(e) => setTextDraft(e.target.value)} placeholder={t("studyCoding.containingPlaceholder")} className="h-8 text-xs" />
        </Field>
      </div>
      {query.a ? (
        <>
          <div className="flex items-center gap-3">
            <p className="flex-1 text-[13px] font-medium">{t("studyCoding.results", { n: results.length })}</p>
            <Button size="sm" variant="secondary" icon={<Download className="size-3.5" />} disabled={!results.length} onClick={() => onSave(codedRowsCsv(results, codesForExport(codes, study, coded.map((c) => c.item), pseudo), lang), t("studyCoding.fileQuery"))}>
              {t("coding.exportRows")}
            </Button>
          </div>
          <Passages rows={results} codes={codes} grouped={false} />
        </>
      ) : (
        <p className="text-[13px] text-fg-2">{t("studyCoding.queryHint")}</p>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ overview

function Overview({
  rows,
  codes,
  items,
  study,
  pseudo,
  onPick,
}: {
  rows: CodedRow[];
  codes: Code[];
  items: Item[];
  study: Study;
  pseudo: boolean;
  onPick: (codeId: string) => void;
}) {
  const t = useT();
  const [by, setBy] = useState("");
  const total = items.length;
  const rowsByCode = useMemo(() => {
    const m = new Map<string, CodedRow[]>();
    for (const r of rows) {
      let arr = m.get(r.code);
      if (!arr) {
        arr = [];
        m.set(r.code, arr);
      }
      arr.push(r);
    }
    return m;
  }, [rows]);
  const max = useMemo(() => Math.max(1, ...codes.map((c) => rowsByCode.get(c.id)?.length ?? 0)), [codes, rowsByCode]);
  const groups = useMemo(() => {
    if (!by) return [];
    const g = new Map<string, string[]>();
    for (const i of items) {
      const vals = attributesOf(study, i.project, by, pseudo);
      const list = vals.length > 0 ? vals : [t("studyCoding.unknown")];
      for (const v of list) {
        const arr = g.get(v) ?? [];
        if (!arr.includes(i.project.id)) arr.push(i.project.id);
        g.set(v, arr);
      }
    }
    return [...g].sort((a, b) => a[0].localeCompare(b[0]));
  }, [items, by, study, pseudo, t]);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2.5">
        <p className="flex-1 text-[13px] text-fg-2">{t("studyCoding.overviewHint")}</p>
        {study.attributes.length > 0 && (
          <Select value={by} onChange={(e) => setBy(e.target.value)} className="h-8 w-auto text-xs" aria-label={t("studyCoding.splitBy")}>
            <option value="">{t("studyCoding.noSplit")}</option>
            {study.attributes.map((a) => (
              <option key={a} value={a}>
                {t("studyCoding.splitByName", { name: a })}
              </option>
            ))}
          </Select>
        )}
      </div>
      <ul className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-3 shadow-card">
        {codes.map((code) => {
          const mine = rowsByCode.get(code.id) ?? [];
          const inIv = new Set(mine.map((r) => r.projectId));
          return (
            <li key={code.id}>
              <button
                type="button"
                onClick={() => onPick(code.id)}
                className={cx("grid w-full grid-cols-[minmax(8rem,14rem)_1fr] items-center gap-3 rounded-lg px-2 py-1 text-left hover:bg-surface-2", code.parent && "pl-6")}
              >
                <span className="truncate text-[13px]" title={codeLabel(code, codes)}>
                  {code.name}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <div className="h-3.5 rounded-sm" style={{ width: `${Math.max(2, (mine.length / max) * 100)}%`, background: codeColor(code), opacity: mine.length ? 0.85 : 0.2 }} />
                    <span className="shrink-0 text-xs text-fg-2 tabular-nums">{t("studyCoding.bar", { n: mine.length, k: inIv.size, m: total })}</span>
                  </div>
                  {groups.length > 0 && (
                    <p className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-muted">
                      {groups.map(([v, ids]) => (
                        <span key={v}>
                          {v}: {ids.filter((id) => inIv.has(id)).length}/{ids.length}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------------ comparing two coders

/** A share as a percentage: whole numbers, but never "100%" for less than all of it. */
function pct(x: number | null, lang: Language): string {
  if (x === null) return "–";
  const digits = x < 1 && x >= 0.995 ? 1 : 0;
  return `${(Math.floor(x * 100 * 10 ** digits) / 10 ** digits).toLocaleString(lang === "nl" ? "nl-NL" : "en-GB")}%`;
}
const kap = (x: number | null, lang: Language) => (x === null ? "–" : x.toLocaleString(lang === "nl" ? "nl-NL" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

function CompareView({ items, codes, coders, me, study, pseudo, lang }: { items: Item[]; codes: Code[]; coders: string[]; me: string; study: Study; pseudo: boolean; lang: Language }) {
  const t = useT();
  const [pickA, setPickA] = useState(coders[0] ?? "");
  const [pickB, setPickB] = useState(coders[1] ?? "");
  const a = coders.includes(pickA) ? pickA : (coders[0] ?? "");
  const b = coders.includes(pickB) && pickB !== a ? pickB : (coders.find((c) => c !== a) ?? "");
  const [busy, setBusy] = useState(false);
  // After a change the buttons wait for the reload, so the next decision starts from what is saved.
  useEffect(() => setBusy(false), [items]);
  useEffect(() => {
    if (!busy) return;
    const timer = window.setTimeout(() => setBusy(false), 10000);
    return () => window.clearTimeout(timer);
  }, [busy]);
  const [shown, setShown] = useState(40);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const opinions = useOpinions(study.id);

  const comparison = useMemo(
    () =>
      a && b && a !== b
        ? compare(
            items.map((i) => ({ projectId: i.project.id, transcript: i.transcript, codings: i.extras.codings ?? [] })),
            codes,
            a,
            b,
            me,
          )
        : null,
    [items, codes, a, b, me],
  );

  const byProject = useMemo(() => new Map(items.map((i) => [i.project.id, i])), [items]);
  const byId = useMemo(() => new Map(codes.map((c) => [c.id, c])), [codes]);

  /**
   * Change one interview's codings as saved now, not as loaded before the last change (whose
   * reload may not be done yet); `change` returns null to leave the interview as it is.
   */
  const write = async (projectId: string, change: (codings: Coding[]) => Coding[] | null) => {
    const extras = await api.loadExtras(projectId);
    const codings = change(extras.codings ?? []);
    if (codings) await api.saveExtras(projectId, { ...extras, codings });
  };

  const decide = async (d: Difference, keep: boolean) => {
    setBusy(true);
    try {
      const other = d.coder === a ? b : a;
      await write(d.projectId, (list) => settle(list, d, keep, other, me));
      // Busy until the reload is done (see above).
      useApp.getState().bumpLibrary();
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };

  const merge = async (into: string) => {
    setBusy(true);
    try {
      // Merge across every interview where either coder has codings (not only double-coded ones),
      // so the study is not left split between the merged name and the old individual coder names.
      const undo = await changeCoding(study, study.codes ?? [], undefined, (ex) => {
        if (!ex.codings.some((c) => coderOf(c, me) === a || coderOf(c, me) === b)) return;
        return { ...ex, codings: mergeCoders(ex.codings, a, b, into, me) };
      });
      useApp.getState().toast(t("studyCoding.merged", { name: into }), "ok", {
        label: t("merge.undo"), run: () => void undo().catch(fail),
      });
      setMergeOpen(false);
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };

  if (coders.length < 2) {
    return (
      <Callout>
        <p className="font-medium">{t("studyCoding.twoCodersTitle")}</p>
        <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[13px] text-fg-2">
          <li>{t("studyCoding.step1")}</li>
          <li>{t("studyCoding.step2")}</li>
          <li>{t("studyCoding.step3")}</li>
          <li>{t("studyCoding.step4")}</li>
        </ol>
        {study.languageModel && <p className="mt-2 text-[13px] text-fg-2">{t("studyCoding.modelCoder")}</p>}
      </Callout>
    );
  }

  const coderSelect = (value: string, onChange: (v: string) => void, label: string) => (
    <Select value={value} onChange={(e) => onChange(e.target.value)} className="h-8 w-auto text-xs" aria-label={label}>
      {coders.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
    </Select>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        {coderSelect(
          a,
          (v) => {
            setPickA(v);
            if (v === b) setPickB(a);
          },
          t("studyCoding.coderA"),
        )}
        <span className="text-muted">{t("studyCoding.versus")}</span>
        {coderSelect(
          b,
          (v) => {
            setPickB(v);
            if (v === a) setPickA(b);
          },
          t("studyCoding.coderB"),
        )}
      </div>
      {comparison && comparison.interviews.length === 0 && <Callout tone="warn">{t("studyCoding.noOverlap")}</Callout>}
      {comparison && comparison.interviews.length > 0 && (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            <Stat label={t("studyCoding.agreement")} value={pct(comparison.total.agreement, lang)} hint={t("studyCoding.agreementHint")} />
            <Stat label={t("studyCoding.kappa")} value={kap(comparison.total.kappa, lang)} hint={t("studyCoding.kappaHint")} />
            <Stat label={t("studyCoding.positive")} value={pct(comparison.total.positive, lang)} hint={t("studyCoding.positiveHint")} />
          </div>
          <p className="text-xs text-muted">{t("studyCoding.basis", { n: comparison.interviews.length, f: comparison.fragments })}</p>
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-line bg-surface-2 text-xs text-fg-2">
                  <th className="px-3 py-2 text-left font-medium">Code</th>
                  <th className="px-3 py-2 text-right font-medium">{t("studyCoding.both")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("studyCoding.onlyOf", { name: a })}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("studyCoding.onlyOf", { name: b })}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("studyCoding.agreement")}</th>
                  <th className="px-3 py-2 text-right font-medium">κ</th>
                  <th className="px-3 py-2 text-right font-medium">{t("studyCoding.positiveShort")}</th>
                </tr>
              </thead>
              <tbody>
                {comparison.perCode.map(({ code, m }) => {
                  const c = byId.get(code)!;
                  return (
                    <tr key={code} className="border-b border-line last:border-0">
                      <td className={cx("px-3 py-1.5 whitespace-nowrap", c.parent && "pl-7 text-fg-2")}>
                        <span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: codeColor(c) }} />
                        {c.name}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{m.both}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{m.onlyA}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{m.onlyB}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{pct(m.agreement, lang)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{kap(m.kappa, lang)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{pct(m.positive, lang)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h4 className="flex-1 text-[13px] font-semibold">{t("studyCoding.differences", { n: comparison.differences.length })}</h4>
            {study.languageModel && comparison.differences.length > 0 && (
              <Button size="sm" variant="secondary" icon={<Sparkles className="size-3.5" />} onClick={() => setAskOpen(true)}>
                {t("studyCoding.askModel")}
              </Button>
            )}
            <Button size="sm" variant="secondary" icon={<Merge className="size-3.5" />} onClick={() => setMergeOpen(true)}>
              {t("studyCoding.mergeButton")}
            </Button>
          </div>
          {comparison.differences.length === 0 ? (
            <p className="text-[13px] text-fg-2">{t("studyCoding.noDifferences")}</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
              {comparison.differences.slice(0, shown).map((d, i) => {
                const item = byProject.get(d.projectId)!;
                const code = byId.get(d.code)!;
                const opinion = opinions.get(opinionKey(d));
                const rules = pseudo ? rulesOf(study, item.extras) : [];
                return (
                  <li key={`${d.projectId}-${d.fragment.n}-${d.code}-${i}`} className="flex gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-fg-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium" style={{ borderColor: codeColor(code) }}>
                          <span className="size-2 rounded-full" style={{ background: codeColor(code) }} />
                          {codeLabel(code, codes)}
                        </span>
                        <span>{t("studyCoding.onlyBy", { name: d.coder })}</span>
                      </p>
                      <button onClick={() => openAt(d.projectId, d.fragment.s)} className="mt-1 text-left text-[13px] leading-relaxed hover:text-accent">
                        {anonymizeText(d.fragment.text, rules)}
                      </button>
                      <p className="mt-0.5 text-xs text-muted">
                        {metaLine([
                          participantCodes(item.project, study),
                          anonymizeText(item.project.name, rules),
                          formatClock(d.fragment.s + recordingOffset(item.project)),
                          anonymizeText(speakerName(item.transcript, d.fragment.speaker), rules),
                        ])}
                      </p>
                      {opinion && (
                        <p className={cx("mt-1 flex items-start gap-1.5 text-xs", opinion.fits ? "text-ok" : "text-fg-2")}>
                          <Sparkles className="mt-0.5 size-3 shrink-0" />
                          {opinion.fits ? t("studyCoding.modelYes") : t("studyCoding.modelNo")}
                          {opinion.reason && <span className="text-muted italic">— {opinion.reason}</span>}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col gap-1">
                      <Button size="sm" variant="secondary" icon={<Check className="size-3.5" />} disabled={busy} onClick={() => void decide(d, true)}>
                        {t("studyCoding.keep")}
                      </Button>
                      <Button size="sm" variant="ghost" icon={<X className="size-3.5" />} disabled={busy} onClick={() => void decide(d, false)}>
                        {t("studyCoding.drop")}
                      </Button>
                    </div>
                  </li>
                );
              })}
              {comparison.differences.length > shown && (
                <li className="px-4 py-2 text-center">
                  <Button size="sm" variant="ghost" onClick={() => setShown(shown + 40)}>
                    {t("studyCoding.more", { n: comparison.differences.length - shown })}
                  </Button>
                </li>
              )}
            </ul>
          )}
          <MergeDialog open={mergeOpen} a={a} b={b} busy={busy} onClose={() => setMergeOpen(false)} onMerge={(name) => void merge(name)} />
          <AskModelDialog
            open={askOpen}
            onClose={() => setAskOpen(false)}
            comparison={comparison}
            items={byProject}
            codes={codes}
            study={study}
            lang={lang}
            onOpinions={opinions.set}
          />
        </>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3 shadow-card" title={hint}>
      <p className="text-xs text-fg-2">{label}</p>
      <p className="mt-0.5 text-xl font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 text-[11px] leading-snug text-muted">{hint}</p>
    </div>
  );
}

function MergeDialog({ open, a, b, busy, onClose, onMerge }: { open: boolean; a: string; b: string; busy: boolean; onClose: () => void; onMerge: (name: string) => void }) {
  const t = useT();
  const [name, setName] = useState(`${a} + ${b}`);
  useEffect(() => {
    if (open) setName(`${a} + ${b}`);
  }, [open, a, b]);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t("studyCoding.mergeTitle")}
      description={t("studyCoding.mergeBody", { a, b })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => onMerge(name.trim() || `${a} + ${b}`)} loading={busy}>
            {t("studyCoding.mergeRun")}
          </Button>
        </>
      }
    >
      <Field label={t("studyCoding.mergeName")}>
        <TextInput value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
    </Dialog>
  );
}

// ------------------------------------------------------------------ a language model's opinion on the differences

const MAX_ASK_DIFFS = 150;

const opinionKey = (d: { projectId: string; fragment: { s: number }; code: string }) => `${d.projectId}|${d.fragment.s.toFixed(2)}|${d.code}`;

/** A language model's verdicts on differences, kept per study in this browser profile. */
function useOpinions(studyId: string) {
  const key = `pt.opinions:${studyId}`;
  const load = (k: string): Map<string, Opinion> => {
    try {
      return new Map(JSON.parse(localStorage.getItem(k) ?? "[]") as [string, Opinion][]);
    } catch {
      return new Map();
    }
  };
  const [map, setMap] = useState<Map<string, Opinion>>(() => load(key));
  useEffect(() => {
    setMap(load(key));
  }, [key]);
  const set = (next: Map<string, Opinion>) => {
    setMap((prev) => {
      const merged = new Map([...prev, ...next]);
      try {
        localStorage.setItem(key, JSON.stringify([...merged]));
      } catch {
        // Remembering is a convenience.
      }
      return merged;
    });
  };
  return { get: (k: string) => map.get(k), set };
}

/** Whether a name from an answer is the code `id` (its name, with its main code, as shared with `rules`). */
function namesCode(name: string, id: string, codes: Code[], rules: AnonymizeRule[], study: Study): boolean {
  const code = codes.find((c) => c.id === id);
  if (!code) return false;
  const said = normalizeName(name.replace(/\s*[([][^)\]]*[)\]]\s*$/, ""));
  const safe = codes.map((c) => ({ ...c, name: anonymizeText(c.name, rules) }));
  const shared = safe.find((c) => c.id === id)!;
  const forms = [codeLabel(code, codes), code.name, codeLabel(shared, safe), shared.name, anonymizeText(codeLabel(code, codes), study.pseudonyms)];
  return forms.some((n) => normalizeName(n) === said);
}

/** Every interview's rules and the study's: for the codebook and the context, which are the study's. */
function allRulesOf(items: Map<string, Item>, study: Study): AnonymizeRule[] {
  return mergeRules([...items.values()].flatMap((i) => i.extras.anonymize ?? []), study.pseudonyms);
}

function tiePrompt(lang: Language, codes: Code[], context: string, ref: string): string {
  const nl = lang === "nl";
  const lines = [
    `${nl ? "Kenmerk:" : "Reference:"} ${ref}`,
    "",
    nl
      ? "Je helpt bij een kwalitatieve analyse van onderzoeksinterviews. Twee codeurs codeerden dezelfde gepseudonimiseerde interviews en zijn het oneens over de fragmenten hieronder: de een gaf het fragment de genoemde code, de ander niet."
      : "You are helping with a qualitative analysis of research interviews. Two coders coded the same pseudonymised interviews and disagree about the fragments below: one gave the fragment the code named, the other did not.",
    "",
  ];
  if (context.trim()) lines.push(`${nl ? "Over het onderzoek:" : "About the research:"} ${context.trim().replace(/\s+/g, " ")}`, "");
  lines.push(nl ? "Codeboek:" : "Codebook:");
  for (const c of codes) lines.push(`${codeLabel(c, codes)} – ${c.description.trim().replace(/\s+/g, " ") || (nl ? "(geen beschrijving)" : "(no description)")}`);
  lines.push(
    "",
    nl ? "Regels:" : "Rules:",
    nl ? "1. Beoordeel per regel of de genoemde code bij het fragment past, volgens het codeboek." : "1. Judge for each line whether the code named fits the fragment, according to the codebook.",
    nl ? "2. Citeer of herschrijf geen tekst uit de fragmenten." : "2. Do not quote or rewrite text from the fragments.",
    nl
      ? "3. Antwoord met één codeblok en niets anders. Begin het codeblok met de regel met het kenmerk hierboven (Kenmerk: …). Elke regel daarna heeft precies deze vorm:"
      : "3. Answer with one code block and nothing else. Start the code block with the line with the reference above (Reference: …). Every line after it has exactly this form:",
    nl ? "F012 | Codenaam | JA of NEE | reden in hoogstens 15 woorden" : "F012 | Code name | YES or NO | reason in at most 15 words",
    nl ? "4. Sluit af met de regel: EINDE" : "4. End with the line: END",
  );
  return lines.join("\n");
}

function AskModelDialog({
  open,
  onClose,
  comparison,
  items,
  codes,
  study,
  lang,
  onOpinions,
}: {
  open: boolean;
  onClose: () => void;
  comparison: Comparison;
  items: Map<string, Item>;
  codes: Code[];
  study: Study;
  lang: Language;
  onOpinions: (m: Map<string, Opinion>) => void;
}) {
  const t = useT();
  const [confirmed, setConfirmed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [answer, setAnswer] = useState("");
  const [context, setContext] = useState(() => localStorage.getItem(`pt.coding.context:${study.id}`) ?? "");
  const diffs = useMemo(() => comparison.differences.slice(0, MAX_ASK_DIFFS), [comparison.differences]);
  // The numbers F001… mean the differences in this order: the package names it, and it is
  // remembered, so an answer is read with the order of its own package (see lib/packageRef).
  const numbering = useMemo(() => diffs.map(opinionKey), [diffs]);
  const ref = useMemo(() => packageRef("TO", numbering), [numbering]);
  const storeKey = `pt.tie.packages:${study.id}`;
  const truncated = comparison.differences.length > MAX_ASK_DIFFS;

  useEffect(() => {
    if (!open) return;
    setConfirmed(false);
    setCopied(false);
    setContext(localStorage.getItem(`pt.coding.context:${study.id}`) ?? "");
  }, [open, study.id]);
  useEffect(() => {
    setCopied(false);
  }, [context, diffs]);

  const text = useMemo(() => {
    const total = diffs.length;
    const rulesAll = allRulesOf(items, study);
    const safeCodes = rulesAll.length
      ? codes.map((c) => ({ ...c, name: anonymizeText(c.name, rulesAll), description: anonymizeText(c.description, rulesAll) }))
      : codes;
    const safeById = new Map(safeCodes.map((c) => [c.id, c]));
    const lines = diffs.map((d, i) => {
      const item = items.get(d.projectId)!;
      const rules = rulesOf(study, item.extras);
      const who = anonymizeText(speakerName(item.transcript, d.fragment.speaker), rules);
      const code = safeById.get(d.code);
      return `${fragmentLabel(i + 1, total)} (${code ? codeLabel(code, safeCodes) : ""}) ${who}: ${anonymizeText(d.fragment.text, rules)}`;
    });
    return `${tiePrompt(lang, safeCodes, anonymizeText(context, rulesAll), ref)}\n\n--- ${lang === "nl" ? "FRAGMENTEN" : "FRAGMENTS"} ---\n${lines.join("\n")}\n`;
  }, [diffs, items, context, lang, codes, study, ref]);

  const read = useMemo(() => {
    if (!answer.trim()) return null;
    const empty = { map: new Map<string, Opinion>(), skipped: 0, mismatched: 0, gone: 0 };
    const remembered = rememberedPackages(storeKey);
    const binding = bindAnswer(answer, "TO", { ref, items: numbering }, remembered);
    if (!("items" in binding)) return { ...empty, blocked: t("studyCoding.opinionsForeign", { ref: binding.refs.join(", ") }) };
    if (binding.status === "none" && remembered[0] && remembered[0].ref !== ref) return { ...empty, blocked: t("studyCoding.opinionsChanged") };
    const parsed = parseOpinions(answer, binding.items.length);
    const byKey = new Map(comparison.differences.map((d) => [opinionKey(d), d]));
    const map = new Map<string, Opinion>();
    let mismatched = 0;
    let gone = 0;
    for (const [n, opinion] of parsed.opinions) {
      const key = binding.items[n - 1];
      const d = key ? byKey.get(key) : undefined;
      if (!d) {
        gone++;
        continue;
      }
      // A line that names a code names the code of its difference, or it is about another one.
      const named = parsed.named.get(n);
      if (named && !namesCode(named, d.code, codes, allRulesOf(items, study), study)) {
        mismatched++;
        continue;
      }
      map.set(key, opinion);
    }
    return { map, skipped: parsed.skipped, mismatched, gone, blocked: null as string | null };
  }, [answer, numbering, ref, storeKey, comparison.differences, codes, study, t]);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t("studyCoding.askTitle")}
      description={t("studyCoding.askBody", { n: diffs.length })}
      width={600}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.close")}
          </Button>
          <Button
            disabled={!read || read.map.size === 0}
            onClick={() => {
              if (read) onOpinions(read.map);
              useApp.getState().toast(t("studyCoding.opinionsRead", { n: read?.map.size ?? 0 }), "ok");
              setAnswer("");
              onClose();
            }}
          >
            {t("studyCoding.useAnswers", { n: read?.map.size ?? 0 })}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 pb-2">
        <Callout>{t("model.which")}</Callout>
        {truncated && <Callout tone="warn">{t("studyCoding.askTruncated", { n: MAX_ASK_DIFFS, total: comparison.differences.length })}</Callout>}
        <Field label={t("model.context")}>
          <TextInput value={context} onChange={(e) => setContext(e.target.value)} placeholder={t("model.contextPlaceholder")} />
        </Field>
        <label className="flex items-start gap-2 rounded-xl border border-line bg-surface-2 p-3 text-sm">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
          <span>
            {t("studyCoding.askPseudo")} {t("model.confirm")}
          </span>
        </label>
        <div className={cx("flex items-center gap-2", !confirmed && "pointer-events-none opacity-50")}>
          <Button
            disabled={!confirmed}
            variant={copied ? "soft" : "secondary"}
            icon={copied ? <Check className="size-4" /> : <ClipboardCopy className="size-4" />}
            onClick={() => {
              if (!confirmed) return;
              void copyText(text).then(
                () => {
                  setCopied(true);
                  rememberPackage(storeKey, ref, numbering);
                  localStorage.setItem(`pt.coding.context:${study.id}`, context);
                },
                fail,
              );
            }}
          >
            {copied ? t("model.copied") : t("model.copy")}
          </Button>
          <span className="text-xs text-muted">{t("studyCoding.askHint")}</span>
        </div>
        <textarea
          value={answer}
          rows={7}
          spellCheck={false}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="F012 | … | JA | …"
          className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-xs leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20"
        />
        {read?.blocked && <Callout tone="danger">{read.blocked}</Callout>}
        {read && !read.blocked && (
          <p className="text-xs text-fg-2">
            {t("studyCoding.opinionsFound", { n: read.map.size, m: diffs.length })}
            {read.skipped > 0 && <span className="ml-2 text-warn">{t("studyCoding.opinionsSkipped", { n: read.skipped })}</span>}
            {read.mismatched > 0 && <span className="ml-2 text-warn">{t("studyCoding.opinionsMismatch", { n: read.mismatched })}</span>}
            {read.gone > 0 && <span className="ml-2 text-warn">{t("studyCoding.opinionsGone", { n: read.gone })}</span>}
          </p>
        )}
      </div>
    </Dialog>
  );
}
