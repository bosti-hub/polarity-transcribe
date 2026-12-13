import type { Fields } from "./codingEdit";

type Write = () => Promise<unknown>;

// Each key represents a complete snapshot of one independently saved field/file.
// Keep failed writes until retry and never let an older completion clear a newer edit.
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

  flush(): Promise<boolean> {
    return this.running ??= Promise.resolve().then(async () => {
      try {
        while (this.pending.size) {
          const [key, write] = this.pending.entries().next().value!;
          await write();
          if (this.pending.get(key) === write) this.pending.delete(key);
        }
        return true;
      } catch (error) {
        this.failed(error);
        return false;
      } finally {
        this.running = undefined;
      }
    });
  }
}

let guard: (() => Promise<boolean>) | undefined;

type Sync = (id: string, fields: Fields) => void;
let syncEditor: Sync | undefined;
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

export function protectEditor(save: () => Promise<boolean>, sync?: Sync) {
  syncEditor = sync;
  guard = save;
  return () => {
    if (guard === save) { guard = undefined; syncEditor = undefined; }
  };
}

export function afterEditorSave(next: () => void) {
  const save = guard;
  if (editing) return;
  if (!save) return next();
  void save().then((ok) => {
    if (ok && !editing && guard === save) next();
  });
}

// Tauri closes the window after this handler resolves unless default is prevented.
export async function handleEditorClose(event: { preventDefault(): void }) {
  const save = guard;
  if (editing || (save && (!(await save()) || save !== guard || editing))) event.preventDefault();
}
