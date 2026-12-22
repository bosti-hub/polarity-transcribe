// The transcript editor: text linked to audio, correction tools, annotations and export.

import Document from "@tiptap/extension-document";
import Text from "@tiptap/extension-text";
import { UndoRedo } from "@tiptap/extensions";
import { TextSelection } from "@tiptap/pm/state";
import { EditorContent, useEditor, type Editor as TipTapEditor } from "@tiptap/react";
import {
  AudioLines,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Info,
  MoreHorizontal,
  MousePointerClick,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Share2,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Tags,
  Users,
  BookPlus,
  Tag,
  ClipboardList,
  ListChecks,
  Quote as QuoteIcon,
  Search,
  X,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  Settings as SettingsIcon,
  Redo2,
  Undo2,
  Loader2,
  Highlighter,
  FileInput,
  History,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Frame, OfflineBadge } from "@/components/Frame";
import { Button, cx, Dialog, IconButton, Menu, MenuItem, Segmented, Select, Spinner, Tooltip } from "@/components/ui";
import "@/editor/editor.css";
import { InterviewDetails } from "@/components/InterviewDetails";
import { ExportDialog, type ExportTab } from "@/editor/ExportDialog";
import { AnonymizePanel, InfoPanel, MOD, QuotesPanel, SparseLinks, SpeakersPanel, TagsPanel, type Report } from "@/editor/panels";
import { useTagDrag } from "@/editor/tagDrag";
import { DetailCheck, type CheckSession } from "@/editor/DetailCheck";
import { CodesPanel } from "@/editor/CodesPanel";
import { ModelDialog } from "@/editor/ModelDialog";
import { UnsavedDialog } from "@/editor/UnsavedDialog";
import { AllowModelDialog, setStudyModel } from "@/components/ModelChoice";
import { modelOffered } from "@/lib/modelUse";
import { CorrectedImportDialog } from "@/components/CorrectedImport";
import { CoderDialog } from "@/editor/CoderDialog";
import { Codings, codingKey, passageFrom, spansAt, timeAt, wordIndex, type CodedSpan } from "@/editor/codings";
import { CodePicker } from "@/editor/CodePicker";
import {
  acceptProposals,
  addByName,
  MAX_CODES,
  adoptCodes,
  appendLog,
  decisionLog,
  codeColor,
  codeLabel,
  keepRound,
  nameTaken,
  modelLayers,
  normalizeName,
  proposalColors,
  harmonizeColors,
  restoreKeptRounds,
  undoRound,
  updateCode,
  withoutRound,
  withoutCode,
  mergeCodebook,
  mergeCodings,
  mergeProposals,
  pseudonymisedPassage,
  sameCoding,
} from "@/lib/coding";
import { deleteStudyCode, mergeStudyCodes, mergeNote, toastMerged } from "@/components/MergeCodes";
import { coderOf, codersIn } from "@/lib/agreement";
import { Player, type Listen, type PlayerState } from "@/editor/player";
import {
  doubts as findDoubts,
  highlightKey,
  Highlights,
  pseudonymKey,
  pseudonymMatches,
  Pseudonyms,
  rangeAt,
  replyInsertion,
  selectedPhrase,
  sentenceCount,
  selectionSpan,
  SYSTEM,
  tagInsertion,
  timedRanges,
  timingAt,
  turnEnd,
  wholeWords,
  type HighlightMeta,
  type TimedRange,
} from "@/editor/plugins";
import { backchannelSaid, createTurn, fromDoc, Timing, toDoc, turnViews, type TimingAttrs } from "@/editor/schema";
import { anonymizeText, mergeRules, pseudonymSpans, wholeWord, type OutsideText } from "@/lib/anonymize";
import { loadStudyRules } from "@/lib/studyRules";
import type { QuoteExportItem } from "@/components/QuoteExport";
import { quoteParticipant, recordingOffset } from "@/lib/interviews";
import { altArrowAction, digitKey, isModifierOnly, keyCombo } from "@/lib/keys";
import { EditorSaves, protectEditor, withEditorSaved } from "@/lib/editorSaves";
import { api, errorMessage, projectFileUrl, sourceFolderOf } from "@/lib/api";
import { exportShare } from "@/lib/share";
import { DEFAULT_TAGS, translate, useT } from "@/lib/i18n";
import { hasAudio, type Resync } from "@/lib/manual";
import { linkedMessage, linkPending } from "@/lib/link";
import { safeGetItem, safeSetItem } from "@/lib/localData";
import { pickAudioFiles } from "@/lib/platform";
import { useApp } from "@/lib/store";
import { BRACKET, formatClock } from "@/lib/transcript";
import type { AnonymizeRule, Code, Coding, ModelLogEntry, Project, ProjectExtras, Proposal, Round, Speaker, StudyPatch, Transcript } from "@/lib/types";
import { bcp47, tagLanguage } from "@/lib/languages";

interface Loaded {
  project: Project;
  transcript: Transcript;
  extras: ProjectExtras;
  report: Report | null;
  /** Transcript time to open at (from search or the quote list). */
  at?: number;
}

export function Editor({ projectId, at, model }: { projectId: string; at?: number; model?: boolean }) {
  const go = useApp((s) => s.go);
  const [data, setData] = useState<Loaded | null>(null);
  // `extras`: the file with its codes and quotes cannot be read; the transcript may be fine.
  const [error, setError] = useState<{ text: string; extras: boolean } | null>(null);
  const [retry, setRetry] = useState(0);
  const t = useT();

  useEffect(() => {
    let alive = true;
    // Opened from a quote, a search or a card while it is being transcribed again (see screenFor).
    const { jobs, queue } = useApp.getState();
    if (queue.includes(projectId) || jobs[projectId]?.state === "running") {
      go({ name: "progress", id: projectId });
      return;
    }
    // The researcher's own transcript, transcribed only to link it: linked first (or waited for,
    // when the job's end is linking it right now), then read, so the old text is never shown.
    linkPending(projectId)
      .then((linked) => {
        if (linked && !linked.announced) {
          linked.announced = true;
          const { toast, settings } = useApp.getState();
          toast(linkedMessage(settings.uiLanguage, linked), "ok");
        }
        return Promise.all([api.getProject(projectId), api.loadTranscript(projectId), api.loadExtras(projectId), api.loadReport(projectId)]);
      })
      .then(([project, transcript, extras, report]) => {
        if (alive)
          setData({
            project,
            transcript,
            extras: { ...extras, anonymize: extras.anonymize ?? [], customTags: extras.customTags ?? [], quotes: extras.quotes ?? [] },
            report: report as Report | null,
            at,
          });
      })
      .catch((e) => alive && setError({ text: errorMessage(e), extras: /^extras\.json:/.test(e instanceof Error ? e.message : String(e)) }));
    return () => {
      alive = false;
    };
  }, [projectId, at, retry, go]);
  const again = () => {
    setError(null);
    setRetry((n) => n + 1);
  };

  if (error) {
    return (
      <Frame title="" onBack={() => go({ name: "home" })}>
        <div className="selectable mx-auto mt-24 max-w-md text-center text-sm text-danger">
          {error.text}
          {error.extras && <p className="mt-3 text-fg-2">{t("unreadable.hint")}</p>}
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button onClick={again}>{t("common.retry")}</Button>
            {error.extras && (
              <Button variant="secondary" onClick={() => void api.setAsideExtras(projectId).then(again, (e) => useApp.getState().toast(errorMessage(e), "error"))}>
                {t("unreadable.without")}
              </Button>
            )}
          </div>
        </div>
      </Frame>
    );
  }
  if (!data) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-6" />
      </div>
    );
  }
  return <EditorScreen {...data} openModel={model} />;
}

const BRACKET_START = new RegExp(`^${BRACKET}`);

type PanelId = "speakers" | "tags" | "anonymize" | "quotes" | "codes" | "details" | "info";


function EditorScreen({ project, transcript, extras: initialExtras, report, at, openModel }: Loaded & { openModel?: boolean }) {
  const t = useT();
  const go = useApp((s) => s.go);
  const toast = useApp((s) => s.toast);
  const settings = useApp((s) => s.settings);
  const updateSettings = useApp((s) => s.updateSettings);

  const [speakers, setSpeakers] = useState<Speaker[]>(transcript.speakers);
  const speakersRef = useRef(speakers);
  speakersRef.current = speakers;
  const extrasRef = useRef(initialExtras);
  const [extras, setExtras] = useState<ProjectExtras>(initialExtras);
  // Interview details edited in the side panel (the player keeps using the loaded project).
  const [details, setDetails] = useState<Project>(project);
  const [panel, setPanel] = useState<PanelId>("speakers");
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [clickPlays, setClickPlays] = useState(true);
  const clickPlaysRef = useRef(true);
  clickPlaysRef.current = clickPlays;
  const [speakerMenu, setSpeakerMenu] = useState<{ pos: number; x: number; y: number } | null>(null);
  const [stats, setStats] = useState(() => ({
    words: 0,
    doubts: 0,
    lastEnd: transcript.paragraphs[transcript.paragraphs.length - 1]?.end ?? transcript.duration,
  }));
  const [anonCounts, setAnonCounts] = useState<{ study: number[]; interview: number[] }>({ study: [], interview: [] });
  const [reviewedUntil, setReviewedUntil] = useState<number | null>(initialExtras.reviewedUntil ?? null);
  const [search, setSearch] = useState<{ open: boolean; focus: number }>({ open: false, focus: 0 });
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // ---------------------------------------------------------------- player
  const audio = hasAudio(project);
  const stereo = project.layout !== "single";
  const player = useMemo(() => new Player(audio ? projectFileUrl(project, "playback.m4a", project.updatedAt) : "", stereo), [project, stereo, audio]);
  const [ps, setPs] = useState<PlayerState>(player.snapshot);
  useEffect(() => {
    player.attach();
    const off = player.subscribe(setPs);
    return () => {
      off();
      player.destroy();
    };
  }, [player]);
  useEffect(() => player.setRewind(settings.rewindSeconds), [player, settings.rewindSeconds]);

  // ---------------------------------------------------------------- editor
  const editorRef = useRef<TipTapEditor | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const extensions = useMemo(
    () => [
      Document.extend({ content: "turn+" }),
      Text,
      Timing,
      createTurn({
        speakerName: (id) => speakersRef.current.find((s) => s.id === id)?.name ?? id,
        speakerIndex: (id) => Math.max(0, speakersRef.current.findIndex((s) => s.id === id)),
        formatTime: (s) => formatClock(s),
        onTimeClick: (s) => player.seek(s, true),
        onSpeakerClick: (pos, anchor) => {
          const r = anchor.getBoundingClientRect();
          setSpeakerMenu({ pos, x: r.left, y: r.bottom + 4 });
        },
      }),
      UndoRedo.configure({ depth: 300 }),
      Highlights.configure({ showDoubts: settings.showDoubts, threshold: settings.doubtThreshold }),
      Pseudonyms,
      Codings,
    ],
    // Extensions are created once; later setting changes reach the plugin through metas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [player],
  );

  // Saving: shortly after the last change, and immediately when leaving.
  const saveTimer = useRef<number | undefined>(undefined);
  const saveError = useRef<number | null>(null);
  const [saves] = useState(() => new EditorSaves((e) => {
    setSaveState("error");
    if (saveError.current !== null) useApp.getState().dismissToast(saveError.current);
    saveError.current = toast(errorMessage(e), "error");
    setSaveReason(errorMessage(e));
  }));
  const [saveReason, setSaveReason] = useState("");
  // Leaving was stopped because saving failed: what would leave all the same.
  const [blockedLeave, setBlockedLeave] = useState<{ leave: () => void } | null>(null);
  const flush = useCallback(async (): Promise<boolean> => {
    window.clearTimeout(saveTimer.current);
    if (!saves.dirty) return true;
    if (!(await saves.flush())) return false;
    if (saves.dirty) return flush();
    if (saveError.current !== null) {
      useApp.getState().dismissToast(saveError.current);
      saveError.current = null;
    }
    setSaveState("saved");
    setSavedAt(new Date());
    return true;
  }, [saves]);
  const queueSave = useCallback((key: string, write: () => Promise<unknown>, delay = false) => {
    saves.put(key, write);
    setSaveState("saving");
    window.clearTimeout(saveTimer.current);
    if (delay) saveTimer.current = window.setTimeout(() => void flush(), 500);
    else void flush();
  }, [flush, saves]);
  const scheduleSave = useCallback(() => {
    queueSave("transcript", () => {
      const ed = editorRef.current!;
      return api.saveTranscript(project.id, fromDoc(ed.state.doc, transcript, speakersRef.current));
    }, true);
  }, [queueSave, project.id, transcript]);

  const ranges = useRef<TimedRange[]>([]);
  const rangesStale = useRef(true);
  const statsTimer = useRef<number | undefined>(undefined);
  const thresholdRef = useRef(settings.doubtThreshold);
  thresholdRef.current = settings.doubtThreshold;
  const study = useApp((s) => s.studies.find((x) => x.id === details.studyId));
  const studyRules = useMemo(() => study?.pseudonyms ?? [], [study]);
  const rulesRef = useRef(extras.anonymize);
  rulesRef.current = extras.anonymize;
  const studyRulesRef = useRef(studyRules);
  studyRulesRef.current = studyRules;

  const refreshStats = useCallback(() => {
    window.clearTimeout(statsTimer.current);
    statsTimer.current = window.setTimeout(() => {
      const ed = editorRef.current;
      if (!ed) return;
      const doc = ed.state.doc;
      let words = 0;
      let docLastEnd = 0;
      const texts: string[] = [];
      doc.forEach((turn) => {
        const text = turn.textContent;
        texts.push(text);
        words += text.split(/\s+/).filter(Boolean).length;
        const end = turnEnd(turn);
        if (end !== null && end > docLastEnd) docLastEnd = end;
      });
      setStats({ words, doubts: findDoubts(doc, thresholdRef.current).length, lastEnd: docLastEnd || transcript.duration });
      const count = (rule: { find: string }) => {
        const re = wholeWord(rule.find);
        return re ? texts.reduce((n, text) => n + (text.match(re)?.length ?? 0), 0) : 0;
      };
      setAnonCounts({ study: studyRulesRef.current.map(count), interview: rulesRef.current.map(count) });
    }, 250);
  }, [transcript.duration]);

  const editor = useEditor({
    extensions,
    content: toDoc(transcript),
    editorProps: {
      attributes: { spellcheck: "false", autocorrect: "off", autocapitalize: "off" },
      // With text selected, typing must not replace it by accident: a selection is usually made
      // to listen to it or to mark it. Space plays or pauses; other typing keys do nothing.
      // Only Backspace/Delete (and cut or paste) change selected text.
      handleKeyDown(view, event) {
        if (view.state.selection.empty || event.isComposing) return false;
        if (event.metaKey || event.ctrlKey) return false;
        if (event.key === " " && !event.altKey && !event.shiftKey) {
          event.preventDefault();
          if (audio) player.toggle();
          return true;
        }
        if (event.key.length === 1 || event.key === "Enter" || event.key === "Tab") {
          event.preventDefault();
          return true;
        }
        return false;
      },
      handleTextInput(view) {
        // Dead keys, the character viewer and dictation arrive here instead of as key presses.
        return !view.state.selection.empty;
      },
      handleClick(view, pos, event) {
        if (!audio || event.button !== 0 || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return false;
        const timing = timingAt(view.state, pos);
        if (!timing || timing.k === "n") return false;
        // "Click plays" on: play from the word. Off: while paused, the play position still moves
        // to the word, so Play starts where the cursor is; while playing it is left alone, so
        // typing a correction does not make the recording jump.
        if (clickPlaysRef.current) player.seek(timing.s, true);
        else if (!player.snapshot.playing) player.seek(timing.s);
        return false;
      },
    },
    onUpdate: () => {
      rangesStale.current = true;
      scheduleSave();
      refreshStats();
    },
  });
  editorRef.current = editor;

  useEffect(() => {
    try {
      const dom = editor?.view.dom;
      dom?.setAttribute("spellcheck", settings.spellcheck ? "true" : "false");
      dom?.setAttribute("lang", bcp47(transcript.language));
    } catch {
      // The view is not mounted yet; the effect runs again when it is.
    }
  }, [editor, settings.spellcheck, transcript.language]);

  useEffect(() => {
    refreshStats();
  }, [refreshStats, extras.anonymize, studyRules, settings.doubtThreshold]);

  // Leaving the screen or closing the window must not lose the last keystrokes.
  useEffect(() => {
    const unguard = protectEditor(flush, (id, fields) => {
      if (id !== project.id) return;
      extrasRef.current = { ...extrasRef.current, ...fields };
      setExtras(extrasRef.current);
    }, (leave) => setBlockedLeave({ leave }));
    const onHide = () => void flush();
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!saves.dirty) return;
      event.preventDefault();
      event.returnValue = true;
      void flush();
    };
    window.addEventListener("blur", onHide);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      unguard();
      window.removeEventListener("blur", onHide);
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [flush, saves, project.id]);

  const setHighlights = useCallback((meta: HighlightMeta) => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return;
    ed.view.dispatch(ed.state.tr.setMeta(highlightKey, meta).setMeta("addToHistory", false));
  }, []);

  useEffect(() => {
    setHighlights({ showDoubts: settings.showDoubts, threshold: settings.doubtThreshold });
  }, [setHighlights, settings.showDoubts, settings.doubtThreshold, editor]);

  // Pseudonymisation: show each pseudonym in place of the original in the text (the original
  // stays in the transcript; see the Pseudonyms plugin). Can be switched off in the panel.
  const previewRules = useMemo(() => mergeRules(extras.anonymize, studyRules), [extras.anonymize, studyRules]);
  const [showPseudonyms, setShowPseudonyms] = useState(() => {
    try {
      return localStorage.getItem("pt.showPseudonyms") !== "0";
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("pt.showPseudonyms", showPseudonyms ? "1" : "0");
    } catch {
      // Remembering the choice is a convenience only.
    }
  }, [showPseudonyms]);
  useEffect(() => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return;
    const label = (text: string) => t("editor.anonOriginal", { text });
    ed.view.dispatch(ed.state.tr.setMeta(pseudonymKey, { on: showPseudonyms, rules: previewRules, label }).setMeta("addToHistory", false));
  }, [showPseudonyms, previewRules, editor, t]);

  // Follow the audio: highlight the spoken word and keep it in view.
  const lastManualScroll = useRef(0);
  /** When the playhead was last moved with the player bar (slider, ±5 s): the text follows, also when paused. */
  const lastScrub = useRef(0);
  const scrubbed = useCallback(() => {
    lastScrub.current = performance.now();
    lastManualScroll.current = 0;
  }, []);
  /** A mouse button is down in the transcript (a click, double-click or drag-select is under way). */
  const pointerDown = useRef(false);
  useEffect(() => {
    const up = () => (pointerDown.current = false);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, []);
  useEffect(() => {
    let current = -1;
    player.onTick = (time) => {
      const ed = editorRef.current;
      if (!ed || ed.isDestroyed) return;
      if (rangesStale.current) {
        ranges.current = timedRanges(ed.state.doc);
        rangesStale.current = false;
        current = -1;
      }
      const idx = rangeAt(ranges.current, time, Math.max(0, current));
      const scrubbing = performance.now() - lastScrub.current < 1500;
      if (idx === current && !scrubbing) return;
      // Moving the highlight redraws that text. While someone is selecting, the editor may not
      // have read the new selection from the page yet, and the redraw would wipe it (Backspace
      // then deletes nothing). Wait until the button is up, and read the selection first.
      if (pointerDown.current) return;
      if (idx !== current) {
        (ed.view as unknown as { domObserver?: { flush(): void } }).domObserver?.flush();
        current = idx;
        const hit = idx >= 0 ? ranges.current[idx] : null;
        setHighlights({ active: hit ? { from: hit.from, to: hit.to } : null });
      }
      // Moved by hand into a pause between words: follow to the next word (nothing is highlighted).
      const r = idx >= 0 ? ranges.current[idx] : scrubbing ? (ranges.current.find((x) => x.s >= time) ?? ranges.current[ranges.current.length - 1]) : null;
      const box = scrollRef.current;
      if (r && box && (scrubbing || (!player.audio.paused && performance.now() - lastManualScroll.current > 4000))) {
        const rect = ed.view.coordsAtPos(r.from);
        const view = box.getBoundingClientRect();
        if (rect.top < view.top + 60 || rect.bottom > view.bottom - 120) {
          // Dragging the slider sends many seeks: jump, so the text keeps up with the thumb.
          box.scrollBy({ top: rect.top - (view.top + view.height * 0.35), behavior: scrubbing ? "auto" : "smooth" });
        }
      }
    };
    return () => {
      player.onTick = null;
    };
  }, [player, setHighlights]);

  // ---------------------------------------------------------------- commands
  const toggleLoop = useCallback(() => {
    const ed = editorRef.current;
    if (!ed || !audio) return;
    const span = selectionSpan(ed.state);
    const next = span ? { s: Math.max(0, span.s - 0.15), e: span.e + 0.2 } : null;
    const cur = player.snapshot.loop;
    const sameLoop = cur !== null && next !== null && Math.abs(cur.s - next.s) < 0.01 && Math.abs(cur.e - next.e) < 0.01;
    if (span && next && !sameLoop) {
      player.setLoop(next);
      setHighlights({ loop: { from: span.from, to: span.to } });
    } else if (cur) {
      player.setLoop(null);
      setHighlights({ loop: null });
    } else {
      toast(t("editor.loopHint"));
    }
  }, [audio, player, setHighlights, toast, t]);
  useEffect(() => {
    if (ps.loop === null) setHighlights({ loop: null });
  }, [ps.loop, setHighlights]);

  /**
   * Go to the next or previous occurrence of a pseudonymisation term (as the export matches it).
   * The occurrence stays shown as its pseudonym, highlighted, and is scrolled to the middle.
   */
  const jumpToTerm = useCallback((find: string, direction: 1 | -1 | 0) => {
    const ed = editorRef.current;
    const box = scrollRef.current;
    if (!ed || !box) return;
    const list = pseudonymMatches(ed.state.doc, [{ find, replace: "" }]);
    if (list.length === 0) return;
    // Start from the previous jump; without one, from the cursor when it is on screen, else from
    // what is on screen now (the cursor may be far away, or nowhere yet). 0: the first one.
    const current = pseudonymKey.getState(ed.state)?.current ?? null;
    const r = box.getBoundingClientRect();
    let next: (typeof list)[number] | undefined;
    if (direction === 0) {
      next = list[0];
    } else if (current && list.some((m) => m.from === current.from)) {
      next = direction === 1 ? list.find((m) => m.from > current.from) : [...list].reverse().find((m) => m.from < current.from);
    } else {
      const head = ed.state.selection.head;
      const hc = ed.view.coordsAtPos(head);
      if (hc.top >= r.top && hc.bottom <= r.bottom) {
        next = direction === 1 ? list.find((m) => m.from > head) : [...list].reverse().find((m) => m.to < head);
      } else {
        const x = r.left + r.width / 2;
        const top = ed.view.posAtCoords({ left: x, top: r.top + 8 })?.pos ?? 0;
        const bottom = ed.view.posAtCoords({ left: x, top: r.bottom - 8 })?.pos ?? ed.state.doc.content.size;
        next = direction === 1 ? list.find((m) => m.from >= top) : [...list].reverse().find((m) => m.to <= bottom);
      }
    }
    next ??= direction === 1 ? list[0] : list[list.length - 1];
    // Only the highlight moves; the editor's selection is left alone. Selecting the folded-away
    // original made WebKit move the selection itself, which revealed the original and lost the jump.
    ed.view.dispatch(ed.state.tr.setMeta(pseudonymKey, { current: { from: next.from, to: next.to } }).setMeta("addToHistory", false));
    lastManualScroll.current = performance.now();
    // Centre the highlighted pseudonym (or the original, with pseudonyms off) in the transcript.
    const el = box.querySelector<HTMLElement>(".anon-chip.current, .search-hit.current");
    const c = el ? el.getBoundingClientRect() : ed.view.coordsAtPos(next.from);
    const target = box.scrollTop + (c.top - r.top) - (r.height - (c.bottom - c.top)) / 2;
    box.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
  }, []);

  const jumpDoubt = useCallback(
    (direction: 1 | -1) => {
      const ed = editorRef.current;
      if (!ed) return;
      const list = findDoubts(ed.state.doc, thresholdRef.current);
      if (list.length === 0) {
        toast(t("editor.noDoubts"), "ok");
        return;
      }
      const { from, to } = ed.state.selection;
      const next = direction === 1 ? (list.find((d) => d.from >= to && !(d.from === from && d.to === to)) ?? list[0]) : ([...list].reverse().find((d) => d.to <= from) ?? list[list.length - 1]);
      ed.view.dispatch(ed.state.tr.setSelection(TextSelection.create(ed.state.doc, next.from, next.to)).scrollIntoView());
      ed.view.focus();
      lastManualScroll.current = performance.now();
      const timing = timingAt(ed.state, next.from);
      if (timing) {
        // Hear the word in context without running on.
        player.setLoop(null);
        setHighlights({ loop: null });
        player.seek(Math.max(0, timing.s - 1.2), true);
      }
    },
    [player, setHighlights, toast, t],
  );

  const confirmWord = useCallback(() => {
    const ed = editorRef.current;
    if (!ed) return;
    const { from, to } = ed.state.selection;
    const type = ed.state.schema.marks.timing;
    let tr = ed.state.tr;
    let changed = false;
    ed.state.doc.nodesBetween(Math.max(0, from - 1), Math.min(ed.state.doc.content.size, to + 1), (node, pos) => {
      const mark = node.marks.find((m) => m.type === type);
      if (node.isText && mark && mark.attrs.k === "w" && mark.attrs.c < 1) {
        tr = tr.addMark(pos, pos + node.nodeSize, type.create({ ...(mark.attrs as TimingAttrs), c: 1 }));
        changed = true;
      }
    });
    if (changed) ed.view.dispatch(tr.setMeta(SYSTEM, true));
    jumpDoubt(1);
  }, [jumpDoubt]);

  const insertTag = useCallback(
    (tag: string) => {
      const ed = editorRef.current;
      if (!ed) return;
      const tr = tagInsertion(ed.state, tag, player.snapshot.time, recordingOffset(detailsRef.current));
      if (!tr) {
        toast(t("editor.inaudibleOneTurn"), "info");
        return;
      }
      ed.view.dispatch(tr);
      ed.view.focus();
    },
    [player, toast, t],
  );

  const detailsRef = useRef(details);
  detailsRef.current = details;

  // An annotation dragged from the tool row or the side panel goes where it is dropped.
  const tagDrag = useTagDrag(
    useCallback(() => editorRef.current?.view ?? null, []),
    useCallback(
      (tag: string, pos: number) => {
        const ed = editorRef.current;
        if (!ed) return;
        ed.view.dispatch(ed.state.tr.setSelection(TextSelection.create(ed.state.doc, pos)));
        insertTag(tag);
      },
      [insertTag],
    ),
  );

  // A lecture or presentation (one speaker, or a clean non-verbatim transcript) starts without
  // the built-in labels ([lacht], [stilte], ...); "Restore" in the panel brings them back.
  const lecture = project.speakerCount === 1 || project.verbatim === false;
  const tagLang = tagLanguage(transcript);
  // Built-in annotation buttons follow the app's interface language unless customised (saved per
  // study, or per interview outside a study).
  const uiTagLang = settings.uiLanguage;
  const customTags = useMemo(() => {
    const studyCustom = study?.customTags ?? [];
    if (!study) return extras.customTags;
    return [...studyCustom, ...extras.customTags.filter((x) => !studyCustom.includes(x))];
  }, [study, extras.customTags]);
  const hiddenTags = useMemo(() => {
    if (study) {
      if (study.hiddenTags !== undefined) return study.hiddenTags;
      if (extras.hiddenTags && extras.hiddenTags.length > 0) return extras.hiddenTags;
      return lecture ? DEFAULT_TAGS[uiTagLang] : [];
    }
    return extras.hiddenTags ?? (lecture ? DEFAULT_TAGS[uiTagLang] : []);
  }, [study, extras.hiddenTags, lecture, uiTagLang]);
  const defaultTags = useMemo(() => DEFAULT_TAGS[uiTagLang].filter((tag) => !hiddenTags.includes(tag)), [uiTagLang, hiddenTags]);
  const tags = useMemo(() => [...defaultTags, ...customTags], [defaultTags, customTags]);
  const tagsRef = useRef(tags);
  tagsRef.current = tags;

  const saveExtras = useCallback(
    (change: ProjectExtras | ((previous: ProjectExtras) => ProjectExtras)) => {
      const next = typeof change === "function" ? change(extrasRef.current) : change;
      extrasRef.current = next;
      setExtras(next);
      queueSave("extras", () => api.saveExtras(project.id, next));
    },
    [project.id, queueSave],
  );

  const changeDetails = useCallback(
    async (next: Project) => {
      if ((next.studyId ?? "") !== (detailsRef.current.studyId ?? "")) {
        // Leaving a study, the backend wrote the codes this interview uses and the study's pseudonym
        // rules into its extras; without taking them over here, the next save would write them away
        // again (and the export would show the names).
        try {
          const { codes, anonymize } = await api.loadExtras(project.id);
          saveExtras((current) => {
            const own = current.codes ?? [];
            return { ...current, codes: [...own, ...(codes ?? []).filter((c) => !own.some((x) => x.id === c.id))], anonymize: anonymize ?? [] };
          });
        } catch (e) {
          toast(errorMessage(e), "error");
        }
      }
      setDetails(next);
    },
    [project.id, saveExtras, toast],
  );

  const saveStudyTags = useCallback(
    (patch: Pick<StudyPatch, "customTags" | "hiddenTags">) => {
      const current = study && useApp.getState().studies.find((x) => x.id === study.id);
      if (!current) return;
      useApp.getState().putStudy({ ...current, ...patch });
      const tags = { customTags: current.customTags, hiddenTags: current.hiddenTags, ...patch };
      queueSave("tags:" + current.id, () => api.updateStudy(current.id, tags));
    },
    [study, queueSave],
  );

  const addAnnotationTag = useCallback(
    (tag: string) => {
      if (DEFAULT_TAGS[uiTagLang].includes(tag)) {
        const nextHidden = hiddenTags.filter((x) => x !== tag);
        if (study) {
          saveStudyTags({ hiddenTags: nextHidden });
          if (extras.hiddenTags?.includes(tag)) saveExtras({ ...extras, hiddenTags: extras.hiddenTags.filter((x) => x !== tag) });
        } else {
          saveExtras({ ...extras, hiddenTags: nextHidden });
        }
        return;
      }
      if (study) {
        saveStudyTags({ customTags: [...customTags, tag] });
      } else {
        saveExtras({ ...extras, customTags: [...extras.customTags, tag] });
      }
    },
    [uiTagLang, hiddenTags, study, saveStudyTags, extras, saveExtras, customTags],
  );

  const removeAnnotationTag = useCallback(
    (tag: string) => {
      if (study) {
        if (customTags.includes(tag)) {
          saveStudyTags({ customTags: customTags.filter((x) => x !== tag) });
          if (extras.customTags.includes(tag)) saveExtras({ ...extras, customTags: extras.customTags.filter((x) => x !== tag) });
        } else {
          saveStudyTags({ hiddenTags: [...new Set([...hiddenTags, tag])] });
        }
        return;
      }
      saveExtras(
        extras.customTags.includes(tag)
          ? { ...extras, customTags: extras.customTags.filter((x) => x !== tag) }
          : { ...extras, hiddenTags: [...new Set([...hiddenTags, tag])] },
      );
    },
    [study, customTags, saveStudyTags, extras, saveExtras, hiddenTags],
  );

  const restoreDefaultTags = useCallback(() => {
    if (study) {
      saveStudyTags({ hiddenTags: [] });
      if (extras.hiddenTags && extras.hiddenTags.length > 0) saveExtras({ ...extras, hiddenTags: [] });
    } else {
      saveExtras({ ...extras, hiddenTags: [] });
    }
  }, [study, saveStudyTags, extras, saveExtras]);

  const renameSpeaker = useCallback(
    (id: string, name: string) => {
      const old = speakersRef.current.find((s) => s.id === id)?.name ?? id;
      const next = speakersRef.current.map((s) => (s.id === id ? { ...s, name } : s));
      speakersRef.current = next;
      setSpeakers(next);
      const ed = editorRef.current;
      if (ed) {
        // Inline backchannels carry the name in their text (a name may hold a colon); text typed
        // right after one stays.
        const type = ed.state.schema.marks.timing;
        const edits: { from: number; to: number; text: string; attrs: TimingAttrs }[] = [];
        ed.state.doc.descendants((node, pos) => {
          const mark = node.marks.find((m) => m.type === type);
          if (node.isText && node.text && mark && mark.attrs.k === "b" && mark.attrs.sp === id) {
            const bracket = BRACKET_START.exec(node.text)?.[0];
            const said = bracket ? backchannelSaid(bracket, old) : null;
            if (bracket && said !== null) edits.push({ from: pos, to: pos + bracket.length, text: `[${name}: ${said}]`, attrs: mark.attrs as TimingAttrs });
          }
        });
        if (edits.length > 0) {
          let tr = ed.state.tr;
          for (const e of edits.reverse()) tr = tr.replaceWith(e.from, e.to, ed.state.schema.text(e.text, [type.create(e.attrs)]));
          ed.view.dispatch(tr.setMeta(SYSTEM, true).setMeta("addToHistory", false));
        }
      }
      turnViews.forEach((v) => v.refresh());
      scheduleSave();
    },
    [scheduleSave],
  );

  // Voice recognition (proof of concept): the interviewer suggested by voice, confirmed here.
  const interviewerLabel = useApp((s) => s.studies.find((x) => x.id === project.studyId)?.interviewerLabel) ?? "Interviewer";
  const naming = report?.voiceNaming ?? null;
  const [voiceDismissed, setVoiceDismissed] = useState(false);
  const acceptVoice = useCallback(() => {
    if (!naming) return;
    const target = speakersRef.current.find((s) => s.id === naming.speaker);
    if (!target) return;
    // Whoever carried the interviewer's name so far takes the suggested speaker's name: a swap.
    const label = interviewerLabel.trim().toLowerCase();
    const holder = speakersRef.current.find((s) => s.id !== target.id && s.name.trim().toLowerCase() === label);
    if (holder) renameSpeaker(holder.id, target.name);
    renameSpeaker(target.id, interviewerLabel);
  }, [naming, interviewerLabel, renameSpeaker]);

  const addSpeaker = useCallback(() => {
    const n = speakersRef.current.length + 1;
    let id = `S${n}`;
    while (speakersRef.current.some((s) => s.id === id)) id += "x";
    const next = [...speakersRef.current, { id, name: `${t("common.speaker")} ${n}` }];
    speakersRef.current = next;
    setSpeakers(next);
    scheduleSave();
    return id;
  }, [scheduleSave, t]);

  const setTurnSpeaker = useCallback((pos: number, id: string) => {
    const ed = editorRef.current;
    if (!ed) return;
    const node = ed.state.doc.nodeAt(pos);
    if (node?.type.name === "turn") ed.view.dispatch(ed.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, speaker: id }));
    setSpeakerMenu(null);
  }, []);

  // ---------------------------------------------------------------- words said by someone else
  // A short reply inside another speaker's paragraph ("ja, klopt") can be given to the right
  // speaker without starting a new paragraph: it becomes an inline "[Name: ja, klopt]", the same
  // as the backchannels the recogniser places itself. Selecting the whole paragraph changes the
  // paragraph's speaker instead.
  const contentRef = useRef<HTMLDivElement | null>(null);
  // `term`: the selection is short enough to be a name or term for the word list.
  const [saidByAt, setSaidByAt] = useState<{ x: number; y: number; term: string | null } | null>(null);
  const [saidByMenu, setSaidByMenu] = useState<{ x: number; y: number; exclude: string } | null>(null);
  useEffect(() => {
    if (!editor) return;
    const update = () => {
      const { state, view } = editor;
      const { from, to, empty } = state.selection;
      const box = contentRef.current;
      // Typed words count too (a "hm hm" added while listening): they have no audio of their own,
      // and assignWords gives them the time of the word before.
      if (empty || !box || !view.hasFocus() || state.doc.resolve(from).parent !== state.doc.resolve(to).parent || !state.doc.textBetween(from, to).trim()) {
        setSaidByAt(null);
        return;
      }
      const end = view.coordsAtPos(to);
      const r = box.getBoundingClientRect();
      const picked = state.doc
        .textBetween(from, to, " ")
        .trim()
        .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
      // Names (a capital), codes (a digit) and longer jargon; not "ja" or "wel".
      const termLike = /\p{Lu}|\p{N}/u.test(picked) || picked.length >= 6;
      const term = termLike && picked.length <= 40 && picked.split(/\s+/).length <= 4 ? picked : null;
      setSaidByAt({ x: Math.min(end.left - r.left, r.width - (term ? 320 : 150)), y: end.bottom - r.top + 6, term });
    };
    const hide = () => setSaidByAt(null);
    editor.on("selectionUpdate", update);
    editor.on("focus", update);
    editor.on("blur", hide);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("focus", update);
      editor.off("blur", hide);
    };
  }, [editor]);

  // A name or term the recogniser got wrong goes to the study's names and terms (or, outside a
  // study, the researcher's own word list), so the next transcription knows it.
  const addTerm = async (term: string) => {
    const { toast, putStudy, settings, updateSettings } = useApp.getState();
    const known = (list: string[]) => list.some((w) => w.toLocaleLowerCase() === term.toLocaleLowerCase());
    try {
      if (study) {
        if (!known(study.glossary)) putStudy(await api.updateStudy(study.id, { glossary: [...study.glossary, term] }));
        toast(t("editor.termAddedStudy", { term, study: study.name }), "ok");
      } else {
        if (!known(settings.glossary)) updateSettings({ glossary: [...settings.glossary, term] });
        toast(t("editor.termAdded", { term }), "ok");
      }
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const assignWords = useCallback(
    (id: string) => {
      setSaidByMenu(null);
      const ed = editorRef.current;
      if (!ed) return;
      const { state } = ed;
      if (state.selection.empty) return;
      let { from, to } = wholeWords(state.doc, state.selection.from, state.selection.to);
      const $from = state.doc.resolve(from);
      if ($from.parent !== state.doc.resolve(to).parent || $from.depth < 1) return;
      const turn = $from.node(1);
      const turnPos = $from.before(1);
      while (from < to && /\s/.test(state.doc.textBetween(from, from + 1))) from++;
      while (to > from && /\s/.test(state.doc.textBetween(to - 1, to))) to--;
      const picked = state.doc.textBetween(from, to, " ");
      if (!picked) return;
      if (picked === turn.textContent.trim()) {
        setTurnSpeaker(turnPos, id);
        return;
      }
      // More than one sentence is a turn of its own, not a reply in passing: the paragraph is
      // split around the selection, which goes to the chosen speaker; what comes before and
      // after it stays with the paragraph's own speaker.
      if (sentenceCount(picked) > 1) {
        const start = $from.start();
        const end = $from.end();
        const space = (a: number) => /\s/.test(state.doc.textBetween(a, a + 1));
        let tr = state.tr;
        let after = to;
        while (after < end && space(after)) after++;
        if (after < end) tr = tr.delete(to, after).split(to, 1, [{ type: turn.type, attrs: { ...turn.attrs } }]);
        let before = from;
        while (before > start && space(before - 1)) before--;
        if (before > start) tr = tr.delete(before, from).split(before, 1, [{ type: turn.type, attrs: { ...turn.attrs, speaker: id } }]);
        else tr = tr.setNodeMarkup(turnPos, undefined, { ...turn.attrs, speaker: id });
        ed.view.dispatch(tr.scrollIntoView());
        ed.view.focus();
        return;
      }
      const tr = replyInsertion(state, from, to, id, (x) => speakersRef.current.find((s) => s.id === x)?.name ?? x);
      if (!tr) return;
      ed.view.dispatch(tr);
      ed.view.focus();
    },
    [setTurnSpeaker],
  );


  // ---------------------------------------------------------------- quotes
  const addQuote = useCallback(() => {
    const ed = editorRef.current;
    if (!ed) return;
    let { state } = ed;
    // Whole words only: a quote that starts or ends halfway through a word is a slip.
    if (!state.selection.empty) {
      const r = wholeWords(state.doc, state.selection.from, state.selection.to);
      ed.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, r.from, r.to)));
      state = ed.state;
    }
    const { from, to } = state.selection;
    const text = state.doc.textBetween(from, to, " ").trim();
    const span = selectionSpan(state);
    if (!text || !span) {
      toast(t(text ? "editor.noTime" : "quotes.selectFirst"), "info");
      return;
    }
    const speaker = (state.doc.resolve(from).node(1)?.attrs.speaker as string | undefined) ?? "";
    const quote = { id: crypto.randomUUID(), text, s: span.s, e: span.e, speaker, note: "", createdAt: Date.now() };
    saveExtras((current) => {
      const next = { ...current, quotes: [...(current.quotes ?? []), quote].sort((a, b) => a.s - b.s) };
      return next;
    });
    toast(t("quotes.saved"), "ok");
  }, [saveExtras, toast, t]);

  // Opened from search or the quote list: go to that moment.
  useEffect(() => {
    if (at === undefined || !editor) return;
    const timer = window.setTimeout(() => {
      const ed = editorRef.current;
      if (!ed) return;
      if (audio) player.seek(at);
      const list = timedRanges(ed.state.doc);
      const i = rangeAt(list, at, 0);
      const r = list[i];
      if (r) {
        ed.view.dispatch(ed.state.tr.setSelection(TextSelection.create(ed.state.doc, r.from, r.to)).scrollIntoView());
        ed.view.focus();
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [at, audio, editor, player]);

  // ---------------------------------------------------------------- passages to listen to
  // Recognition found far fewer words than there was speech somewhere (see the pipeline's
  // sparse check). Said once, calmly, until the person has seen it; the Info panel keeps the list.
  const jumpTo = useCallback(
    (seconds: number) => {
      const ed = editorRef.current;
      if (!ed) return;
      if (audio) player.seek(seconds);
      const list = timedRanges(ed.state.doc);
      const r = list[rangeAt(list, seconds, 0)];
      if (r) {
        ed.view.dispatch(ed.state.tr.setSelection(TextSelection.create(ed.state.doc, r.from, r.to)).scrollIntoView());
        ed.view.focus();
      }
    },
    [audio, player],
  );
  /** Jump the editor view to `seconds` (works without audio too) and play from there when audio exists. */
  const jumpAndPlay = useCallback(
    (seconds: number) => {
      const ed = editorRef.current;
      if (ed) {
        const list = timedRanges(ed.state.doc);
        const r = list[rangeAt(list, seconds, 0)];
        if (r) {
          ed.view.dispatch(ed.state.tr.setSelection(TextSelection.create(ed.state.doc, r.from, r.to)).scrollIntoView());
          lastManualScroll.current = 0;
        }
      }
      if (audio) player.seek(seconds, true);
    },
    [audio, player],
  );
  const sparse = report?.sparse ?? [];
  const sparseKey = `pt.sparseSeen.${project.id}`;
  // Which passages were seen: a new transcription can have others.
  const sparseMark = sparse.map((s) => s.start.toFixed(1)).join(" ");
  const [sparseDismissed, setSparseDismissed] = useState(() => {
    try {
      return localStorage.getItem(sparseKey);
    } catch {
      return null;
    }
  });
  const sparseSeen = sparseDismissed === sparseMark;
  const dismissSparse = () => {
    setSparseDismissed(sparseMark);
    try {
      localStorage.setItem(sparseKey, sparseMark);
    } catch {
      // Remembering is a convenience only.
    }
  };

  // ---------------------------------------------------------------- checked up to here
  useEffect(() => {
    setHighlights({ reviewedUntil });
  }, [reviewedUntil, setHighlights, editor]);
  const reviewedPct = reviewedUntil ? Math.min(100, Math.round((reviewedUntil / Math.max(stats.lastEnd, 1)) * 100)) : 0;

  const markReviewed = useCallback(() => {
    const ed = editorRef.current;
    if (!ed) return;
    const { doc, selection } = ed.state;
    // The turn with the text cursor; if the editor is not in use, the turn being played.
    let index = doc.resolve(selection.from).index(0);
    if (!ed.isFocused && audio && player.snapshot.time > 0) {
      const time = player.snapshot.time;
      let matched = -1;
      doc.forEach((turn, _offset, i) => {
        const end = turnEnd(turn);
        if (end !== null && matched === -1 && end >= time) matched = i;
      });
      index = matched >= 0 ? matched : doc.childCount - 1;
    }
    const end = turnEnd(doc.child(Math.min(index, doc.childCount - 1)));
    if (end === null) return;
    let docLastEnd = 0;
    doc.forEach((turn) => {
      const e = turnEnd(turn);
      if (e !== null && e > docLastEnd) docLastEnd = e;
    });
    const finalEnd = docLastEnd || stats.lastEnd;
    setReviewedUntil(end);
    saveExtras((current) => {
      const next = { ...current, reviewedUntil: end };
      return next;
    });
    if (end >= finalEnd - 0.05 && detailsRef.current.review === "todo") {
      toast(t("editor.reviewedDone"), "ok", {
        label: t("editor.markChecked"),
        run: () => void api.updateProject(project.id, { review: "checked" }).then(setDetails, (e) => toast(errorMessage(e), "error")),
      });
    }
  }, [audio, player, project.id, stats.lastEnd, toast, t, saveExtras]);

  // Study rules are saved after a short pause, since they are typed character by character.
  const saveStudyRules = useCallback(
    (rules: AnonymizeRule[]) => {
      const studyId = detailsRef.current.studyId;
      if (!studyId) return;
      const current = useApp.getState().studies.find((x) => x.id === studyId);
      if (current) useApp.getState().putStudy({ ...current, pseudonyms: rules });
      queueSave("rules:" + studyId, () => api.updateStudy(studyId, { pseudonyms: rules }), true);
    },
    [queueSave],
  );

  // ---------------------------------------------------------------- a transcript without audio
  /** Link a recording to an imported transcript: transcribe it, then give the words its times. */
  const linkAudio = useCallback(async () => {
    const [path] = await pickAudioFiles(false);
    if (!path) return;
    try {
      if (!(await flush())) return;
      const current = fromDoc(editorRef.current!.state.doc, transcript, speakersRef.current);
      await api.saveManual(project.id, { transcript: current, pending: true });
      useApp.getState().queueImports(project.id, [path]);
      go({ name: "setup", id: project.id });
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }, [flush, transcript, project.id, go, toast]);

  // ---------------------------------------------------------------- a corrected version
  // The text exported, corrected elsewhere (Word) and read back in: it takes the place of the
  // current text, which is kept aside until the next corrected version, so this can be undone.
  const [corrected, setCorrected] = useState<Transcript | null>(null);
  const [canUndoImport, setCanUndoImport] = useState(false);
  // From the menu the kept text may be hours old: putting it back loses every edit since, so ask first.
  const [askUndoImport, setAskUndoImport] = useState(false);
  useEffect(() => {
    api.hasBeforeImport(project.id).then(setCanUndoImport, () => setCanUndoImport(false));
  }, [project.id]);
  const openCorrected = useCallback(async () => {
    if (!(await flush())) return;
    setCorrected(fromDoc(editorRef.current!.state.doc, transcript, speakersRef.current));
  }, [flush, transcript]);
  const applyCorrected = useCallback(
    async (result: Resync) => {
      if (!(await flush())) return;
      await api.saveBeforeImport(project.id);
      await api.saveTranscript(project.id, result.transcript);
      // The corrected text is the researcher's own: transcribing again links it again instead of replacing it.
      await api.saveManual(project.id, { transcript: result.transcript, pending: false });
      go({ name: "editor", id: project.id, reload: Date.now() });
      toast(t("corrected.done", { turns: result.turns }), "ok", {
        label: t("corrected.undo"),
        run: () => void undoCorrected(),
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [flush, project.id, go, toast, t],
  );
  const undoCorrected = async () => {
    const { go: goTo, toast: say } = useApp.getState();
    try {
      // Typed a moment ago in the corrected text: saved first, or it would be written over the text put back.
      if (await withEditorSaved(() => api.undoImport(project.id))) {
        goTo({ name: "editor", id: project.id, reload: Date.now() });
        say(translate(useApp.getState().settings.uiLanguage, "corrected.undone"), "ok");
      }
    } catch (e) {
      say(errorMessage(e), "error");
    }
  };

  // ---------------------------------------------------------------- coding
  // The codebook is the study's when the interview is in one, else the interview's own.
  const codebook = useMemo(() => (study ? (study.codes ?? []) : (extras.codes ?? [])), [study, extras.codes]);
  // What exports and packages show besides the text, for the pseudonymisation check (the speakers'
  // names come with the transcript).
  const checkOutside = useMemo<OutsideText[]>(
    () => [
      { text: details.name, where: t("check.inTitle") },
      { text: details.interviewer ?? "", where: t("check.inInterviewer") },
      { text: details.notes ?? "", where: t("check.inNotes") },
      ...(details.tags ?? []).map((tag) => ({ text: tag, where: t("check.inTags") })),
      // A quote keeps the words it was saved with, also when they were changed in the transcript since.
      ...(extras.quotes ?? []).flatMap((q) => [
        { text: q.text ?? "", where: t("check.inQuoteText") },
        { text: q.note ?? "", where: t("check.inQuotes") },
      ]),
      ...(extras.codings ?? []).map((c) => ({ text: c.memo ?? "", where: t("check.inMemos") })),
      ...codebook.flatMap((c) => [
        { text: c.name, where: t("check.inCodebook") },
        { text: c.description ?? "", where: t("check.inCodebook") },
        { text: c.memo ?? "", where: t("check.inCodebook") },
      ]),
    ],
    [details, extras.quotes, extras.codings, codebook, t],
  );
  const codebookRef = useRef(codebook);
  codebookRef.current = codebook;
  // Opened from the library's "Code with a language model": the dialog opens with the editor.
  const [modelOpen, setModelOpen] = useState(!!openModel);
  // What was shared with a language model stays within reach when it is switched off again.
  const [modelLogOpen, setModelLogOpen] = useState(false);
  // Coding by hand is the default; the ways to use a language model show once it was chosen.
  const [allowingModel, setAllowingModel] = useState(false);
  const [allowedHere, setAllowedHere] = useState(false);
  const modelOn = modelOffered(study, extras) || (!study && allowedHere);
  // The other interviews' pseudonymisation rules, for the study's codebook and context in a
  // language model package (as the study's exports use them); loaded when the dialog opens.
  const [otherRules, setOtherRules] = useState<AnonymizeRule[] | null>(null);
  useEffect(() => {
    if (!modelOpen) return;
    if (!study) return setOtherRules([]);
    let alive = true;
    setOtherRules(null);
    api
      .listProjects()
      .then((list) => Promise.all(list.filter((p) => p.studyId === study.id && p.id !== project.id).map((p) => api.loadExtras(p.id).then((e) => e.anonymize ?? []))))
      .then(
        (all) => alive && setOtherRules(all.flat()),
        (error) => {
          if (!alive) return;
          setModelOpen(false);
          toast(errorMessage(error), "error");
        },
      );
    return () => {
      alive = false;
    };
  }, [modelOpen, study, project.id, toast]);
  const [showCodes, setShowCodes] = useState(true);
  // With more than one coder: whose coding is shown ("" = everyone's).
  const [viewCoder, setViewCoder] = useState("");
  const meName = settings.coderName || t("coding.me");
  const activeCodings = useMemo(() => {
    const ids = new Set(codebook.map((c) => c.id));
    return (extras.codings ?? []).filter((c) => ids.has(c.code));
  }, [extras.codings, codebook]);
  const codersHere = useMemo(() => codersIn(activeCodings, meName), [activeCodings, meName]);
  useEffect(() => {
    if (viewCoder && !codersHere.includes(viewCoder)) setViewCoder("");
  }, [viewCoder, codersHere]);
  // Layers hidden from view (a language model round by its id, the own coding as "own"): only
  // while this interview is open, nothing is removed.
  const [hiddenLayers, setHiddenLayers] = useState<Set<string>>(() => new Set());
  const visibleCodings = useMemo(
    () => activeCodings.filter((c) => (!viewCoder || coderOf(c, meName) === viewCoder) && !hiddenLayers.has(c.round || "own")),
    [activeCodings, viewCoder, meName, hiddenLayers],
  );

  const saveStudyCodes = useCallback(
    (codes: Code[]) => {
      const current = study && useApp.getState().studies.find((x) => x.id === study.id);
      if (!current) return;
      useApp.getState().putStudy({ ...current, codes });
      queueSave("codes:" + current.id, () => api.updateStudy(current.id, { codes }));
    },
    [study, queueSave],
  );
  /** Save a change to the codebook, codings, proposals or packages where each belongs. */
  const commitCoding = useCallback(
    (change: {
      codes?: Code[];
      codings?: Coding[];
      proposals?: Proposal[];
      rounds?: Round[];
      modelLog?: ModelLogEntry[];
      log?: Omit<ModelLogEntry, "id" | "at"> | Omit<ModelLogEntry, "id" | "at">[];
    }) => {
      const { codes, log, ...rest } = change;
      if (codes && study) saveStudyCodes(codes);
      saveExtras((current) => {
        const entries = log ? [log].flat() : [];
        const next = { ...current, ...rest, ...(codes && !study ? { codes } : {}), ...(entries.length ? { modelLog: entries.reduce((l, e) => appendLog(l, e), current.modelLog ?? []) } : {}) };
        return next;
      });
    },
    [study, saveStudyCodes, saveExtras],
  );
  // Subcodes made before their colour followed the main code get its hue (once, when opened).
  useEffect(() => {
    const fixed = harmonizeColors(codebook);
    if (fixed) commitCoding({ codes: fixed });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [study?.id, project.id]);
  // Rounds "kept" in the first test build of layers go back into their layer (once).
  useEffect(() => {
    const current = extrasRef.current;
    const fixed = restoreKeptRounds(current.codings ?? [], current.rounds ?? [], current.modelLog ?? []);
    if (fixed) commitCoding({ codings: fixed.codings, modelLog: fixed.log });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);
  // An interview coded before it joined a study: its own codes move into the study's codebook.
  useEffect(() => {
    if (!study || !(extras.codes?.length ?? 0)) return;
    const merged = adoptCodes(extras.codes ?? [], study.codes ?? [], extras.codings ?? [], extras.proposals ?? []);
    if (merged.codes.length > MAX_CODES) {
      toast(t("coding.full", { n: MAX_CODES }), "error");
      return;
    }
    saveStudyCodes(merged.codes);
    saveExtras({ ...extras, codes: [], codings: merged.codings, proposals: merged.proposals });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [study?.id]);

  const addCode = useCallback(
    (raw: string) => {
      // Typing "Main / Sub" creates a subcode (and its main code when there is none); a code with
      // that label already is the one used.
      if (!raw.trim()) return undefined;
      const got = addByName(codebook, raw);
      if (!got || got.existing) {
        toast(t("coding.exists", { name: got ? codeLabel(got.code, codebook) : raw.trim() }), "info");
        return got?.code;
      }
      if (study && got.codes.length > MAX_CODES) {
        toast(t("coding.full", { n: MAX_CODES }), "error");
        return undefined;
      }
      commitCoding({ codes: got.codes });
      return got.code;
    },
    [codebook, commitCoding, study, toast, t],
  );
  const changeCode = useCallback(
    (code: Code) => {
      const prev = codebook.find((c) => c.id === code.id);
      // Only a new name or place is checked: a description edit of an older pair of names still saves.
      const elsewhere = !prev || normalizeName(prev.name) !== normalizeName(code.name) || (prev.parent || undefined) !== (code.parent || undefined);
      if (elsewhere && nameTaken(codebook, code.name, code.parent || undefined, code.id)) {
        toast(t("coding.exists", { name: code.name }), "info");
        return false;
      }
      commitCoding({ codes: updateCode(codebook, code) });
      return true;
    },
    [codebook, commitCoding, toast, t],
  );
  const deleteCode = useCallback(
    (id: string) => {
      if (study) {
        const code = codebook.find((c) => c.id === id);
        if (code) void deleteStudyCode(study, code, t);
        return;
      }
      commitCoding({
        // Its subcodes become main codes.
        codes: withoutCode(codebook, id),
        codings: (extrasRef.current.codings ?? []).filter((c) => c.code !== id),
        proposals: (extrasRef.current.proposals ?? []).filter((p) => p.code !== id),
      });
    },
    [codebook, commitCoding, study, t],
  );
  /** Merge codes: the codebook, this interview, and in a study every other interview; undone from the toast. */
  const mergeCodes = useCallback(
    async (sources: string[], target: string, name: string) => {
      if (study) {
        try {
          await mergeStudyCodes(study, sources, target, name, t, settingsRef.current.uiLanguage);
        } catch (e) {
          toast(errorMessage(e), "error");
        }
        return;
      }
      const beforeCodes = codebook;
      const beforeHere = { codings: extrasRef.current.codings ?? [], proposals: extrasRef.current.proposals ?? [] };
      const names = sources.filter((id) => id !== target).map((id) => codebook.find((c) => c.id === id)?.name ?? "");
      const next = mergeCodebook(codebook, sources, target, { name, note: mergeNote(t, settingsRef.current.uiLanguage, names) });
      const gone = new Set(sources.filter((id) => id !== target));
      const movedHere = beforeHere.codings.filter((c) => gone.has(c.code)).length;
      const merged = { codes: next, codings: mergeCodings(beforeHere.codings, sources, target), proposals: mergeProposals(beforeHere.proposals, sources, target) };
      commitCoding(merged);
      toastMerged(t, movedHere, next.find((c) => c.id === target)?.name ?? "", async () => {
        // As in a study: coding done since the merge is never overwritten.
        await flush();
        if (!sameCoding(merged, await api.loadExtras(project.id))) throw new Error("Coding changed. Reopen the study and try again.");
        commitCoding({ codes: beforeCodes, codings: beforeHere.codings, proposals: beforeHere.proposals });
      });
    },
    [codebook, commitCoding, flush, project.id, study, t, toast],
  );
  // The first time someone codes without a coder's name: ask once (it can be skipped).
  const [askCoder, setAskCoder] = useState<Code | null>(null);
  // The code list next to selected words (Codes panel).
  const [picker, setPicker] = useState<{ x: number; y: number } | null>(null);
  const applyCode = useCallback(
    (code: Code, name?: string) => {
      const ed = editorRef.current;
      if (!ed) return;
      if (name === undefined && !settingsRef.current.coderName && safeGetItem("pt.coderAsked") !== "1") {
        setAskCoder(code);
        return;
      }
      let { state } = ed;
      if (!state.selection.empty) {
        const r = wholeWords(state.doc, state.selection.from, state.selection.to);
        ed.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, r.from, r.to)));
        state = ed.state;
      }
      const span = state.selection.empty ? null : selectionSpan(state);
      if (!span) {
        toast(t(state.selection.empty ? "coding.selectFirst" : "editor.noTime"), "info");
        return;
      }
      const codings = extrasRef.current.codings ?? [];
      const me = settingsRef.current.coderName || t("coding.me");
      if (codings.some((c) => c.code === code.id && coderOf(c, me) === me && Math.abs(c.s - span.s) < 0.05 && Math.abs(c.e - span.e) < 0.05)) {
        toast(t("coding.already", { name: code.name }), "info");
        return;
      }
      const speaker = (state.doc.resolve(state.selection.from).node(1)?.attrs.speaker as string | undefined) ?? "";
      const coder = (name ?? settingsRef.current.coderName) || undefined;
      const coding: Coding = { id: crypto.randomUUID(), code: code.id, s: span.s, e: span.e, speaker, memo: "", createdAt: Date.now(), ...(coder ? { coder } : {}) };
      commitCoding({ codings: [...codings, coding].sort((a, b) => a.s - b.s) });
      toast(t("coding.applied", { name: code.name }), "ok");
    },
    [commitCoding, toast, t],
  );
  const decideProposals = useCallback(
    (ids: string[], accept: boolean) => {
      const current = extrasRef.current;
      const proposals = current.proposals ?? [];
      const chosen = new Set(ids);
      // One log entry per round (Accept all can decide proposals of more than one round).
      const log = decisionLog(accept ? "accepted" : "rejected", proposals, chosen);
      if (!accept) {
        commitCoding({ proposals: proposals.filter((p) => !chosen.has(p.id)), log });
        if (ids.length > 1) toast(t("coding.rejected", { n: ids.length }), "ok");
        return;
      }
      const coder = settingsRef.current.coderName.trim() || undefined;
      const next = acceptProposals(chosen, { codes: codebook, codings: current.codings ?? [], proposals }, coder);
      // More codes than a study keeps: the last ones would be gone, and their passages with them.
      if (study && next.codes.length > MAX_CODES) {
        toast(t("coding.full", { n: MAX_CODES }), "error");
        return;
      }
      // Remember which codes each round made, so undoing the round can take them away again.
      const rounds = next.created.length
        ? (current.rounds ?? []).map((r) => {
            const made = next.created.filter((c) => c.round === r.id).map((c) => c.code);
            return made.length ? { ...r, createdCodes: [...(r.createdCodes ?? []), ...made] } : r;
          })
        : undefined;
      commitCoding({
        ...(next.codes.length !== codebook.length ? { codes: next.codes } : {}),
        codings: next.codings,
        proposals: next.proposals,
        ...(rounds ? { rounds } : {}),
        log,
      });
      if (ids.length > 1) toast(t("coding.accepted", { n: ids.length }), "ok");
    },
    [codebook, commitCoding, study, toast, t],
  );
  /**
   * Of these codes, the ones the study's other interviews use (codings or proposals). Empty
   * outside a study; null when an interview could not be read, so nothing is removed.
   */
  const codesUsedElsewhere = useCallback(
    async (ids: string[]): Promise<Set<string> | null> => {
      const studyId = detailsRef.current.studyId;
      if (!studyId || ids.length === 0) return new Set();
      try {
        const want = new Set(ids);
        const others = (await api.listProjects()).filter((p) => p.studyId === studyId && p.id !== project.id);
        const used = new Set<string>();
        for (const ex of await Promise.all(others.map((p) => api.loadExtras(p.id)))) {
          for (const c of ex.codings ?? []) if (want.has(c.code)) used.add(c.code);
          for (const p of ex.proposals ?? []) if (want.has(p.code)) used.add(p.code);
        }
        return used;
      } catch {
        return null;
      }
    },
    [project.id],
  );
  /** Keep a round's codings as the researcher's own, or undo the round. */
  const decideLayer = useCallback(
    async (round: string, keep: boolean) => {
      const current = extrasRef.current;
      const codings = current.codings ?? [];
      const count = codings.filter((c) => c.round === round).length;
      if (keep) {
        commitCoding({ codings: keepRound(round, codings), log: { kind: "merged", round, n: count } });
        toast(t("coding.layerKept", { n: count }), "ok");
        return;
      }
      const made = (current.rounds ?? []).find((r) => r.id === round)?.createdCodes ?? [];
      // Inside a study the codebook is shared: a code the round made stays if another interview uses it.
      const usedElsewhere = await codesUsedElsewhere(made);
      const latest = extrasRef.current;
      const next = undoRound(round, { codes: codebookRef.current, codings: latest.codings ?? [], proposals: latest.proposals ?? [] }, made, usedElsewhere);
      const detail = t(usedElsewhere ? "coding.layerUndone" : "coding.layerUndoneStudy", { n: next.removed, p: next.withdrawn, c: next.codesRemoved });
      commitCoding({
        ...(next.codes.length !== codebookRef.current.length ? { codes: next.codes } : {}),
        codings: next.codings,
        proposals: next.proposals,
        log: { kind: "undone", round, n: next.removed, detail },
      });
      toast(detail, "ok");
    },
    [codesUsedElsewhere, commitCoding, toast, t],
  );
  // The coded passages (and, with the panel open, the proposals) drawn in the text.
  const drawn = useMemo(() => {
    const byId = new Map(codebook.map((c) => [c.id, c]));
    const spans: DrawnSpan[] = [];
    for (const c of visibleCodings) {
      const code = byId.get(c.code);
      if (code) spans.push({ id: c.id, s: c.s, e: c.e, color: codeColor(code), label: code.name, path: codeLabel(code, codebook), code: code.id, round: c.round, coder: c.coder });
    }
    if (panel === "codes") {
      const fresh = proposalColors(codebook, extras.proposals ?? []);
      for (const p of extras.proposals ?? []) {
        const code = p.code ? byId.get(p.code) : undefined;
        const color = code ? codeColor(code) : p.newCode ? codeColor({ color: fresh.get(normalizeName(p.newCode)) ?? 0 }) : "var(--muted)";
        const label = code?.name ?? p.newCode ?? "";
        spans.push({ id: p.id, s: p.s, e: p.e, color, label, path: code ? codeLabel(code, codebook) : label, proposed: true });
      }
    }
    return spans;
  }, [visibleCodings, extras.proposals, codebook, panel]);
  const drawnRef = useRef(drawn);
  drawnRef.current = drawn;
  // The passages at the text cursor, drawn stronger and marked in the Codes panel.
  const [cursorSpans, setCursorSpans] = useState<string[]>([]);
  // A passage clicked in the text: its code (or waiting proposal) opens and scrolls into view.
  const [codeFocus, setCodeFocus] = useState<({ kind: "coding"; code: string; id: string } | { kind: "proposal"; id: string }) & { n: number } | null>(null);
  useEffect(() => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return;
    const spans: CodedSpan[] = drawn.map(({ id, s, e, color, label, proposed }) => ({ id, s, e, color, label, proposed }));
    ed.view.dispatch(ed.state.tr.setMeta(codingKey, { on: showCodes, spans, active: panel === "codes" ? cursorSpans : [] }).setMeta("addToHistory", false));
  }, [editor, drawn, showCodes, panel, cursorSpans]);
  const panelRef = useRef(panel);
  panelRef.current = panel;
  useEffect(() => {
    if (!editor) return;
    const update = () => {
      const { selection, doc } = editor.state;
      const at = panelRef.current === "codes" && selection.empty ? timeAt(doc, selection.from) : null;
      const ids = at === null ? [] : spansAt(drawnRef.current, at).map((x) => x.id);
      setCursorSpans((prev) => (prev.join() === ids.join() ? prev : ids));
    };
    editor.on("selectionUpdate", update);
    return () => {
      editor.off("selectionUpdate", update);
    };
  }, [editor]);
  useEffect(() => {
    if (panel !== "codes") setCursorSpans([]);
  }, [panel]);
  /**
   * After a click in the text: with the Codes panel open, the code (or waiting proposal) of the
   * passage there opens and scrolls into view. Where several lie on the text, each further click
   * cycles to the next one.
   */
  const cycleRef = useRef({ key: "", i: 0 });
  const focusCodeAtCursor = useCallback(() => {
    const ed = editorRef.current;
    if (!ed || panelRef.current !== "codes" || !ed.state.selection.empty) return;
    const at = timeAt(ed.state.doc, ed.state.selection.from);
    if (at === null) return;
    // Shortest passage first: with overlapping codings or proposals, the one clicked most precisely.
    const hits = spansAt(drawnRef.current, at)
      .filter((x) => x.proposed || x.code)
      .sort((a, b) => a.e - a.s - (b.e - b.s) || a.s - b.s || Number(!!a.proposed) - Number(!!b.proposed));
    if (!hits.length) {
      cycleRef.current = { key: "", i: 0 };
      return;
    }
    const key = hits.map((x) => x.id).join();
    const i = cycleRef.current.key === key ? (cycleRef.current.i + 1) % hits.length : 0;
    cycleRef.current = { key, i };
    const hit = hits[i];
    setCodeFocus(hit.proposed ? { kind: "proposal", id: hit.id, n: Date.now() } : { kind: "coding", code: hit.code!, id: hit.id, n: Date.now() });
  }, []);
  // The codes of the passage under the mouse, as a label next to it.
  const [codeHover, setCodeHover] = useState<{ x: number; y: number; w: number; items: DrawnSpan[] } | null>(null);
  const hoverKey = useRef("");
  const onTextHover = useCallback(
    (e: React.MouseEvent) => {
      const ed = editorRef.current;
      const box = contentRef.current;
      const el = (e.target as HTMLElement).closest?.(".coded");
      if (!ed || !box || !el || !showCodes || e.buttons !== 0) {
        if (hoverKey.current) {
          hoverKey.current = "";
          setCodeHover(null);
        }
        return;
      }
      const hit = ed.view.posAtCoords({ left: e.clientX, top: e.clientY });
      const at = hit ? timeAt(ed.state.doc, hit.pos) : null;
      const items = at === null ? [] : spansAt(drawnRef.current, at);
      const key = items.map((x) => x.id).join();
      if (key === hoverKey.current) return;
      hoverKey.current = key;
      if (!items.length) return setCodeHover(null);
      const r = box.getBoundingClientRect();
      const word = el.getBoundingClientRect();
      // As wide as the names need (up to 28rem), moved left near the edge rather than cut off.
      const x = Math.max(8, Math.min(e.clientX - r.left, r.width - 340));
      setCodeHover({ x, y: word.bottom - r.top + 6, w: Math.min(448, r.width - x - 8), items: [...items].sort((a, b) => Number(!!a.proposed) - Number(!!b.proposed)) });
    },
    [showCodes],
  );
  // The words with their times, to show the text of a passage (rebuilt as the text changes).
  const words = useMemo(
    () => (panel === "codes" && editorRef.current ? wordIndex(editorRef.current.state.doc) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [panel, stats, editor],
  );

  // ---------------------------------------------------------------- pseudonymisation check
  const [check, setCheck] = useState<CheckSession | null>(null);
  const keepTerms = useMemo(() => [...(extras.keepTerms ?? []), ...(study?.keepTerms ?? [])], [extras.keepTerms, study]);
  const addRule = useCallback(
    (rule: AnonymizeRule, studyWide: boolean) => {
      if (studyWide && study) saveStudyRules([...studyRules, rule]);
      else saveExtras({ ...extras, anonymize: [...extras.anonymize, rule] });
    },
    [study, studyRules, saveStudyRules, extras, saveExtras],
  );
  const keepTerm = useCallback(
    (term: string, studyWide: boolean) => {
      if (studyWide && study) {
        const list = [...study.keepTerms, term];
        useApp.getState().putStudy({ ...study, keepTerms: list });
        queueSave("terms:" + study.id, () => api.updateStudy(study.id, { keepTerms: list }));
      } else {
        saveExtras({ ...extras, keepTerms: [...(extras.keepTerms ?? []), term] });
      }
    },
    [study, extras, saveExtras, queueSave],
  );
  /** Play from just before the occurrence the check (or the panel's arrows) highlighted. */
  const listenAtHighlight = useCallback(() => {
    const ed = editorRef.current;
    const cur = ed ? pseudonymKey.getState(ed.state)?.current : null;
    const timing = ed && cur ? timingAt(ed.state, cur.from) : null;
    if (timing) player.seek(Math.max(0, timing.s - 1.5), true);
  }, [player]);

  // ---------------------------------------------------------------- quote export
  const [exportTab, setExportTab] = useState<ExportTab>("transcript");
  const buildQuoteExport = useCallback(
    async (pseudo: boolean): Promise<QuoteExportItem[]> => {
      const rules = pseudo ? previewRules : [];
      // A note can name someone from another interview of the study: those rules too.
      const noteRules = pseudo && study && extras.quotes?.some((q) => q.note) ? mergeRules(rules, await loadStudyRules(study)) : rules;
      const nameOf = (id: string) => speakersRef.current.find((s) => s.id === id)?.name ?? id;
      const ed = editorRef.current;
      const current = ed ? fromDoc(ed.state.doc, transcript, speakersRef.current) : transcript;
      return [...(extras.quotes ?? [])]
        .sort((a, b) => a.s - b.s)
        .map((q) => ({
          projectId: project.id,
          s: q.s,
          e: q.e,
          spans: pseudonymSpans(current, previewRules, q.s - 2, q.e + 2),
          noAudio: !hasAudio(project),
          line: {
            text: pseudonymisedPassage(current, q.s, q.e, q.text, rules),
            participant: quoteParticipant(details, study, nameOf(q.speaker), rules),
            interview: anonymizeText(details.name, rules),
            time: formatClock(q.s + recordingOffset(details)),
            note: anonymizeText(q.note, noteRules),
          },
        }));
    },
    [extras.quotes, previewRules, project.id, details, study, transcript],
  );
  const quoteSource = useMemo(
    () => ({
      name: (pseudo: boolean) => (pseudo ? anonymizeText(details.name, previewRules) : details.name),
      count: extras.quotes?.length ?? 0,
      hasPseudonyms: previewRules.length > 0,
      hasAudio: audio,
      build: buildQuoteExport,
      startFolder: () => sourceFolderOf(project),
    }),
    [details.name, extras.quotes, previewRules, audio, buildQuoteExport, project],
  );

  // ---------------------------------------------------------------- keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inField = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
      const mod = e.ctrlKey || e.metaKey;
      const done = () => {
        e.preventDefault();
        e.stopPropagation();
      };
      const overlay = () => document.querySelector("[role=dialog],[role=menu],[role=listbox],[data-popup]");
      if (overlay()) return;
      // Keys chosen in Settings (for example a foot pedal) work everywhere except in dialogs.
      const combo = isModifierOnly(e) ? "" : keyCombo(e);
      const keys = settingsRef.current;
      if (audio && combo && combo === keys.keyPlayPause) {
        done();
        player.toggle();
        return;
      }
      if (audio && combo && combo === keys.keyBack) {
        done();
        player.skip(-3);
        return;
      }
      if (audio && combo && combo === keys.keyForward) {
        done();
        player.skip(3);
        return;
      }
      // Text selected in the transcript stays visible after a button was pressed (play, 5 s back,
      // repeat selection), but the key then goes to that button. Backspace/Delete still remove
      // the selection the person sees, and the cursor goes back into the text.
      if ((e.key === "Backspace" || e.key === "Delete") && !mod && !e.altKey && !inField) {
        const ed = editorRef.current;
        const dom = ed?.view.dom;
        const shown = window.getSelection();
        if (ed && dom && !dom.contains(target) && !ed.state.selection.empty && shown && !shown.isCollapsed && dom.contains(shown.anchorNode)) {
          done();
          ed.chain().focus().deleteSelection().run();
          return;
        }
      }
      if (mod && !e.shiftKey && (e.key.toLowerCase() === "f" || e.key.toLowerCase() === "h")) {
        done();
        setSearch((s) => ({ open: true, focus: s.focus + 1 }));
        return;
      }
      if (mod && !e.shiftKey && e.key.toLowerCase() === "u" && !inField) {
        done();
        addQuote();
        return;
      }
      if (mod && e.shiftKey && e.key === "Enter" && !inField) {
        done();
        markReviewed();
        return;
      }
      // By the key's place, so Ctrl+1 … Ctrl+9 also work on AZERTY.
      const digit = mod && !e.altKey && !e.shiftKey ? digitKey(e) : 0;
      const fnTag = !mod && !e.altKey && !e.shiftKey && /^F[1-6]$/.test(e.key);
      const arrow = audio && !inField ? altArrowAction(e, !!editorRef.current?.view.dom.contains(target)) : null;
      if (audio && e.key === "Escape" && !inField) {
        done();
        player.toggle();
      } else if (audio && mod && e.code === "Space") {
        done();
        player.toggle();
      } else if (arrow === "back" || arrow === "forward") {
        done();
        player.skip(arrow === "back" ? -3 : 3);
      } else if (arrow === "slower" || arrow === "faster") {
        done();
        player.setRate(player.snapshot.rate + (arrow === "slower" ? -0.1 : 0.1));
      } else if (!mod && !e.altKey && e.key === "F8") {
        done();
        jumpDoubt(e.shiftKey ? -1 : 1);
      } else if (mod && !e.altKey && e.key === "Enter" && !inField) {
        done();
        confirmWord();
      } else if (audio && mod && !e.altKey && e.key.toLowerCase() === "l" && !inField) {
        done();
        toggleLoop();
      } else if (!inField && (digit > 0 || fnTag)) {
        const index = (digit || Number(e.key.slice(1))) - 1;
        const tag = tagsRef.current[index];
        if (tag) {
          done();
          insertTag(tag);
        }
      } else if (mod && !e.altKey && e.key.toLowerCase() === "s") {
        done();
        void flush();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [audio, player, jumpDoubt, confirmWord, toggleLoop, insertTag, flush, markReviewed, addQuote]);

  // ---------------------------------------------------------------- render
  const getTranscript = useCallback(() => fromDoc(editorRef.current!.state.doc, transcript, speakersRef.current), [transcript]);

  const panels: { id: PanelId; label: string; icon: React.ReactNode }[] = [
    { id: "speakers", label: t("editor.speakers"), icon: <Users className="size-4" /> },
    { id: "tags", label: t("editor.tags"), icon: <Tags className="size-4" /> },
    { id: "anonymize", label: t("editor.anonymize"), icon: <ShieldCheck className="size-4" /> },
    { id: "quotes", label: t("quotes.title"), icon: <QuoteIcon className="size-4" /> },
    { id: "codes", label: t("coding.title"), icon: <Highlighter className="size-4" /> },
    { id: "details", label: t("interview.title"), icon: <ClipboardList className="size-4" /> },
    { id: "info", label: t("editor.info"), icon: <Info className="size-4" /> },
  ];

  return (
    <Frame
      title={
        <EditableTitle
          value={details.name}
          onSave={(name) => void api.updateProject(project.id, { name }).then(setDetails, (e) => toast(errorMessage(e), "error"))}
        />
      }
      subtitle={<SaveStatus state={saveState} at={savedAt} retry={() => void flush()} />}
      onBack={() => go({ name: "home" })}
      bodyClassName="flex min-h-0 flex-1 flex-col"
      actions={
        <>
          <OfflineBadge />
          <IconButton label={t("help.title")} onClick={() => go({ name: "help", topic: "check-editor" })}>
            <CircleHelp className="size-[18px]" />
          </IconButton>
          <IconButton label={t("common.settings")} onClick={() => go({ name: "settings" })}>
            <SettingsIcon className="size-[18px]" />
          </IconButton>
          <Menu
            trigger={
              <IconButton label={t("home.more")}>
                <MoreHorizontal className="size-[18px]" />
              </IconButton>
            }
          >
            <MenuItem icon={<RotateCcw />} disabled={!project.hasRecordings} onSelect={() => go({ name: "setup", id: project.id })}>
              {t(project.hasRecordings ? "editor.retranscribe" : "editor.retranscribeNoRecordings")}
            </MenuItem>
            {modelOn && (
              <MenuItem icon={<Sparkles />} onSelect={() => void flush().then((ok) => ok && setModelOpen(true))}>
                {t("coding.withModel")}
              </MenuItem>
            )}
            <MenuItem icon={<FileInput />} onSelect={() => void openCorrected()}>
              {t("corrected.menu")}
            </MenuItem>
            {canUndoImport && (
              <MenuItem icon={<History />} onSelect={() => void flush().then((ok) => ok && setAskUndoImport(true))}>
                {t("corrected.undoMenu")}
              </MenuItem>
            )}
            <MenuItem icon={<Share2 />} onSelect={() => void flush().then((ok) => { if (ok) void exportShare(t, { project }); })}>
              {t("share.export")}
            </MenuItem>
          </Menu>
          <Button variant="primary" icon={<Download className="size-4" />} onClick={() => void flush().then((ok) => {
            if (!ok) return;
              setExportTab("transcript");
              setExportOpen(true);
            })}>
            {t("editor.export")}
          </Button>
        </>
      }
    >
      {/* Tool row */}
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-line bg-surface px-3">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {tags.slice(0, 9).map((tag, i) => (
            <Tooltip key={tag} label={t("editor.scTag")} shortcut={`${MOD}+${i + 1}`}>
              <button
                onMouseDown={(e) => e.preventDefault()}
                onPointerDown={(e) => tagDrag.start(tag, e)}
                onClick={() => !tagDrag.wasDrag() && insertTag(tag)}
                className="h-7 shrink-0 cursor-grab rounded-md bg-tag-soft px-2 text-xs font-medium text-tag italic hover:brightness-95"
              >
                {tag}
              </button>
            </Tooltip>
          ))}
        </div>
        <div className="mx-1 h-5 w-px shrink-0 bg-line" />
        {audio && (
          <IconButton label={t("editor.clickPlays")} size="sm" active={clickPlays} onClick={() => setClickPlays((v) => !v)}>
            <MousePointerClick className="size-4" />
          </IconButton>
        )}
        <IconButton label={t("editor.showDoubts")} size="sm" active={settings.showDoubts} onClick={() => updateSettings({ showDoubts: !settings.showDoubts })}>
          {settings.showDoubts ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
        </IconButton>
        <div className="flex shrink-0 items-center rounded-lg bg-doubt-soft">
          <IconButton label={t("editor.prevDoubt")} shortcut="Shift+F8" size="sm" onClick={() => jumpDoubt(-1)} disabled={stats.doubts === 0}>
            <ChevronLeft className="size-4" />
          </IconButton>
          <Tooltip label={t("editor.nextDoubt")} shortcut="F8">
            <button
              onClick={() => jumpDoubt(1)}
              disabled={stats.doubts === 0}
              className="tabular h-7 px-1 text-xs font-medium text-fg disabled:opacity-60"
            >
              {stats.doubts > 0 ? t("editor.doubtsLeft", { n: stats.doubts }) : t("editor.noDoubts")}
            </button>
          </Tooltip>
          <IconButton label={t("editor.nextDoubt")} shortcut="F8" size="sm" onClick={() => jumpDoubt(1)} disabled={stats.doubts === 0}>
            <ChevronRight className="size-4" />
          </IconButton>
        </div>
        <IconButton label={t("editor.confirmWord")} shortcut={`${MOD}+Enter`} size="sm" onClick={confirmWord} disabled={stats.doubts === 0}>
          <Check className="size-4" />
        </IconButton>
        <div className="mx-1 h-5 w-px shrink-0 bg-line" />
        <Tooltip label={t("editor.reviewedHere")} shortcut={`${MOD}+Shift+Enter`}>
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={markReviewed}
            className={cx(
              "flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium",
              reviewedPct > 0 ? "bg-ok-soft text-ok" : "text-fg-2 hover:bg-surface-3",
            )}
          >
            <ListChecks className="size-4" />
            <span className="tabular">{t("editor.reviewedProgress", { pct: reviewedPct })}</span>
          </button>
        </Tooltip>
        <IconButton label={t("common.undo")} shortcut={`${MOD}+Z`} size="sm" onMouseDown={(e) => e.preventDefault()} onClick={() => editorRef.current?.commands.undo()}>
          <Undo2 className="size-4" />
        </IconButton>
        <IconButton label={t("common.redo")} shortcut={`${MOD}+Shift+Z`} size="sm" onMouseDown={(e) => e.preventDefault()} onClick={() => editorRef.current?.commands.redo()}>
          <Redo2 className="size-4" />
        </IconButton>
        <IconButton label={t("quotes.add")} shortcut={`${MOD}+U`} size="sm" onMouseDown={(e) => e.preventDefault()} onClick={addQuote}>
          <QuoteIcon className="size-4" />
        </IconButton>
        <IconButton label={t("editor.find")} shortcut={`${MOD}+F`} size="sm" active={search.open} onClick={() => setSearch((s) => ({ open: !s.open, focus: s.focus + 1 }))}>
          <Search className="size-4" />
        </IconButton>
      </div>
      {sparse.length > 0 && !sparseSeen && (
        <div className="flex shrink-0 items-start gap-3 border-b border-line bg-warn-soft px-4 py-2.5 [@media(max-height:700px)]:py-1 text-[13px] leading-relaxed">
          <Info className="mt-0.5 size-4 shrink-0 text-warn" />
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            <span className="[@media(max-height:700px)]:hidden">{t("editor.sparseText")}</span>
            <span className="[@media(min-height:701px)]:hidden" title={t("editor.sparseText")}>{t("editor.sparseShort")}</span>
            <SparseLinks spans={sparse} onJump={jumpTo} />
          </div>
          <Button variant="ghost" size="sm" onClick={dismissSparse}>
            {t("editor.sparseDismiss")}
          </Button>
        </div>
      )}
      {!audio && (
        <div className="flex shrink-0 items-center gap-3 border-b border-line bg-accent-soft px-4 py-2.5 text-[13px] leading-relaxed">
          <Info className="size-4 shrink-0 text-accent" />
          <span className="min-w-0 flex-1">{t("transcriptImport.noAudio")}</span>
          <Button variant="secondary" size="sm" onClick={() => void linkAudio()}>
            {t("transcriptImport.linkAudio")}
          </Button>
        </div>
      )}
      {search.open && editor && <SearchBar editor={editor} focus={search.focus} onClose={() => setSearch((s) => ({ ...s, open: false }))} />}

      <div className="flex min-h-0 flex-1">
        {/* Transcript */}
        <div
          ref={scrollRef}
          className={cx("transcript min-w-0 flex-1 overflow-y-auto bg-surface", audio && clickPlays && "click-plays")}
          onWheel={() => (lastManualScroll.current = performance.now())}
          onPointerDown={() => {
            lastManualScroll.current = performance.now();
            pointerDown.current = true;
            hoverKey.current = "";
            setCodeHover(null);
          }}
          onPointerUp={() => window.setTimeout(focusCodeAtCursor)}
        >
          <div ref={contentRef} className="relative mx-auto max-w-[860px] px-8 max-lg:px-3" onMouseMove={onTextHover} onMouseLeave={() => {
            hoverKey.current = "";
            setCodeHover(null);
          }}>
            <EditorContent editor={editor} />
            {saidByAt && panel === "codes" && (
              <div className="anim-pop absolute z-20 flex gap-1.5" style={{ left: saidByAt.x, top: saidByAt.y }}>
                <button
                  // Keeps the selection in the text: the button must not take the focus on press.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setPicker({ x: r.left, y: r.bottom + 4 });
                  }}
                  className="flex h-7 items-center gap-1.5 rounded-full border border-accent/40 bg-surface px-2.5 text-xs font-medium text-accent shadow-pop hover:bg-accent-soft"
                >
                  <Tag className="size-3.5" />
                  {t("coding.pick")}
                </button>
              </div>
            )}
            {codeHover && (
              <div
                className="anim-pop pointer-events-none absolute z-20 flex w-max flex-col gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm shadow-pop"
                style={{ left: codeHover.x, top: codeHover.y, maxWidth: codeHover.w }}
              >
                {codeHover.items.map((x) => (
                  <span key={x.id} className="flex min-w-0 items-start gap-2">
                    <span className="mt-1 size-3 shrink-0 rounded-full" style={x.proposed ? { border: `1.5px dashed ${x.color}` } : { background: x.color }} />
                    <span className="min-w-0 font-medium leading-snug">{x.path}</span>
                    {(x.proposed || x.round || codersHere.length > 1) && (
                      <span className="ml-auto shrink-0 pl-2 text-xs leading-5 text-muted">{x.proposed ? t("coding.hoverProposal") : x.round ? t("coding.hoverModel") : x.coder || meName}</span>
                    )}
                  </span>
                ))}
                {panel !== "codes" ? (
                  <span className="text-xs text-muted">{t("coding.hoverOpen")}</span>
                ) : (
                  codeHover.items.length > 1 && <span className="text-xs text-muted">{t("coding.hoverCycle")}</span>
                )}
              </div>
            )}
            {saidByAt && panel !== "codes" && (
              <div className="anim-pop absolute z-20 flex gap-1.5" style={{ left: saidByAt.x, top: saidByAt.y }}>
              <Tooltip label={t("editor.saidByHint")}>
                <button
                  // Keeps the selection in the text: the button must not take the focus on press.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    const ed = editorRef.current;
                    const r = e.currentTarget.getBoundingClientRect();
                    const exclude = ed ? ((ed.state.doc.resolve(ed.state.selection.from).node(1)?.attrs.speaker as string | undefined) ?? "") : "";
                    setSaidByMenu({ x: r.left, y: r.bottom + 4, exclude });
                  }}
                  className="flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-xs font-medium text-fg-2 shadow-pop hover:bg-surface-3"
                >
                  <Users className="size-3.5" />
                  {t("editor.saidBy")}
                </button>
              </Tooltip>
              {saidByAt.term && (
                <Tooltip label={t(study ? "editor.addTermStudyHint" : "editor.addTermHint")}>
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => void addTerm(saidByAt.term!)}
                    className="flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-xs font-medium text-fg-2 shadow-pop hover:bg-surface-3"
                  >
                    <BookPlus className="size-3.5" />
                    {t("editor.addTerm")}
                  </button>
                </Tooltip>
              )}
              </div>
            )}
          </div>
        </div>

        {/* Side panel */}
        <aside className="flex w-[300px] max-md:w-[260px] shrink-0 flex-col border-l border-line bg-bg">
          <div className="flex shrink-0 gap-1 border-b border-line p-2 [@media(max-height:600px)]:p-1">
            {panels.map((p) => (
              <Tooltip key={p.id} label={p.label}>
                <button
                  onClick={() => setPanel(p.id)}
                  aria-label={p.label}
                  aria-pressed={panel === p.id}
                  className={cx(
                    "flex h-8 flex-1 items-center justify-center rounded-lg transition-colors",
                    panel === p.id ? "bg-surface text-accent shadow-card" : "text-fg-2 hover:bg-surface-3",
                  )}
                >
                  {p.icon}
                </button>
              </Tooltip>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4 max-lg:p-2">
            {panel === "speakers" && (
              <SpeakersPanel
                speakers={speakers}
                onRename={renameSpeaker}
                onAdd={addSpeaker}
                voice={
                  naming && project.studyId
                    ? { naming, label: interviewerLabel, dismissed: voiceDismissed, onAccept: acceptVoice, onDismiss: () => setVoiceDismissed(true) }
                    : undefined
                }
              />
            )}
            {panel === "tags" && (
              <TagsPanel
                defaults={defaultTags}
                custom={customTags}
                studyName={study?.name}
                onInsert={insertTag}
                drag={tagDrag}
                onAdd={addAnnotationTag}
                onRemove={removeAnnotationTag}
                onRestoreDefaults={defaultTags.length < DEFAULT_TAGS[uiTagLang].length ? restoreDefaultTags : undefined}
              />
            )}
            {panel === "anonymize" && (
              <AnonymizePanel
                studyName={study?.name ?? null}
                studyRules={studyRules}
                interviewRules={extras.anonymize}
                studyCounts={anonCounts.study}
                interviewCounts={anonCounts.interview}
                onStudyRules={saveStudyRules}
                onInterviewRules={(rules: AnonymizeRule[]) => saveExtras({ ...extras, anonymize: rules })}
                showInText={showPseudonyms}
                onShowInText={setShowPseudonyms}
                onJump={jumpToTerm}
                selection={() => (editorRef.current ? selectedPhrase(editorRef.current.state) : "")}
                onHelp={(topic) => go({ name: "help", topic })}
                check={
                  <DetailCheck
                    session={check}
                    onSession={setCheck}
                    lang={tagLang}
                    inStudy={!!study}
                    getTranscript={getTranscript}
                    glossary={[...(study?.glossary ?? []), ...(details.glossary ?? [])]}
                    rules={previewRules}
                    keep={keepTerms}
                    outside={checkOutside}
                    onReplace={addRule}
                    onKeep={keepTerm}
                    onShow={jumpToTerm}
                    onListen={listenAtHighlight}
                  />
                }
              />
            )}
            {panel === "quotes" && (
              <QuotesPanel
                quotes={extras.quotes ?? []}
                speakerName={(id) => speakers.find((s) => s.id === id)?.name ?? id}
                formatTime={(s) => formatClock(s + recordingOffset(details))}
                pseudonyms={showPseudonyms ? previewRules : undefined}
                onPlay={(q) => jumpAndPlay(q.s)}
                onChange={(quotes) => saveExtras({ ...extras, quotes })}
                onAdd={addQuote}
                onExport={() => void flush().then((ok) => {
                  if (!ok) return;
                  setExportTab("quotes");
                  setExportOpen(true);
                })}
                onHelp={(topic) => go({ name: "help", topic })}
              />
            )}
            {panel === "codes" && (
              <CodesPanel
                focus={codeFocus}
                here={cursorSpans}
                codes={codebook}
                inStudy={!!study}
                codings={visibleCodings}
                coders={codersHere}
                viewCoder={viewCoder}
                onViewCoder={setViewCoder}
                proposals={extras.proposals ?? []}
                show={showCodes}
                onShow={setShowCodes}
                passage={(s, e) => passageFrom(words, s, e)}
                meta={(speaker, s) => `${speakers.find((x) => x.id === speaker)?.name ?? speaker} · ${formatClock(s + recordingOffset(details))}`}
                pseudonyms={showPseudonyms ? previewRules : undefined}
                onPlay={jumpAndPlay}
                onApply={applyCode}
                onAddCode={addCode}
                onChangeCode={changeCode}
                coderName={settings.coderName}
                onDeleteCode={deleteCode}
                onMergeCodes={mergeCodes}
                onRemoveCoding={(id) => commitCoding({ codings: (extrasRef.current.codings ?? []).filter((c) => c.id !== id) })}
                onChangeCodingMemo={(id, memo) =>
                  // Changing a coding makes it the researcher's own: it leaves the model's layer.
                  commitCoding({ codings: (extrasRef.current.codings ?? []).map((c) => (c.id === id ? withoutRound({ ...c, memo }) : c)) })
                }
                onKeepCoding={(id) => commitCoding({ codings: (extrasRef.current.codings ?? []).map((c) => (c.id === id ? withoutRound(c) : c)) })}
                layers={modelLayers(extras.codings ?? []).map((l) => ({ ...l, at: (extras.rounds ?? []).find((r) => r.id === l.round)?.createdAt ?? l.since }))}
                ownCount={(extras.codings ?? []).filter((c) => !c.round).length}
                hiddenLayers={hiddenLayers}
                onToggleLayer={(key) =>
                  setHiddenLayers((prev) => {
                    const next = new Set(prev);
                    if (!next.delete(key)) next.add(key);
                    return next;
                  })
                }
                onKeepLayer={(round) => decideLayer(round, true)}
                onUndoLayer={(round) => decideLayer(round, false)}
                onAccept={(ids) => decideProposals(ids, true)}
                onReject={(ids) => decideProposals(ids, false)}
                modelOn={modelOn}
                onModelLog={extras.modelLog?.some((e) => e.kind !== "cleared") ? () => setModelLogOpen(true) : undefined}
                onModel={() => void flush().then((ok) => ok && (modelOn ? setModelOpen(true) : setAllowingModel(true)))}
                onHelp={(topic) => go({ name: "help", topic })}
              />
            )}
            {panel === "details" && <InterviewDetails project={details} onChange={(next) => void changeDetails(next)} compact />}
            {panel === "info" && <InfoPanel words={stats.words} duration={transcript.duration} doubts={stats.doubts} report={report} onJump={jumpTo} />}
          </div>
        </aside>
      </div>

      {audio && <PlayerBar player={player} state={ps} stereo={stereo} speakers={speakers} onToggleLoop={toggleLoop} onScrub={scrubbed} duration={ps.duration || transcript.duration} />}

      {picker && (
        <CodePicker
          x={picker.x}
          y={picker.y}
          codes={codebook}
          onClose={() => setPicker(null)}
          onPick={(code) => {
            setPicker(null);
            applyCode(code);
          }}
          onCreate={(name) => {
            setPicker(null);
            const made = addCode(name);
            if (made) applyCode(made);
          }}
        />
      )}
      {saidByMenu && (
        <SpeakerMenu
          x={saidByMenu.x}
          y={saidByMenu.y}
          label={t("editor.saidBy")}
          speakers={speakers}
          exclude={saidByMenu.exclude}
          onPick={assignWords}
          onNew={() => assignWords(addSpeaker())}
          onClose={() => setSaidByMenu(null)}
        />
      )}
      {speakerMenu && (
        <SpeakerMenu
          x={speakerMenu.x}
          y={speakerMenu.y}
          speakers={speakers}
          onPick={(id) => setTurnSpeaker(speakerMenu.pos, id)}
          onNew={() => setTurnSpeaker(speakerMenu.pos, addSpeaker())}
          onClose={() => setSpeakerMenu(null)}
        />
      )}
      <ExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        project={details}
        rules={mergeRules(extras.anonymize, studyRules)}
        getTranscript={getTranscript}
        doubts={stats.doubts}
        quotes={quoteSource}
        tab={exportTab}
        onTab={setExportTab}
        onHelp={(topic) => go({ name: "help", topic })}
      />
      <CoderDialog
        code={askCoder}
        onDone={(name) => {
          const code = askCoder;
          setAskCoder(null);
          safeSetItem("pt.coderAsked", "1");
          if (name) updateSettings({ coderName: name });
          if (code) applyCode(code, name);
        }}
      />
      <Dialog
        open={askUndoImport}
        onOpenChange={setAskUndoImport}
        title={t("corrected.undoTitle")}
        description={t("corrected.undoBody")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAskUndoImport(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              icon={<History className="size-4" />}
              onClick={() => {
                setAskUndoImport(false);
                void undoCorrected();
              }}
            >
              {t("corrected.undoConfirm")}
            </Button>
          </>
        }
      />
      <CorrectedImportDialog
        open={!!corrected}
        current={corrected}
        codings={extras.codings ?? []}
        rules={previewRules}
        offset={recordingOffset(details)}
        onClose={() => setCorrected(null)}
        onApply={applyCorrected}
      />
      <UnsavedDialog
        open={blockedLeave !== null}
        reason={saveReason}
        onClose={() => setBlockedLeave(null)}
        onRetry={async () => {
          if (!(await flush())) return;
          setBlockedLeave(null);
          blockedLeave?.leave();
        }}
        onExport={() => {
          setBlockedLeave(null);
          setExportTab("transcript");
          setExportOpen(true);
        }}
        onDiscard={() => {
          window.clearTimeout(saveTimer.current);
          saves.discard();
          if (saveError.current !== null) useApp.getState().dismissToast(saveError.current);
          // The study's codes, tags and rules were shown before they were saved: back to what is stored.
          void useApp.getState().refreshStudies().catch(() => {});
          setBlockedLeave(null);
          blockedLeave?.leave();
        }}
      />
      <AllowModelDialog
        open={allowingModel}
        inStudy={!!study}
        onClose={() => setAllowingModel(false)}
        onAllow={async () => {
          if (study && !(await setStudyModel(study, true))) return;
          setAllowedHere(true);
          setAllowingModel(false);
          setModelOpen(true);
        }}
      />
      <ModelDialog
        open={modelOpen || modelLogOpen}
        logOnly={modelLogOpen}
        onOpenChange={(open) => {
          setModelOpen(open);
          setModelLogOpen(false);
        }}
        lang={settings.uiLanguage}
        codes={codebook}
        getTranscript={getTranscript}
        rules={previewRules}
        outside={checkOutside}
        codeRules={otherRules && mergeRules([...(extras.anonymize ?? []), ...otherRules], studyRules)}
        keep={keepTerms}
        glossary={[...(study?.glossary ?? []), ...(details.glossary ?? [])]}
        study={study}
        project={details}
        rounds={extras.rounds ?? []}
        codings={extras.codings ?? []}
        proposals={extras.proposals ?? []}
        onRounds={(rounds) => commitCoding({ rounds })}
        log={extras.modelLog ?? []}
        onLog={(log) => commitCoding({ log })}
        onProposals={(added) => {
          commitCoding({ proposals: [...(extrasRef.current.proposals ?? []), ...added] });
          setPanel("codes");
        }}
        onCoder={(added) => {
          commitCoding({ codings: [...(extrasRef.current.codings ?? []), ...added].sort((a, b) => a.s - b.s) });
          setPanel("codes");
        }}
        onCheck={() => {
          setModelOpen(false);
          setPanel("anonymize");
        }}
        onHelp={(topic) => go({ name: "help", topic })}
      />
    </Frame>
  );
}

/** The interview's name in the header: click to rename it, Enter or clicking away saves, Escape cancels. */
function EditableTitle({ value, onSave }: { value: string; onSave: (name: string) => void }) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  // Enter and Escape close the field; the blur that follows must not save a second time.
  const closed = useRef(false);
  if (draft === null) {
    return (
      <Tooltip label={t("editor.rename")}>
        <button
          onClick={() => {
            closed.current = false;
            setDraft(value);
          }}
          className="-mx-1 max-w-full truncate rounded-md px-1 text-left hover:bg-surface-3"
        >
          {value}
        </button>
      </Tooltip>
    );
  }
  const close = (save: boolean) => {
    if (closed.current) return;
    closed.current = true;
    const name = draft.trim();
    setDraft(null);
    if (save && name && name !== value) onSave(name);
  };
  return (
    <input
      autoFocus
      value={draft}
      aria-label={t("editor.rename")}
      spellCheck={false}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={() => close(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter") close(true);
        else if (e.key === "Escape") close(false);
        else return;
        e.preventDefault();
        e.stopPropagation();
      }}
      className="-mx-1 h-6 w-full max-w-md rounded-md border border-accent bg-surface px-1 text-[15px] font-semibold tracking-tight outline-none"
    />
  );
}

type SaveState = "saved" | "saving" | "error";

/** Save status under the title, like document apps show it: everything is saved automatically. */
function SaveStatus({ state, at, retry }: { state: SaveState; at: Date | null; retry: () => void }) {
  const t = useT();
  const time = at ? at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;
  const tip = state === "error" ? t("editor.saveFailedHint") : time ? t("editor.savedAt", { time }) : t("editor.autoSaveHint");
  return (
    <Tooltip label={tip}>
      <span className={cx("inline-flex items-center gap-1", state === "error" ? "text-danger" : "text-muted")}>
        {state === "saving" ? (
          <Loader2 className="size-3 animate-spin" aria-hidden />
        ) : state === "error" ? (
          <CircleAlert className="size-3" aria-hidden />
        ) : (
          <CircleCheck className="size-3" aria-hidden />
        )}
        {state === "saving" ? t("editor.saving") : state === "error" ? (
          <button className="underline" onClick={retry}>{t("editor.saveFailed")} · {t("common.retry")}</button>
        ) : t("editor.autoSaved")}
      </span>
    </Tooltip>
  );
}

/** A passage drawn in the text, with what the label next to it shows. */
interface DrawnSpan extends CodedSpan {
  /** "Main / Sub". */
  path: string;
  /** The code's id (not for a proposal of a new code). */
  code?: string;
  round?: string;
  coder?: string;
}

function SpeakerMenu({
  x,
  y,
  label,
  speakers,
  exclude,
  onPick,
  onNew,
  onClose,
}: {
  x: number;
  y: number;
  /** Accessible name of the menu; defaults to changing the paragraph's speaker. */
  label?: string;
  speakers: Speaker[];
  /** A speaker not to offer (the paragraph's own); the others keep their colours. */
  exclude?: string;
  onPick: (id: string) => void;
  onNew: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const left = Math.max(8, Math.min(x, window.innerWidth - r.width - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - r.height - 8));
    setPos({ left, top });
  }, [x, y, speakers.length]);
  useEffect(() => {
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      onClose();
    };
    // Registered after the opening click has finished.
    const id = window.setTimeout(() => {
      window.addEventListener("pointerdown", close);
      window.addEventListener("keydown", close);
      window.addEventListener("wheel", close);
    });
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
      window.removeEventListener("wheel", close);
    };
  }, [onClose]);
  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={label ?? t("editor.changeSpeaker")}
      className="anim-pop fixed z-50 min-w-44 rounded-xl border border-line bg-surface p-1 shadow-pop"
      style={{ left: pos.left, top: pos.top }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {speakers.map((sp, i) => sp.id === exclude ? null : (
        <button key={sp.id} role="menuitem" onClick={() => onPick(sp.id)} className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm hover:bg-surface-3">
          <span className="size-2.5 rounded-full" style={{ background: `var(--sp${(i % 8) + 1})` }} />
          {sp.name}
        </button>
      ))}
      <div className="my-1 h-px bg-line" />
      <button role="menuitem" onClick={onNew} className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm text-fg-2 hover:bg-surface-3">
        {t("editor.newSpeaker")}
      </button>
    </div>
  );
}

const SPEEDS = [0.5, 0.6, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];

function PlayerBar({
  player,
  state,
  stereo,
  speakers,
  duration,
  onToggleLoop,
  onScrub,
}: {
  player: Player;
  state: PlayerState;
  stereo: boolean;
  speakers: Speaker[];
  duration: number;
  onToggleLoop: () => void;
  /** The playhead is moved by hand: the transcript follows it. */
  onScrub: () => void;
}) {
  const t = useT();
  const pct = duration > 0 ? Math.min(100, (state.time / duration) * 100) : 0;
  const speeds = SPEEDS.includes(state.rate) ? SPEEDS : [...SPEEDS, state.rate].sort((a, b) => a - b);
  return (
    <div className="flex h-16 shrink-0 items-center gap-2 border-t border-line bg-surface px-4 max-md:gap-1 max-md:px-2 [@media(max-height:600px)]:h-12">
      <IconButton label={t("editor.back5")} onClick={() => {
          onScrub();
          player.skip(-5);
        }}
      >
        <RotateCcw className="size-[18px]" />
      </IconButton>
      <Tooltip label={state.playing ? t("editor.pause") : t("editor.play")} shortcut="Esc / ⏯">
        <button
          onClick={() => player.toggle()}
          aria-label={state.playing ? t("editor.pause") : t("editor.play")}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg shadow-card transition-colors hover:bg-accent-hover"
        >
          {state.playing ? <Pause className="size-[18px] fill-current" /> : <Play className="ml-0.5 size-[18px] fill-current" />}
        </button>
      </Tooltip>
      <IconButton label={t("editor.forward5")} onClick={() => {
          onScrub();
          player.skip(5);
        }}
      >
        <RotateCw className="size-[18px]" />
      </IconButton>

      <span className="tabular w-[104px] shrink-0 text-center text-xs text-fg-2">
        {formatClock(state.time)} <span className="text-muted">/ {formatClock(duration)}</span>
      </span>

      <input
        type="range"
        min={0}
        max={Math.max(1, duration)}
        step={0.1}
        value={Math.min(state.time, duration)}
        onChange={(e) => {
          onScrub();
          player.seek(Number(e.target.value));
        }}
        aria-label={t("editor.play")}
        className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-accent [&::-webkit-slider-thumb]:shadow"
        style={{ background: `linear-gradient(to right, var(--accent) ${pct}%, var(--surface-3) ${pct}%)` }}
      />

      <Tooltip label={t("editor.speed")} shortcut="Alt+↑↓">
        <span>
          <Select value={state.rate} onChange={(e) => player.setRate(Number(e.target.value))} aria-label={t("editor.speed")} className="tabular h-8 w-auto pr-1.5">
            {speeds.map((s) => (
              <option key={s} value={s}>
                {s.toFixed(2).replace(/0$/, "")}×
              </option>
            ))}
          </Select>
        </span>
      </Tooltip>
      <IconButton label={t("editor.loop")} shortcut={`${MOD}+L`} active={state.loop !== null} onClick={onToggleLoop}>
        <Repeat className="size-[18px]" />
      </IconButton>
      <IconButton label={`${t("editor.clarity")} — ${t("editor.clarityHint")}`} active={state.clarity} onClick={() => player.setClarity(!state.clarity)}>
        <Sparkles className="size-[18px]" />
      </IconButton>
      {stereo && (
        <Tooltip label={t("editor.listen")}>
          <span className="flex items-center gap-1.5">
            <AudioLines className="size-4 text-muted" />
            <Segmented<Listen>
              size="sm"
              value={state.listen}
              onChange={(v) => player.setListen(v)}
              options={[
                { value: "both", label: t("editor.listenBoth") },
                { value: "left", label: "1", title: speakers[0]?.name },
                { value: "right", label: "2", title: speakers[1]?.name },
              ]}
            />
          </span>
        </Tooltip>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ find and replace

function SearchBar({ editor, focus, onClose }: { editor: TipTapEditor; focus: number; onClose: () => void }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [whole, setWhole] = useState(false);
  const [, rerender] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  // Whether the user has moved to a hit since the query last changed.
  const moved = useRef(false);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [focus]);

  useEffect(() => {
    moved.current = false;
    editor.view.dispatch(editor.state.tr.setMeta(highlightKey, { searchQuery: { query, wholeWord: whole } }));
  }, [editor, query, whole]);

  // Clear the highlights when the bar closes.
  useEffect(
    () => () => {
      if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(highlightKey, { searchQuery: { query: "", wholeWord: false } }));
    },
    [editor],
  );

  // Hit counts change with every edit.
  useEffect(() => {
    const on = () => rerender((n) => n + 1);
    editor.on("transaction", on);
    return () => {
      editor.off("transaction", on);
    };
  }, [editor]);

  const state = highlightKey.getState(editor.state)?.search;
  const hits = state?.hits ?? [];
  const current = state?.current ?? -1;

  const goTo = (delta: number) => {
    const n = hits.length;
    if (n === 0) return;
    const i = moved.current ? (current + delta + n) % n : delta > 0 ? Math.max(0, current) : (Math.max(0, current) - 1 + n) % n;
    moved.current = true;
    const h = hits[i];
    editor.view.dispatch(
      editor.state.tr.setMeta(highlightKey, { searchCurrent: i }).setSelection(TextSelection.create(editor.state.doc, h.from, h.to)).scrollIntoView(),
    );
  };

  /** Replace one range, keeping the audio link of the text it replaces. */
  const replaceRange = (tr: ReturnType<typeof editor.state.tr.setMeta>, from: number, to: number) => {
    const marks = editor.state.doc.resolve(from + 1).marks();
    return replacement ? tr.replaceWith(from, to, editor.state.schema.text(replacement, marks)) : tr.delete(from, to);
  };

  const replaceOne = () => {
    if (current < 0 || !hits[current]) return;
    const h = hits[current];
    const after = h.from + replacement.length;
    editor.view.dispatch(replaceRange(editor.state.tr, h.from, h.to).scrollIntoView());
    const nextHits = highlightKey.getState(editor.state)?.search.hits ?? [];
    if (nextHits.length > 0) {
      const idx = nextHits.findIndex((x) => x.from >= after);
      const nextIdx = idx >= 0 ? idx : 0;
      const nh = nextHits[nextIdx];
      editor.view.dispatch(
        editor.state.tr
          .setMeta(highlightKey, { searchCurrent: nextIdx })
          .setSelection(TextSelection.create(editor.state.doc, nh.from, nh.to))
          .setMeta("addToHistory", false)
          .scrollIntoView(),
      );
      moved.current = true;
    } else {
      moved.current = false;
    }
  };

  const replaceAll = () => {
    if (hits.length === 0) return;
    let tr = editor.state.tr;
    for (const h of [...hits].reverse()) tr = replaceRange(tr, h.from, h.to);
    editor.view.dispatch(tr);
    useApp.getState().toast(t("editor.applied", { n: hits.length }), "ok", { label: t("common.undo"), run: () => editor.commands.undo() });
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      editor.view.focus();
    } else if (e.key === "Enter") {
      e.preventDefault();
      goTo(e.shiftKey ? -1 : 1);
    }
  };

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-surface-2 px-3 py-2">
      <Search className="size-4 shrink-0 text-muted" />
      <input
        ref={inputRef}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={onKey}
        placeholder={t("editor.find")}
        aria-label={t("editor.find")}
        className="h-8 w-56 rounded-lg border border-line-strong bg-surface px-2.5 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
      />
      <span className="tabular w-20 text-xs text-muted">
        {query.trim() ? (hits.length ? t("editor.hitOf", { i: current + 1, n: hits.length }) : t("editor.noHits")) : ""}
      </span>
      <IconButton label={t("editor.prevHit")} shortcut="Shift+Enter" size="sm" onClick={() => goTo(-1)} disabled={hits.length === 0}>
        <ChevronLeft className="size-4" />
      </IconButton>
      <IconButton label={t("editor.nextHit")} shortcut="Enter" size="sm" onClick={() => goTo(1)} disabled={hits.length === 0}>
        <ChevronRight className="size-4" />
      </IconButton>
      <label className="flex items-center gap-1.5 text-xs text-fg-2">
        <input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} className="accent-[var(--accent)]" />
        {t("editor.wholeWord")}
      </label>
      <div className="mx-1 h-5 w-px bg-line" />
      <input
        value={replacement}
        onChange={(e) => setReplacement(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onKey(e);
          else if (e.key === "Enter") {
            e.preventDefault();
            replaceOne();
          }
        }}
        placeholder={t("editor.replaceWith")}
        aria-label={t("editor.replaceWith")}
        className="h-8 w-48 rounded-lg border border-line-strong bg-surface px-2.5 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
      />
      <Button size="sm" variant="ghost" onClick={replaceOne} disabled={current < 0 || hits.length === 0}>
        {t("editor.replaceOne")}
      </Button>
      <Button size="sm" variant="ghost" onClick={replaceAll} disabled={hits.length === 0}>
        {t("editor.replaceAllN", { n: hits.length })}
      </Button>
      <div className="flex-1" />
      <IconButton label={t("common.close")} size="sm" onClick={onClose}>
        <X className="size-4" />
      </IconButton>
    </div>
  );
}
