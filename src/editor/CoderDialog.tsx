// Asked once, the first time someone codes: their name as a coder, stored with each coding so
// the work of two coders can be compared and merged later. It can be skipped, and changed in
// Settings.

import { useEffect, useState } from "react";
import { Button, Dialog, TextInput } from "@/components/ui";
import { useT } from "@/lib/i18n";
import type { Code } from "@/lib/types";

export function CoderDialog({ code, onDone }: { code: Code | null; onDone: (name: string) => void }) {
  const t = useT();
  const [name, setName] = useState("");
  useEffect(() => setName(""), [code]);
  return (
    <Dialog
      open={code !== null}
      onOpenChange={(o) => !o && onDone("")}
      title={t("coding.askTitle")}
      description={t("coding.askBody")}
      footer={
        <>
          <Button variant="ghost" onClick={() => onDone("")}>
            {t("coding.askSkip")}
          </Button>
          <Button onClick={() => onDone(name.trim())} disabled={!name.trim()}>
            {t("coding.askSave")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onDone(name.trim());
        }}
      >
        <TextInput autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t("coding.coderPlaceholder")} aria-label={t("coding.coder")} />
      </form>
    </Dialog>
  );
}
