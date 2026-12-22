// QA harness: globals the app expects from a browser.
import { vi } from "vitest";
const store = new Map<string, string>();
const localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size;
  },
};
vi.stubGlobal("localStorage", localStorage);
vi.stubGlobal("window", Object.assign(Object.create(globalThis), { localStorage, setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} }));
vi.stubGlobal("document", { addEventListener() {}, removeEventListener() {}, documentElement: { lang: "" } });
