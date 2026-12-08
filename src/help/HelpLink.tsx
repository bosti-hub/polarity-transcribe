// Small controls that open a specific topic in the manual, plus the mapping from the current
// screen to its topic (for ⌘? / Help > Manual in the menu bar).

import { CircleHelp } from "lucide-react";
import { IconButton, cx } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { useApp, type Route } from "@/lib/store";

/** The manual topic for the screen the user is currently on, or undefined for the hub. */
export function topicForRoute(route: Route): string | undefined {
  switch (route.name) {
    case "record":
      return "record-online";
    case "batch":
      return "record-batch";
    case "setup":
      return "transcribe-options";
    case "progress":
      return "transcribe-queue";
    case "editor":
      return "check-editor";
    case "settings":
      return "ref-settings";
    case "home":
    case "help":
      return undefined;
  }
}

/** A "?" icon button for a screen header, opening the screen's topic in the manual. */
export function HelpButton({
  topic,
  anchor,
  onOpen,
}: {
  topic: string;
  anchor?: string;
  onOpen?: (topic: string, anchor?: string) => void;
}) {
  const t = useT();
  const open = () => {
    if (onOpen) onOpen(topic, anchor);
    else useApp.getState().go({ name: "help", topic, anchor });
  };
  return (
    <IconButton label={t("help.moreLabel")} onClick={open}>
      <CircleHelp className="size-[18px]" />
    </IconButton>
  );
}

/** A quiet inline "More help" link for panels, dialogs and tips. */
export function HelpLink({
  topic,
  anchor,
  label,
  onOpen,
  className,
}: {
  topic: string;
  anchor?: string;
  label?: string;
  onOpen?: (topic: string, anchor?: string) => void;
  className?: string;
}) {
  const t = useT();
  const open = () => {
    if (onOpen) onOpen(topic, anchor);
    else useApp.getState().go({ name: "help", topic, anchor });
  };
  return (
    <button
      type="button"
      onClick={open}
      className={cx("inline-flex shrink-0 items-center gap-1 text-xs font-medium text-accent hover:underline", className)}
    >
      <CircleHelp className="size-3.5 shrink-0" />
      <span>{label ?? t("help.more")}</span>
    </button>
  );
}
