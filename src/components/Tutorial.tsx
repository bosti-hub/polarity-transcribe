// The tour: six short slides introducing what the app can do, shown at startup until switched off
// and reopened from the start screen's sidebar, the manual or Settings. Each slide has a small
// drawing built from the app's own colours so it follows light and dark mode.

import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Download,
  FileArchive,
  FileText,
  FolderSync,
  Globe,
  GraduationCap,
  Layers,
  Mic,
  MousePointer2,
  Quote,
  Search,
  ShieldCheck,
  Sparkles,
  Tags,
  Users,
  Volume2,
  X,
  Zap,
} from "lucide-react";
import { Dialog as RDialog } from "radix-ui";
import { Fragment, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { LevelSwitch } from "@/help/LevelSwitch";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { MOD, shortcutLabel } from "@/lib/keys";
import { addDemo } from "@/lib/share";
import { useApp } from "@/lib/store";
import { tutorialContent, type SlideId, type TutorialArtText } from "@/lib/tutorial";
import { Button, cx, Kbd } from "./ui";

/** "press {Mod+U}" → the text with the shortcut drawn as a key, in the platform's notation. */
function withKeys(text: string): ReactNode[] {
  return text.split(/\{([^}]+)\}/).map((part, i) => (i % 2 === 1 ? <Kbd key={i}>{shortcutLabel(part.replace(/\bMod\b/g, MOD))}</Kbd> : part));
}

export function Tutorial() {
  const t = useT();
  const open = useApp((s) => s.tutorialOpen);
  const setOpen = useApp((s) => s.setTutorialOpen);
  const go = useApp((s) => s.go);
  const lang = useApp((s) => s.settings.uiLanguage);
  const showAtStart = useApp((s) => s.settings.showTutorial);
  const updateSettings = useApp((s) => s.updateSettings);
  const [index, setIndex] = useState(0);
  const nextRef = useRef<HTMLButtonElement>(null);
  // The example study: offered on the last slide (ticked) as long as it is not on this computer.
  const [demoHere, setDemoHere] = useState(true);
  const [wantDemo, setWantDemo] = useState(true);

  // Every time it opens, start at the first slide.
  useEffect(() => {
    if (!open) return;
    setIndex(0);
    setWantDemo(true);
    api.hasDemo().then(setDemoHere, () => setDemoHere(true));
  }, [open]);

  const finish = () => {
    setOpen(false);
    if (!demoHere && wantDemo) void addDemo(t);
  };

  const { slides, art } = tutorialContent(lang);
  const slide = slides[index] ?? slides[0];
  const last = index === slides.length - 1;
  const goTo = (n: number) => {
    const to = Math.max(0, Math.min(slides.length - 1, n));
    setIndex(to);
    // The Back button hides on the first slide; keep the focus on a button that stays.
    if (to === 0) nextRef.current?.focus();
  };

  const openManual = () => {
    setOpen(false);
    go({ name: "help" });
  };

  return (
    <RDialog.Root open={open} onOpenChange={setOpen}>
      <RDialog.Portal>
        <RDialog.Overlay className="anim-fade fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]" />
        <RDialog.Content
          style={{ width: 660 }}
          className="anim-pop fixed top-1/2 left-1/2 z-50 flex max-h-[94vh] max-w-[94vw] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-modal"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            nextRef.current?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") goTo(index + 1);
            else if (e.key === "ArrowLeft") goTo(index - 1);
          }}
        >
          <div className="relative h-[228px] shrink-0 overflow-hidden border-b border-line bg-surface-2">
            <div key={slide.id} className="anim-fade flex h-full items-center justify-center px-8 pb-5">
              <SlideArt id={slide.id} art={art} />
            </div>
            <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
              {slides.map((s, n) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={t("tutorial.slide", { n: n + 1, total: slides.length })}
                  aria-current={n === index ? "step" : undefined}
                  onClick={() => goTo(n)}
                  className={cx("h-1.5 rounded-full transition-all duration-300", n === index ? "w-6 bg-accent" : "w-1.5 bg-line-strong hover:bg-muted")}
                />
              ))}
            </div>
            <RDialog.Close asChild>
              <button type="button" aria-label={t("common.close")} className="absolute top-3 right-3 rounded-lg p-1.5 text-muted hover:bg-surface-3 hover:text-fg">
                <X className="size-4" />
              </button>
            </RDialog.Close>
          </div>

          <div key={`text-${slide.id}`} className="anim-fade min-h-[252px] flex-1 overflow-y-auto px-7 pt-5 pb-4">
            <div className="flex items-baseline gap-2 text-xs">
              <span className="font-semibold text-accent">{slide.kicker}</span>
              <span className="text-muted tabular-nums">
                {index + 1}/{slides.length}
              </span>
            </div>
            <RDialog.Title className="mt-1 text-[19px] font-semibold tracking-tight text-balance">{slide.title}</RDialog.Title>
            <RDialog.Description asChild>
              <ul className="mt-3 flex flex-col gap-2 text-[13.5px] leading-relaxed text-fg-2">
                {slide.points.map((p) => (
                  <li key={p} className="flex gap-2.5">
                    <span className="mt-[9px] size-1 shrink-0 rounded-full bg-muted" aria-hidden />
                    <span className="min-w-0">{withKeys(p)}</span>
                  </li>
                ))}
              </ul>
            </RDialog.Description>
            {slide.id === "help" && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3">
                <LevelSwitch size="sm" />
                <Button size="sm" variant="secondary" onClick={openManual}>
                  <BookOpen className="size-3.5" />
                  {t("settings.openHelp")}
                </Button>
              </div>
            )}
            {last && !demoHere && (
              <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-accent/30 bg-accent-soft/40 px-4 py-3 text-[13px] select-none">
                <input type="checkbox" checked={wantDemo} onChange={(e) => setWantDemo(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
                <span>
                  <span className="font-medium">{t("demo.offer")}</span>
                  <span className="block text-xs text-fg-2">{t("demo.offerHint")}</span>
                </span>
              </label>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-3 border-t border-line px-7 py-4">
            <div className="min-w-0 flex-1">
              <label className="flex w-fit cursor-pointer items-center gap-2 text-[13px] text-fg-2 select-none">
                <input
                  type="checkbox"
                  checked={!showAtStart}
                  onChange={(e) => updateSettings({ showTutorial: !e.target.checked })}
                  className="size-4 accent-[var(--accent)]"
                />
                {t("tutorial.dontShow")}
              </label>
              {!showAtStart && <div className="anim-fade mt-0.5 pl-6 text-xs text-muted">{t("tutorial.findLater")}</div>}
            </div>
            <Button variant="ghost" className={cx(index === 0 && "invisible")} onClick={() => goTo(index - 1)}>
              <ArrowLeft className="size-4" />
              {t("common.back")}
            </Button>
            <Button ref={nextRef} variant="primary" onClick={() => (last ? finish() : goTo(index + 1))}>
              {last ? t("tutorial.start") : t("common.next")}
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

// ------------------------------------------------------------------ drawings

function SlideArt({ id, art }: { id: SlideId; art: TutorialArtText }) {
  switch (id) {
    case "transcribe":
      return <TranscribeArt text={art.transcribe} />;
    case "check":
      return <CheckArt text={art.check} />;
    case "privacy":
      return <PrivacyArt text={art.privacy} />;
    case "coding":
      return <CodingArt text={art.coding} />;
    case "export":
      return <ExportArt text={art.export} />;
    case "help":
      return <HelpArt text={art.help} />;
  }
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function useTicker(ms: number, still: number): number {
  const [n, setN] = useState(() => (reducedMotion() ? still : 0));
  useEffect(() => {
    if (reducedMotion()) return;
    const timer = setInterval(() => setN((v) => v + 1), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return n;
}

const WAVE = Array.from({ length: 64 }, (_, i) => {
  const v = Math.abs(Math.sin(i * 0.9) * 0.55 + Math.sin(i * 0.37 + 1) * 0.35 + Math.sin(i * 2.3) * 0.15);
  return 0.18 + Math.min(1, v) * 0.82;
});

function Wave({ played, className }: { played: number; className?: string }) {
  return (
    <div className={cx("flex h-9 items-center justify-between", className)}>
      {WAVE.map((h, i) => (
        <span
          key={i}
          className={cx("w-[3px] shrink-0 rounded-full transition-colors duration-200", i / WAVE.length < played ? "bg-accent" : "bg-line-strong")}
          style={{ height: `${h * 100}%` }}
        />
      ))}
    </div>
  );
}

function TranscribeArt({ text }: { text: TutorialArtText["transcribe"] }) {
  const icons = [<Mic key="m" />, <Globe key="g" />, <Layers key="b" />, <FolderSync key="w" />];
  return (
    <div className="flex w-full max-w-[584px] flex-col gap-2.5" aria-hidden>
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-soft px-2.5 py-1 text-[11.5px] font-medium text-ok">
          <ShieldCheck className="size-3.5" />
          {text.offline}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {text.cards.map((card, i) => (
          <div key={card.title} className="anim-drop flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-card" style={{ animationDelay: `${i * 70}ms` }}>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent [&>svg]:size-4">{icons[i]}</span>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold">{card.title}</div>
              <div className="truncate text-[11.5px] text-fg-2">{card.detail}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CheckArt({ text }: { text: TutorialArtText["check"] }) {
  const { words } = text;
  const n = useTicker(380, 3);
  const playing = n % words.length;
  return (
    <div className="w-full max-w-[584px] rounded-xl border border-line bg-surface px-5 py-4 shadow-card" aria-hidden>
      <div className="relative">
        <Wave played={(playing + 0.5) / words.length} />
        <span
          className="absolute -inset-y-1 w-0.5 rounded-full bg-accent transition-[left] duration-300 ease-linear"
          style={{ left: `${((playing + 0.5) / words.length) * 100}%` }}
        />
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-3">
        <p className="text-[14px] leading-relaxed text-fg">
          {words.map((w, i) => {
            const isUncertain = w === text.uncertain;
            const isPlaying = i === playing;
            return (
              <Fragment key={i}>
                <span
                  className="relative rounded-[3px] px-0.5 transition-colors duration-100"
                  style={
                    isPlaying
                      ? { background: "var(--play)", boxShadow: "0 0 0 2px var(--play)" }
                      : isUncertain
                        ? { background: "var(--warn-soft)" }
                        : undefined
                  }
                >
                  {w}
                  {i === 0 && <MousePointer2 className="pointer-events-none absolute top-[62%] left-[48%] size-[17px] fill-fg text-surface drop-shadow-sm" />}
                </span>{" "}
              </Fragment>
            );
          })}
          <span className="text-[13px] text-tag italic">{text.tag}</span>
        </p>
        <span className="shrink-0 text-[11px] font-medium text-accent">{text.synced}</span>
      </div>
    </div>
  );
}

function PrivacyArt({ text }: { text: TutorialArtText["privacy"] }) {
  return (
    <div className="grid w-full max-w-[584px] grid-cols-2 gap-3" aria-hidden>
      <div className="flex flex-col justify-between rounded-xl border border-line bg-surface p-3.5 shadow-card">
        <div className="flex items-center gap-2 text-[12px] font-semibold text-fg">
          <ShieldCheck className="size-4 text-ok" />
          {text.pseudoTitle}
        </div>
        <div className="my-2.5 flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-[13px]">
          <span className="text-muted line-through">{text.pseudoFrom}</span>
          <span className="text-muted">→</span>
          <span className="font-semibold text-accent">{text.pseudoTo}</span>
        </div>
        <div className="text-[11.5px] text-muted">{text.pseudoNote}</div>
      </div>

      <div className="flex flex-col justify-between rounded-xl border border-line bg-surface p-3.5 shadow-card">
        <div className="flex items-center justify-between text-[12px] font-semibold text-fg">
          <span className="flex items-center gap-1.5">
            <Quote className="size-3.5 text-accent" />
            {text.quoteTitle}
          </span>
          <Volume2 className="size-3.5 text-muted" />
        </div>
        <p className="my-2 text-[12.5px] leading-snug text-fg-2 italic">{text.quoteLine}</p>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">{text.voiceBadge}</span>
          <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-fg-2">{text.bleepBadge}</span>
        </div>
      </div>
    </div>
  );
}

function CodingArt({ text }: { text: TutorialArtText["coding"] }) {
  return (
    <div className="flex w-full max-w-[584px] flex-col gap-2.5" aria-hidden>
      <div className="rounded-xl border border-line bg-surface px-4 py-3 shadow-card">
        <div className="grid grid-cols-[40px_minmax(0,1fr)] gap-x-2.5">
          <span className="text-right text-[12px] leading-[1.7] font-semibold" style={{ color: "var(--sp2)" }}>
            {text.speaker}
          </span>
          <p className="border-l-2 pl-2.5 text-[13px] leading-[1.7] text-fg" style={{ borderColor: "color-mix(in srgb, var(--sp2) 28%, transparent)" }}>
            <span className="rounded bg-accent-soft px-1">{text.part1}</span>{" "}
            <span className="rounded bg-ok-soft px-1">{text.part2}</span>
          </p>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5 pl-[50px]">
          <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[11.5px] font-medium text-accent">
            <Tags className="size-3" />
            {text.code1}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-2.5 py-0.5 text-[11.5px] font-medium text-ok">
            <Tags className="size-3" />
            {text.code2}
          </span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-[12px] font-medium text-fg-2 shadow-card">
          <Sparkles className="size-3.5 shrink-0 text-accent" />
          <span className="truncate">{text.llm}</span>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-[12px] font-medium text-fg-2 shadow-card">
          <Users className="size-3.5 shrink-0 text-accent" />
          <span className="truncate">{text.coders}</span>
        </div>
      </div>
    </div>
  );
}

function ExportArt({ text }: { text: TutorialArtText["export"] }) {
  return (
    <div className="flex w-full max-w-[584px] flex-col gap-2.5" aria-hidden>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {text.formats.map((name, i) => (
          <span
            key={name}
            className="anim-drop inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[12.5px] font-semibold shadow-card"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <Download className="size-3.5 text-accent" />
            {name}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-card">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <FileArchive className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-[12.5px] font-semibold">{text.shareTitle}</div>
            <div className="truncate text-[11.5px] text-fg-2">{text.shareDetail}</div>
          </div>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-card">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <FileText className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-[12.5px] font-semibold">{text.importTitle}</div>
            <div className="truncate text-[11.5px] text-fg-2">{text.importDetail}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function HelpArt({ text }: { text: TutorialArtText["help"] }) {
  return (
    <div className="grid w-full max-w-[584px] grid-cols-[176px_minmax(0,1fr)] overflow-hidden rounded-xl border border-line bg-surface shadow-card" aria-hidden>
      <div className="flex flex-col gap-1.5 border-r border-line bg-surface-2/60 p-2.5">
        <div className="flex items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1 text-[11px] text-muted">
          <Search className="size-3 shrink-0" />
          <span className="truncate">{text.search}</span>
        </div>
        <div className="mt-0.5 flex flex-col gap-0.5">
          {text.sections.map((s, i) => (
            <div key={s} className={cx("truncate rounded px-2 py-1 text-[11.5px]", i === 2 ? "bg-accent-soft font-medium text-accent" : "text-fg-2")}>
              {s}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col justify-center gap-2.5 p-3.5">
        <div className="flex items-center gap-1.5 text-[14px] font-semibold">
          <BookOpen className="size-4 text-accent" />
          {text.articleTitle}
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-accent/25 bg-accent-soft px-2.5 py-1.5 text-[11.5px] font-medium text-accent">
          <GraduationCap className="size-3.5 shrink-0" />
          {text.beginnerBadge}
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-[11.5px] font-medium text-fg-2">
          <Zap className="size-3.5 shrink-0" />
          {text.expertBadge}
        </div>
      </div>
    </div>
  );
}
