// Draws a parsed topic: headings, text, lists, tables and the callout blocks. Interface labels and
// shortcuts are resolved here, at the moment of drawing, so they follow the language and the
// platform and never go out of date.

import { AlertTriangle, ChevronRight, GraduationCap, Lightbulb, ShieldCheck, Zap } from "lucide-react";
import { Fragment } from "react";
import type { ReactNode } from "react";
import { Kbd, cx } from "@/components/ui";
import { lookupKey, useT } from "@/lib/i18n";
import { MOD, shortcutLabel } from "@/lib/keys";
import type { HelpLevel, Language } from "@/lib/types";
import { GuideButton } from "./GuideButton";
import { uiLabel } from "./guide";
import type { Block, CalloutKind, Inline } from "./parse";
import { textOf } from "./registry";
import type { Registry } from "./registry";
import { SHORTCUT_GROUPS } from "./shortcuts";

export interface ArticleContext {
  lang: Language;
  level: HelpLevel;
  registry: Registry;
  onLink: (topic: string, anchor?: string) => void;
}

/** A shortcut written with "Mod" in the platform's notation, as keys. */
export function ShortcutKeys({ keys }: { keys: string }) {
  const label = shortcutLabel(keys.replace(/\bMod\b/g, MOD));
  const alternatives = label.split(" / ");
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 align-baseline">
      {alternatives.map((alt, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="text-muted">/</span>}
          <Kbd>{alt}</Kbd>
        </Fragment>
      ))}
    </span>
  );
}

function Inlines({ nodes, ctx }: { nodes: Inline[]; ctx: ArticleContext }) {
  return (
    <>
      {nodes.map((n, i) => {
        switch (n.t) {
          case "text":
            return <Fragment key={i}>{n.text}</Fragment>;
          case "bold":
            return (
              <strong key={i} className="font-semibold text-fg">
                <Inlines nodes={n.children} ctx={ctx} />
              </strong>
            );
          case "italic":
            return (
              <em key={i}>
                <Inlines nodes={n.children} ctx={ctx} />
              </em>
            );
          case "code":
            return (
              <code key={i} className="rounded bg-surface-3 px-1 py-px font-mono text-[0.9em] text-fg">
                {n.text}
              </code>
            );
          case "key":
            return <ShortcutKeys key={i} keys={n.keys} />;
          case "ui": {
            const label = uiLabel(lookupKey(ctx.lang, n.key), n.key);
            return (
              <span key={i} className="rounded bg-surface-3 px-1 py-px text-[0.95em] font-medium text-fg">
                {label}
              </span>
            );
          }
          case "link": {
            const target = ctx.registry.byId.get(n.topic);
            return (
              <button
                key={i}
                type="button"
                onClick={() => ctx.onLink(n.topic, n.anchor)}
                className="cursor-pointer font-medium text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent"
              >
                {n.children.length > 0 ? <Inlines nodes={n.children} ctx={ctx} /> : target ? textOf(target, ctx.lang).title : n.topic}
              </button>
            );
          }
        }
      })}
    </>
  );
}

const CALLOUT_STYLE: Record<CalloutKind, { box: string; icon: ReactNode; title: string }> = {
  beginner: { box: "border-accent/25 bg-accent-soft", icon: <GraduationCap className="size-4 text-accent" />, title: "text-accent" },
  expert: { box: "border-line bg-surface-2", icon: <Zap className="size-4 text-fg-2" />, title: "text-fg-2" },
  tip: { box: "border-ok/30 bg-ok-soft", icon: <Lightbulb className="size-4 text-ok" />, title: "text-ok" },
  warning: { box: "border-warn/40 bg-warn-soft", icon: <AlertTriangle className="size-4 text-warn" />, title: "text-fg" },
  privacy: { box: "border-line bg-surface-2", icon: <ShieldCheck className="size-4 text-ok" />, title: "text-fg" },
};

function Callout({ kind, title, children, ctx }: { kind: CalloutKind; title?: string; children: ReactNode; ctx: ArticleContext }) {
  const t = useT();
  const style = CALLOUT_STYLE[kind];
  const heading = title ?? t(`help.kind.${kind}`);
  const head = (
    <>
      {style.icon}
      <span className={cx("min-w-0 flex-1 text-[13px] font-semibold", style.title)}>{heading}</span>
    </>
  );
  // Beginner and expert blocks are always there; the reader's level decides which one starts open.
  if (kind === "beginner" || kind === "expert") {
    const open = (kind === "beginner") === (ctx.level === "beginner");
    return (
      <details key={ctx.level} open={open} className={cx("group my-4 rounded-xl border", style.box)}>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 select-none [&::-webkit-details-marker]:hidden">
          {head}
          <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-open:rotate-90" />
        </summary>
        <div className="border-t border-line/60 px-4 py-3 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">{children}</div>
      </details>
    );
  }
  return (
    <aside className={cx("my-4 rounded-xl border px-4 py-3", style.box)}>
      <div className="flex items-center gap-2">{head}</div>
      <div className="mt-1.5 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">{children}</div>
    </aside>
  );
}

function Blocks({ blocks, ctx }: { blocks: Block[]; ctx: ArticleContext }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case "heading": {
            const cls = b.level === 2 ? "mt-8 mb-2 text-[17px] font-semibold tracking-tight" : b.level === 3 ? "mt-6 mb-1.5 text-[15px] font-semibold" : "mt-4 mb-1 text-[13.5px] font-semibold text-fg-2";
            const props = { id: `help-${b.id}`, className: cx("scroll-mt-4", cls) };
            const content = <Inlines nodes={b.inline} ctx={ctx} />;
            return b.level === 2 ? (
              <h2 key={i} {...props}>
                {content}
              </h2>
            ) : b.level === 3 ? (
              <h3 key={i} {...props}>
                {content}
              </h3>
            ) : (
              <h4 key={i} {...props}>
                {content}
              </h4>
            );
          }
          case "p":
            return (
              <p key={i} className="my-3 text-[14px] leading-relaxed text-fg-2">
                <Inlines nodes={b.inline} ctx={ctx} />
              </p>
            );
          case "list": {
            const Tag = b.ordered ? "ol" : "ul";
            return (
              <Tag key={i} className={cx("my-3 flex flex-col gap-1.5 pl-5 text-[14px] leading-relaxed text-fg-2 marker:text-muted", b.ordered ? "list-decimal marker:font-medium" : "list-disc")}>
                {b.items.map((item, j) => (
                  <li key={j} className="pl-1 [&>*]:my-1.5 [&>ol]:mt-1.5 [&>p:first-child]:mt-0 [&>p:last-child]:mb-0 [&>ul]:mt-1.5">
                    <Blocks blocks={item} ctx={ctx} />
                  </li>
                ))}
              </Tag>
            );
          }
          case "table":
            return (
              <div key={i} className="my-4 overflow-x-auto rounded-xl border border-line">
                <table className="w-full border-collapse text-left text-[13px] leading-relaxed">
                  <thead className="bg-surface-2 text-fg">
                    <tr>
                      {b.head.map((cell, j) => (
                        <th key={j} className="border-b border-line px-3 py-2 font-semibold">
                          <Inlines nodes={cell} ctx={ctx} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="text-fg-2">
                    {b.rows.map((row, j) => (
                      <tr key={j} className="border-b border-line/70 last:border-0">
                        {row.map((cell, k) => (
                          <td key={k} className="px-3 py-2 align-top">
                            <Inlines nodes={cell} ctx={ctx} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "callout":
            return (
              <Callout key={i} kind={b.kind} title={b.title} ctx={ctx}>
                <Blocks blocks={b.blocks} ctx={ctx} />
              </Callout>
            );
          case "code":
            return (
              <pre key={i} className="selectable my-3 overflow-x-auto rounded-lg bg-surface-3 px-3 py-2 font-mono text-[12.5px] leading-relaxed text-fg">
                {b.text}
              </pre>
            );
          case "generated":
            return b.name === "guide" ? (
              <div key={i} className="my-4">
                <GuideButton registry={ctx.registry} lang={ctx.lang} />
              </div>
            ) : (
              <ShortcutsTable key={i} lang={ctx.lang} />
            );
          case "hr":
            return <hr key={i} className="my-6 border-line" />;
        }
      })}
    </>
  );
}

/** The keys of the editor, always in step with src/help/shortcuts.ts. */
function ShortcutsTable({ lang }: { lang: Language }) {
  return (
    <div className="my-4 flex flex-col gap-5">
      {SHORTCUT_GROUPS.map((group) => (
        <section key={group.title.en}>
          <h3 className="mb-1.5 text-[15px] font-semibold">{group.title[lang]}</h3>
          <div className="overflow-hidden rounded-xl border border-line">
            <table className="w-full border-collapse text-left text-[13px] leading-relaxed">
              <tbody>
                {group.rows.map((row) => (
                  <tr key={row.keys} className="border-b border-line/70 last:border-0">
                    <td className="w-[44%] px-3 py-2 align-top">
                      <ShortcutKeys keys={row.keys} />
                    </td>
                    <td className="px-3 py-2 text-fg-2">{row.text[lang]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

export function Article({ blocks, ctx }: { blocks: Block[]; ctx: ArticleContext }) {
  return (
    <div className="selectable">
      <Blocks blocks={blocks} ctx={ctx} />
    </div>
  );
}
