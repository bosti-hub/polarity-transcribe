import type { Fields } from "./codingEdit";

type Write = () => Promise<unknown>;

// Each key represents a complete snapshot of one independently saved field/file.
// Keep failed writes until retry and never let an older completion clear a newer edit.
// The text ("transcript") does not depend on the codes, quotes or rules, so one of those that
// keeps failing (a damaged extras.json, say) must not hold it back. The others keep their order:
// codings are not written before the codes they use.
const TEXT = "transcript";

export class EditorSaves {
  private pending = new Map<string, Write>();
  private running?: Promise<boolean>;

  constructor(private readonly failed: (error: unknown) => void) {}

  put(key: string, write: Write) {
    this.pending.set(key, write);
  }

  get dirty() {
    return this.pending.size > 0;
  }

  /** Give up on the changes that could not be saved; only when the researcher chose to. */
  discard() {
    this.pending.clear();
  }

  flush(): Promise<boolean> {
    return this.running ??= Promise.resolve().then(async () => {
      let key = "";
      try {
        while (this.pending.size) await this.write((key = this.pending.keys().next().value!));
        return true;
      } catch (error) {
        if (key !== TEXT) await this.write(TEXT).catch(() => {});
        this.failed(error);
        return false;
      } finally {
        this.running = undefined;
      }
    });
  }

  private async write(key: string) {
    const write = this.pending.get(key);
    if (!write) return;
    await write();
    if (this.pending.get(key) === write) this.pending.delete(key);
  }
}

/**
 * Memos, descriptions, notes and names are saved when their field loses the focus. Leaving with the
 * keyboard (⌘Q, ⌘, for the settings) or closing the window does not move the focus, so do that first.
 */
function commitField() {
  const field = typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null);
  if (field && /^(INPUT|TEXTAREA)$/.test(field.tagName)) field.blur();
}

let guard: (() => Promise<boolean>) | undefined;

type Sync = (id: string, fields: Fields) => void;
let syncEditor: Sync | undefined;
type Blocked = (leave: () => void) => void;
let onBlocked: Blocked | undefined;
let editing = false;

export async function withEditorSaved<T>(action: (sync?: Sync) => Promise<T>): Promise<T> {
  if (editing) throw new Error("A study edit is in progress.");
  editing = true;
  const body = typeof document === "undefined" ? undefined : document.body;
  const wasInert = body?.inert;
  try {
    if (body) body.inert = true;
    if (guard && !(await guard())) throw new Error("Save the interview before changing the study.");
    return await action(syncEditor);
  } finally {
    if (body) body.inert = !!wasInert;
    editing = false;
  }
}

/** `blocked` is told when leaving failed because saving did, with what would still leave. */
export function protectEditor(save: () => Promise<boolean>, sync?: Sync, blocked?: Blocked) {
  syncEditor = sync;
  onBlocked = blocked;
  guard = save;
  return () => {
    if (guard === save) { guard = undefined; syncEditor = undefined; onBlocked = undefined; }
  };
}

export function afterEditorSave(next: () => void) {
  const save = guard;
  if (editing) return;
  commitField();
  if (!save) return next();
  void save().then((ok) => {
    if (editing || guard !== save) return;
    if (ok) next();
    else onBlocked?.(next);
  });
}

// Tauri closes the window after this handler resolves unless default is prevented.
// `close` closes it all the same, for when the researcher chooses that after a failed save.
export async function handleEditorClose(event: { preventDefault(): void }, close: () => void = () => {}) {
  if (editing) return event.preventDefault();
  commitField();
  const save = guard;
  if (!save) return;
  const ok = await save();
  const current = save === guard && !editing;
  if (ok && current) return;
  event.preventDefault();
  if (!ok && current) onBlocked?.(close);
}
