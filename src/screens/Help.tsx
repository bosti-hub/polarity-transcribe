// The manual: a list of topics on the left (with search), the topic on the right. What is in it
// comes from the files in src/help/content; this screen only shows them.

import { ArrowLeft, ArrowRight, AudioLines, BookOpen, Bot, ChevronRight, FolderTree, Lightbulb, Mic, PenLine, Quote, Rocket, Search, Share2, ShieldCheck, Tags, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Frame } from "@/components/Frame";
import { Button, cx } from "@/components/ui";
import { Article } from "@/help/Article";
import { CATEGORIES } from "@/help/categories";
import type { HelpCategory } from "@/help/categories";
import { registry } from "@/help/content";
import { GuideButton } from "@/help/GuideButton";
import { LevelSwitch } from "@/help/LevelSwitch";
import { blocksOf, neighbours, textOf, topicsIn } from "@/help/registry";
import type { Topic } from "@/help/registry";
import { searchTopics } from "@/help/search";
import { lookupKey, useT } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { HelpLevel, Language } from "@/lib/types";

const ICONS: Record<HelpCategory["icon"], ReactNode> = {
  rocket: <Rocket />,
  mic: <Mic />,
  audio: <AudioLines />,
  pen: <PenLine />,
  shield: <ShieldCheck />,
  quote: <Quote />,
  tag: <Tags />,
  folders: <FolderTree />,
  share: <Share2 />,
  book: <BookOpen />,
  bot: <Bot />,
};

export function HelpScreen() {
  const t = useT();
  const lang = useApp((s) => s.settings.uiLanguage);
  const level = useApp((s) => s.settings.helpLevel);
  const route = useApp((s) => s.route);
  const initial = route.name === "help" ? route : { name: "help" as const };

  const [topicId, setTopicId] = useState<string | null>(initial.topic && registry.byId.has(initial.topic) ? initial.topic : null);
  const [anchor, setAnchor] = useState<string | undefined>(initial.anchor);
  const [query, setQuery] = useState("");
  const mainRef = useRef<HTMLDivElement>(null);

  const open = (id: string | null, at?: string) => {
    setQuery("");
    setTopicId(id && registry.byId.has(id) ? id : null);
    setAnchor(at);
  };

  // Opened again from elsewhere (for example a "More help" link) while already here.
  useEffect(() => {
    if (route.name === "help" && route.topic) open(route.topic, route.anchor);
  }, [route]);

  const topic = topicId ? (registry.byId.get(topicId) ?? null) : null;
  const hits = useMemo(
    // Labels as the article shows them, so "Instellingen" finds the topics that name the button.
    () => searchTopics(registry, lang, query, (key) => (lookupKey(lang, key) ?? key).replace(/\{n\}/g, "…")),
    [lang, query],
  );
  const searching = query.trim().length > 0;

  // To the heading asked for, or to the top of a new topic.
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    if (anchor) {
      const el = document.getElementById(`help-${anchor}`);
      if (el) {
        el.scrollIntoView({ block: "start" });
        return;
      }
    }
    main.scrollTo({ top: 0 });
  }, [topicId, anchor, searching]);

  return (
    <Frame title={t("help.title")} onBack={() => useApp.getState().goBack()} bodyClassName="flex min-h-0 flex-1">
      <nav aria-label={t("help.navLabel")} className="flex w-72 shrink-0 flex-col border-r border-line bg-surface">
        <div className="p-3">
          <label className="relative block">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setQuery("")}
              placeholder={t("help.search")}
              aria-label={t("help.search")}
              className="h-9 w-full rounded-lg border border-line-strong bg-surface-2 pr-8 pl-8 text-[13px] outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label={t("common.close")} className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 text-muted hover:bg-surface-3 hover:text-fg">
                <X className="size-3.5" />
              </button>
            )}
          </label>
        </div>
        <TopicList current={topic} lang={lang} onOpen={(id) => open(id)} onHome={() => open(null)} />
      </nav>

      <div ref={mainRef} className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-8 py-8">
          {searching ? (
            <Results hits={hits} query={query} lang={lang} onOpen={(id) => open(id)} onClear={() => open(null)} />
          ) : topic ? (
            <TopicPage topic={topic} lang={lang} level={level} onOpen={open} />
          ) : (
            <Hub lang={lang} onOpen={(id) => open(id)} />
          )}
        </div>
      </div>
    </Frame>
  );
}

// ------------------------------------------------------------------ navigation

function TopicList({ current, lang, onOpen, onHome }: { current: Topic | null; lang: Language; onOpen: (id: string) => void; onHome: () => void }) {
  const t = useT();
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => (current ? { [current.category]: true } : { start: true }));
  // Opening a topic opens its section.
  useEffect(() => {
    if (current) setExpanded((e) => (e[current.category] ? e : { ...e, [current.category]: true }));
  }, [current]);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
      <button
        type="button"
        onClick={onHome}
        aria-current={current === null ? "page" : undefined}
        className={cx("mb-1 flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-[13px] font-medium", current === null ? "bg-accent-soft text-accent" : "text-fg-2 hover:bg-surface-3 hover:text-fg")}
      >
        <BookOpen className="size-4" />
        {t("help.allTopics")}
      </button>
      {CATEGORIES.map((c) => {
        const topics = topicsIn(registry, c.id);
        if (topics.length === 0) return null;
        const isOpen = expanded[c.id] === true;
        return (
          <div key={c.id} className="mt-0.5">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setExpanded((e) => ({ ...e, [c.id]: !isOpen }))}
              className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-[13px] font-semibold text-fg hover:bg-surface-3 [&>svg:first-child]:size-4 [&>svg:first-child]:text-muted"
            >
              {ICONS[c.icon]}
              <span className="min-w-0 flex-1 truncate">{c.title[lang]}</span>
              <ChevronRight className={cx("size-3.5 text-muted transition-transform", isOpen && "rotate-90")} />
            </button>
            {isOpen && (
              <ul className="mt-0.5 mb-1.5 ml-[18px] flex flex-col border-l border-line pl-1.5">
                {topics.map((topic) => {
                  const active = current?.id === topic.id;
                  return (
                    <li key={topic.id}>
                      <button
                        type="button"
                        aria-current={active ? "page" : undefined}
                        onClick={() => onOpen(topic.id)}
                        className={cx("w-full rounded-md px-2 py-1 text-left text-[13px] leading-snug", active ? "bg-accent-soft font-medium text-accent" : "text-fg-2 hover:bg-surface-3 hover:text-fg")}
                      >
                        {textOf(topic, lang).title}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ pages

const LEARNING_PATH = ["start-what-is", "start-first-interview", "check-editor", "coding-what-is", "export-formats"] as const;

function Hub({ lang, onOpen }: { lang: Language; onOpen: (id: string) => void }) {
  const t = useT();
  const pathTopics = LEARNING_PATH.map((id) => registry.byId.get(id)).filter((topic): topic is Topic => !!topic);
  return (
    <div>
      <h1 className="text-[24px] font-semibold tracking-tight">{t("help.title")}</h1>
      <p className="mt-1.5 text-[14.5px] leading-relaxed text-fg-2">{t("help.intro")}</p>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-5 py-3.5 shadow-card">
        <LevelSwitch />
        <div className="flex flex-wrap items-center gap-2">
          <GuideButton registry={registry} lang={lang} />
          <Button size="sm" variant="ghost" onClick={() => useApp.getState().setTutorialOpen(true)}>
            <Lightbulb className="size-4" />
            {t("tutorial.openLong")}
          </Button>
        </div>
      </div>

      {pathTopics.length > 0 && (
        <section className="mt-5 rounded-2xl border border-accent/25 bg-accent-soft px-5 py-4">
          <div className="text-[12px] font-semibold tracking-wide text-accent uppercase">{t("help.startHere")}</div>
          <ol className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-2">
            {pathTopics.map((topic, i) => (
              <li key={topic.id} className="flex items-center gap-1.5">
                {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-muted" aria-hidden />}
                <button
                  type="button"
                  onClick={() => onOpen(topic.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 text-[13px] font-medium text-fg shadow-card hover:border-accent/50 hover:text-accent"
                >
                  <span className="text-[11.5px] font-semibold text-accent tabular-nums">{i + 1}</span>
                  <span>{textOf(topic, lang).title}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {CATEGORIES.map((c) => {
          const topics = topicsIn(registry, c.id);
          if (topics.length === 0) return null;
          return (
            <section key={c.id} className={cx("rounded-2xl border bg-surface p-4 shadow-card", c.id === "start" ? "border-accent/40 sm:col-span-2" : "border-line")}>
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent [&>svg]:size-[18px]">{ICONS[c.icon]}</span>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold tracking-tight">{c.title[lang]}</h2>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{c.blurb[lang]}</p>
                </div>
              </div>
              <ul className={cx("mt-3 flex flex-col gap-0.5 text-[13px]", c.id === "start" && "sm:grid sm:grid-cols-2 sm:gap-x-4")}>
                {topics.map((topic) => (
                  <li key={topic.id}>
                    <button type="button" onClick={() => onOpen(topic.id)} className="w-full rounded-md px-2 py-1 text-left text-fg-2 hover:bg-surface-3 hover:text-accent">
                      {textOf(topic, lang).title}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Results({ hits, query, lang, onOpen, onClear }: { hits: ReturnType<typeof searchTopics>; query: string; lang: Language; onOpen: (id: string) => void; onClear: () => void }) {
  const t = useT();
  return (
    <div>
      <h1 className="text-[20px] font-semibold tracking-tight">{hits.length > 0 ? t("help.results", { n: hits.length }) : t("help.title")}</h1>
      {hits.length === 0 ? (
        <div className="mt-3 text-[14px] leading-relaxed text-fg-2">
          <p>{t("help.noResults", { q: query.trim() })}</p>
          <Button className="mt-3" size="sm" variant="secondary" onClick={onClear}>
            {t("help.allTopics")}
          </Button>
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {hits.map(({ topic, snippet }) => {
            const text = textOf(topic, lang);
            const category = CATEGORIES.find((c) => c.id === topic.category);
            return (
              <li key={topic.id}>
                <button type="button" onClick={() => onOpen(topic.id)} className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-left shadow-card hover:border-accent/50">
                  <div className="text-[11.5px] text-muted">{category?.title[lang]}</div>
                  <div className="text-[14.5px] font-semibold tracking-tight">{text.title}</div>
                  <div className="mt-0.5 text-[13px] leading-snug text-fg-2">{snippet ?? text.summary}</div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function TopicPage({ topic, lang, level, onOpen }: { topic: Topic; lang: Language; level: HelpLevel; onOpen: (id: string | null, anchor?: string) => void }) {
  const t = useT();
  const text = textOf(topic, lang);
  const category = CATEGORIES.find((c) => c.id === topic.category);
  const blocks = useMemo(() => blocksOf(topic, lang), [topic, lang]);
  const { prev, next } = neighbours(registry, topic.id);
  const related = topic.related.map((id) => registry.byId.get(id)).filter((r): r is Topic => !!r);
  return (
    <article>
      <div className="flex items-center gap-1.5 text-[12px] text-muted">
        <button type="button" onClick={() => onOpen(null)} className="hover:text-accent">
          {t("help.title")}
        </button>
        <ChevronRight className="size-3" />
        <span>{category?.title[lang]}</span>
      </div>
      <h1 className="mt-1.5 text-[26px] leading-tight font-semibold tracking-tight text-balance">{text.title}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-fg-2">{text.summary}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3 border-y border-line py-3">
        <LevelSwitch size="sm" />
        <span className="text-xs text-muted">{level === "beginner" ? t("help.levelHintBeginner") : t("help.levelHintExpert")}</span>
      </div>

      <div className="mt-2">
        <Article blocks={blocks} ctx={{ lang, level, registry, onLink: (id, at) => onOpen(id, at) }} />
      </div>

      {related.length > 0 && (
        <section className="mt-8 rounded-2xl border border-line bg-surface px-5 py-4">
          <h2 className="text-[13px] font-semibold text-fg">{t("help.related")}</h2>
          <ul className="mt-1.5 flex flex-col gap-0.5">
            {related.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => onOpen(r.id)} className="text-left text-[13.5px] font-medium text-accent hover:underline">
                  {textOf(r, lang).title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-6 flex items-stretch justify-between gap-3">
        {prev ? <PagerButton onClick={() => onOpen(prev.id)} label={t("help.prev")} title={textOf(prev, lang).title} dir="prev" /> : <span />}
        {next ? <PagerButton onClick={() => onOpen(next.id)} label={t("help.next")} title={textOf(next, lang).title} dir="next" /> : <span />}
      </div>
    </article>
  );
}

function PagerButton({ onClick, label, title, dir }: { onClick: () => void; label: string; title: string; dir: "prev" | "next" }) {
  return (
    <button type="button" onClick={onClick} className={cx("flex max-w-[48%] min-w-0 flex-col rounded-xl border border-line bg-surface px-4 py-2.5 shadow-card hover:border-accent/50", dir === "next" && "ml-auto items-end text-right")}>
      <span className="flex items-center gap-1 text-[11.5px] text-muted">
        {dir === "prev" && <ArrowLeft className="size-3" />}
        {label}
        {dir === "next" && <ArrowRight className="size-3" />}
      </span>
      <span className="max-w-full truncate text-[13.5px] font-medium">{title}</span>
    </button>
  );
}
