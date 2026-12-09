// Coding the selected words without leaving the text: a small list of the codebook next to the
// selection, the codes used last on top, with a filter. Typing a name that is not there makes it.

import { Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/components/ui";
import { codeColor, codeTree, normalizeName } from "@/lib/coding";
import { useT } from "@/lib/i18n";
import type { Code } from "@/lib/types";

interface Row {
  code: Code;
  /** "Main / Sub" for a subcode. */
  path: string;
  sub: boolean;
}

export function CodePicker({
  x,
  y,
  codes,
  recent,
  onPick,
  onCreate,
  onClose,
}: {
  x: number;
  y: number;
  codes: Code[];
  /** Ids of the codes used last, newest first. */
  recent: string[];
  onPick: (code: Code) => void;
  /** A new code with this name ("Main / Sub" makes a subcode), then coded. */
  onCreate: (name: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);

  const rows = useMemo(() => {
    const byId = new Map(codes.map((c) => [c.id, c]));
    const all: Row[] = codeTree(codes).map(({ code, sub }) => ({
      code,
      sub,
      path: sub && code.parent && byId.get(code.parent) ? `${byId.get(code.parent)!.name} / ${code.name}` : code.name,
    }));
    const q = normalizeName(query);
    if (q) return all.filter((r) => normalizeName(r.path).includes(q)).map((r) => ({ ...r, sub: false }));
    // The codes used last on top, then the whole codebook.
    const top = recent
      .map((id) => all.find((r) => r.code.id === id))
      .filter((r): r is Row => !!r)
      .slice(0, 3)
      .map((r) => ({ ...r, sub: false }));
    return [...top, ...all];
  }, [codes, recent, query]);
  const recentCount = query ? 0 : Math.min(3, recent.filter((id) => codes.some((c) => c.id === id)).length);
  const exact = rows.some((r) => normalizeName(r.path) === normalizeName(query) || normalizeName(r.code.name) === normalizeName(query));
  const canCreate = !!query.trim() && !exact;
  const count = rows.length + (canCreate ? 1 : 0);

  useEffect(() => setIndex(0), [query]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({ left: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) });
  }, [x, y, rows.length]);
  useEffect(() => {
    const close = () => onClose();
    // Scrolling the list itself keeps it open; scrolling the text moves the selection away, so closes it.
    const wheel = (e: WheelEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    // Registered after the opening click has finished.
    const id = window.setTimeout(() => {
      window.addEventListener("pointerdown", close);
      window.addEventListener("wheel", wheel, { passive: true });
    });
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("wheel", wheel);
    };
  }, [onClose]);
  useEffect(() => {
    ref.current?.querySelector(`[data-i="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const choose = (i: number) => {
    if (i < rows.length) onPick(rows[i].code);
    else if (canCreate) onCreate(query.trim());
  };

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={t("coding.pickTitle")}
      className="anim-pop fixed z-50 flex w-64 flex-col rounded-xl border border-line bg-surface p-1 shadow-pop"
      style={{ left: pos.left, top: pos.top }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          else if (e.key === "ArrowDown") {
            e.preventDefault();
            setIndex((i) => Math.min(count - 1, i + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setIndex((i) => Math.max(0, i - 1));
          } else if (e.key === "Enter") {
            e.preventDefault();
            choose(index);
          }
        }}
        placeholder={t("coding.pickPlaceholder")}
        aria-label={t("coding.pickPlaceholder")}
        className="mb-1 h-8 rounded-lg border border-line-strong bg-surface px-2.5 text-sm outline-none focus:border-accent"
      />
      <div role="listbox" className="flex max-h-80 flex-col overflow-y-auto overscroll-contain">
        {rows.length === 0 && !canCreate && <p className="px-2.5 py-2 text-xs text-muted">{t("coding.empty")}</p>}
        {rows.map((r, i) => (
          <div key={`${i < recentCount ? "r" : "a"}${r.code.id}`}>
            {i === 0 && recentCount > 0 && <p className="px-2.5 pt-1 pb-0.5 text-[11px] font-semibold text-muted">{t("coding.pickRecent")}</p>}
            {i === recentCount && recentCount > 0 && <div className="my-1 h-px bg-line" />}
            <button
              data-i={i}
              role="option"
              aria-selected={i === index}
              onMouseEnter={() => setIndex(i)}
              onClick={() => choose(i)}
              className={cx("flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm", r.sub && "pl-6", i === index && "bg-surface-3")}
              title={r.code.description || undefined}
            >
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: codeColor(r.code) }} />
              <span className="truncate">{i < recentCount || query ? r.path : r.code.name}</span>
            </button>
          </div>
        ))}
        {canCreate && (
          <button
            data-i={rows.length}
            role="option"
            aria-selected={index === rows.length}
            onMouseEnter={() => setIndex(rows.length)}
            onClick={() => choose(rows.length)}
            className={cx("flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm text-fg-2", index === rows.length && "bg-surface-3")}
          >
            <Plus className="size-3.5 shrink-0" />
            <span className="truncate">{t("coding.pickNew", { name: query.trim() })}</span>
          </button>
        )}
      </div>
    </div>
  );
}
