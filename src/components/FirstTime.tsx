// A short explanation shown the first time a part of the app is used, until it is dismissed
// (remembered in this browser profile).

import { Lightbulb, X } from "lucide-react";
import { useState } from "react";
import { HelpLink } from "@/help/HelpLink";
import { useT } from "@/lib/i18n";

export function FirstTime({
  id,
  text,
  topic,
  onHelp,
}: {
  id: string;
  text: string;
  /** Optional manual topic for a "More help" link right inside the tip. */
  topic?: string;
  onHelp?: (topic: string) => void;
}) {
  const t = useT();
  const key = `pt.tip.${id}`;
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(key) !== "seen";
    } catch {
      return true;
    }
  });
  if (!open) return null;
  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(key, "seen");
    } catch {
      // Remembering is a convenience.
    }
  };
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-accent/30 bg-accent-soft px-3 py-2.5 text-[13px] leading-relaxed text-fg">
      <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent" />
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-line">{text}</p>
        {topic && <HelpLink topic={topic} onOpen={onHelp ? (t) => onHelp(t) : undefined} className="mt-1.5" />}
      </div>
      <button type="button" onClick={close} aria-label={t("tips.dismiss")} className="-mr-1 rounded p-0.5 text-muted hover:bg-surface-3 hover:text-fg">
        <X className="size-3.5" />
      </button>
    </div>
  );
}
