import type { Item, Paragraph, Transcript } from "../lib/types";
import { formatClock, itemText, speakerName } from "../lib/transcript";
import { headerFields, labelsTurns, type RenderOptions } from "./common";

/** Id of the element that holds the printable copy while the print dialog is open. */
const ROOT_ID = "pt-print-root";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Styles of the printable copy. Everything else in the window is hidden while printing, so the
 * app itself (a fixed-height, scrolling layout) never ends up on paper. The font stack is the
 * system's: the operating system falls back per script, which covers Cyrillic, Greek,
 * Devanagari and Vietnamese without bundling a font.
 */
const STYLE = `
#${ROOT_ID} { display: none; }
@media print {
  @page { size: A4; margin: 20mm 18mm; @bottom-center { content: counter(page); font: 9pt system-ui, sans-serif; color: #808080; } }
  html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
  body.pt-printing > :not(#${ROOT_ID}) { display: none !important; }
  body.pt-printing #${ROOT_ID} { display: block; }
}
#${ROOT_ID} {
  font-family: system-ui, -apple-system, "Segoe UI", "Noto Sans", "Helvetica Neue", Arial, sans-serif;
  font-size: 11pt; line-height: 1.5; color: #1a1a1a;
}
#${ROOT_ID} h1 { font-size: 20pt; line-height: 1.2; margin: 0 0 10pt; color: #0f766e; break-after: avoid; }
#${ROOT_ID} dl { display: grid; grid-template-columns: max-content 1fr; gap: 1pt 12pt; margin: 0 0 16pt; padding-bottom: 10pt; border-bottom: 0.75pt solid #c8c8c8; font-size: 10pt; }
#${ROOT_ID} dt { color: #808080; }
#${ROOT_ID} dd { margin: 0; }
#${ROOT_ID} .turn { display: block; position: relative; margin: 0 0 9pt; orphans: 3; widows: 3; }
#${ROOT_ID} .turn.numbered { padding-left: 32pt; }
#${ROOT_ID} .num { position: absolute; left: 0; top: 0; width: 24pt; color: #808080; text-align: right; }
#${ROOT_ID} .body { overflow-wrap: anywhere; }
#${ROOT_ID} .head { break-after: avoid; }
#${ROOT_ID} .who { font-weight: 600; }
#${ROOT_ID} .time { color: #808080; font-size: 9pt; margin-inline-start: 4pt; font-variant-numeric: tabular-nums; }
#${ROOT_ID} .filler { color: #808080; }
#${ROOT_ID} .note { color: #0f766e; font-style: italic; }
`;

function itemHtml(item: Item, transcript: Transcript): string {
  const text = escapeHtml(itemText(item, transcript));
  if (item.k === "w") return item.f ? `<span class="filler">${text}</span>` : text;
  return `<span class="note">${text}</span>`;
}

function turnHtml(p: Paragraph, index: number, transcript: Transcript, options: RenderOptions, named: boolean): string {
  const numbered = options.numbering !== "none";
  const number = numbered ? `<div class="num">${index + 1}.</div>` : "";
  const who = named ? `<span class="who">${escapeHtml(speakerName(transcript, p.speaker))}</span>` : "";
  const time = options.timestamps ? `<span class="time">${formatClock(p.start)}</span>` : "";
  const label = who || time ? `<div class="head">${who}${time}</div>` : "";
  return `<div class="${numbered ? "turn numbered" : "turn"}">${number}<div class="body">${label}<div>${p.items.map((it) => itemHtml(it, transcript)).join(" ")}</div></div></div>`;
}

/**
 * The transcript as a printable HTML fragment: title, header fields, then one block per turn.
 * Same content and options as the Word export (timestamps, numbering by turn).
 */
export function toPrintHtml(transcript: Transcript, options: RenderOptions): string {
  const named = labelsTurns(transcript);
  const header = headerFields(transcript, options)
    .map((f) => `<dt>${escapeHtml(f.label)}</dt><dd>${escapeHtml(f.value)}</dd>`)
    .join("");
  const turns = transcript.paragraphs.map((p, i) => turnHtml(p, i, transcript, options, named)).join("\n");
  return `<style>${STYLE}</style><div id="${ROOT_ID}" lang="${transcript.language}"><h1>${escapeHtml(options.projectName)}</h1><dl>${header}</dl>${turns}</div>`;
}

let savedTitle: string | null = null;
let disarmCleanup: (() => void) | null = null;

/** Removes a printable copy left from an earlier print and restores the window title. */
function removePrintable() {
  disarmCleanup?.();
  disarmCleanup = null;
  document.body.classList.remove("pt-printing");
  document.getElementById(ROOT_ID)?.remove();
  document.getElementById(`${ROOT_ID}-style`)?.remove();
  if (savedTitle !== null) {
    document.title = savedTitle;
    savedTitle = null;
  }
}

/**
 * Opens the system print dialog for a fragment from `toPrintHtml`. The fragment goes into the
 * app's own document, with everything else hidden by a print stylesheet, instead of into a
 * hidden iframe: on macOS the webview prints its main page (Tauri's `window.print` calls
 * WKWebView's print operation), which would ignore an iframe's content. The same code also
 * works in a plain browser. On macOS, `afterprint` never fires when the print sheet closes, so
 * we also clean up once the user returns focus or interacts with the window again.
 */
export async function printHtml(fragment: string, title?: string): Promise<void> {
  removePrintable();
  const holder = document.createElement("div");
  holder.innerHTML = fragment;
  const style = holder.querySelector("style");
  if (style) {
    style.id = `${ROOT_ID}-style`;
    document.head.appendChild(style);
  }
  const root = holder.firstElementChild as HTMLElement | null;
  if (!root) return;
  if (title) {
    savedTitle = document.title;
    document.title = title;
  }
  document.body.appendChild(root);
  document.body.classList.add("pt-printing");
  const cleanup = () => removePrintable();
  window.addEventListener("afterprint", cleanup, { once: true });
  let armTimer: number | undefined;
  disarmCleanup = () => {
    window.clearTimeout(armTimer);
    window.removeEventListener("afterprint", cleanup);
    window.removeEventListener("focus", cleanup);
    window.removeEventListener("pointerdown", cleanup, true);
    window.removeEventListener("keydown", cleanup, true);
  };
  // Let the browser lay the copy out (and load fonts) before the dialog takes its snapshot.
  await document.fonts?.ready;
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  try {
    // Tauri's macOS override returns a promise that fails when the app may not print.
    const result: unknown = window.print();
    if (result instanceof Promise) await result;
    // Fallback for macOS WKWebView where `afterprint` never fires after the print sheet closes.
    armTimer = window.setTimeout(() => {
      if (!document.getElementById(ROOT_ID)) return;
      window.addEventListener("focus", cleanup, { once: true });
      window.addEventListener("pointerdown", cleanup, { once: true, capture: true });
      window.addEventListener("keydown", cleanup, { once: true, capture: true });
    }, 500);
  } catch (e) {
    removePrintable();
    throw e;
  }
}
