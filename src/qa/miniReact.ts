// QA harness: runs React function components without a DOM, by installing a dispatcher of its own,
// so the dialogs' real event handlers can be driven in the node test environment.
import * as React from "react";

const internals = (React as unknown as Record<string, { H: unknown }>).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;

export interface HostNode {
  type: string;
  props: Record<string, any>;
  children: (HostNode | string)[];
}
interface Fiber {
  type: unknown;
  hooks: any[];
  kids: Map<string, Fiber>;
}

const same = (a: unknown[] | undefined | null, b: unknown[] | undefined | null) => !!a && !!b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

export class Root {
  private root: Fiber = { type: null, hooks: [], kids: new Map() };
  private dirty = false;
  private effects: (() => void)[] = [];
  private contexts = new Map<unknown, unknown>();
  tree: (HostNode | string)[] = [];
  constructor(private element: React.ReactElement) {}

  update(element: React.ReactElement) {
    this.element = element;
    this.dirty = true;
  }

  async settle() {
    for (let quiet = 0, n = 0; quiet < 4; n++) {
      if (n > 400) throw new Error("the component keeps rendering");
      if (this.dirty || n === 0) {
        this.dirty = false;
        this.effects = [];
        this.tree = this.render(this.element, this.root, "0");
        const run = this.effects;
        this.effects = [];
        for (const f of run) f();
        quiet = 0;
      } else quiet++;
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  private render(node: any, parent: Fiber, key: string): (HostNode | string)[] {
    if (node === null || node === undefined || typeof node === "boolean") return [];
    if (typeof node === "string" || typeof node === "number") return [String(node)];
    if (Array.isArray(node)) return node.flatMap((n, i) => this.render(n, parent, `${key}.${n?.key ?? i}`));
    if (typeof node[Symbol.iterator] === "function") return this.render([...node], parent, key);
    const { type, props } = node;
    if (type === React.Fragment) return this.render(props.children, parent, `${key}/f${node.key ?? ""}`);
    if (typeof type === "string") return [{ type, props, children: this.render(props.children, parent, `${key}/${type}`) }];
    const kind = type?.$$typeof?.toString() ?? "";
    if (kind.includes("react.context") || kind.includes("react.provider")) {
      const before = this.contexts.get(type);
      this.contexts.set(type, props.value);
      const out = this.render(props.children, parent, `${key}/c`);
      this.contexts.set(type, before);
      return out;
    }
    if (kind.includes("react.memo")) return this.render({ ...node, type: type.type }, parent, key);
    const fn = kind.includes("react.forward_ref") ? (p: any) => type.render(p, null) : type;
    const id = `${key}/${node.key ?? ""}`;
    let fiber = parent.kids.get(id);
    if (!fiber || fiber.type !== type) {
      fiber = { type, hooks: [], kids: new Map() };
      parent.kids.set(id, fiber);
    }
    const out = this.call(fn, props, fiber);
    return this.render(out, fiber, "0");
  }

  private call(fn: (p: any) => any, props: any, fiber: Fiber) {
    let i = 0;
    const slot = <T>(make: () => T): T => {
      if (i >= fiber.hooks.length) fiber.hooks.push(make());
      return fiber.hooks[i++];
    };
    const memo = (f: () => unknown, deps?: unknown[]) => {
      const s = slot(() => ({ deps: null as unknown[] | null, value: undefined as unknown }));
      if (!same(s.deps, deps)) {
        s.value = f();
        s.deps = deps ?? null;
      }
      return s.value;
    };
    const effect = (f: () => void | (() => void), deps?: unknown[]) => {
      const s = slot(() => ({ deps: null as unknown[] | null, stop: undefined as void | (() => void) }));
      if (same(s.deps, deps)) return;
      s.deps = deps ?? null;
      this.effects.push(() => {
        if (typeof s.stop === "function") s.stop();
        s.stop = f();
      });
    };
    const reducer = (reduce: (s: any, a: any) => any, init: any, lazy?: (x: any) => any) => {
      const s = slot(() => {
        const cell: any = { value: lazy ? lazy(init) : init };
        cell.set = (a: any) => {
          const next = cell.reduce(cell.value, a);
          if (!Object.is(next, cell.value)) {
            cell.value = next;
            this.dirty = true;
          }
        };
        return cell;
      });
      s.reduce = reduce;
      return [s.value, s.set];
    };
    const before = internals.H;
    internals.H = {
      useState: (init: any) => reducer((s, a) => (typeof a === "function" ? a(s) : a), undefined, () => (typeof init === "function" ? init() : init)),
      useReducer: reducer,
      useMemo: memo,
      useCallback: (f: unknown, deps?: unknown[]) => memo(() => f, deps),
      useRef: (v: unknown) => slot(() => ({ current: v })),
      useEffect: effect,
      useLayoutEffect: effect,
      useInsertionEffect: effect,
      useImperativeHandle: () => {},
      useContext: (c: any) => (this.contexts.has(c) ? this.contexts.get(c) : c._currentValue),
      use: (c: any) => (this.contexts.has(c) ? this.contexts.get(c) : c._currentValue),
      useDebugValue: () => {},
      useId: () => slot(() => ({ id: `id${Math.random()}` })).id,
      useTransition: () => [false, (f: () => void) => f()],
      useDeferredValue: (v: unknown) => v,
      useSyncExternalStore: (subscribe: (f: () => void) => () => void, get: () => unknown) => {
        const value = get();
        effect(() => subscribe(() => {
          this.dirty = true;
        }), [subscribe]);
        return value;
      },
    };
    try {
      return fn(props);
    } finally {
      internals.H = before;
    }
  }

  all(pred: (n: HostNode) => boolean): HostNode[] {
    const out: HostNode[] = [];
    const walk = (n: HostNode | string) => {
      if (typeof n === "string") return;
      if (pred(n)) out.push(n);
      n.children.forEach(walk);
    };
    this.tree.forEach(walk);
    return out;
  }

  /** Click the one button (or menu item) with exactly this text. */
  async click(label: string, nth = 0) {
    const hits = this.all((n) => typeof n.props.onClick === "function" && textOf(n).trim() === label);
    if (!hits[nth]) throw new Error(`no button "${label}"; there are: ${this.all((n) => typeof n.props.onClick === "function").map((n) => textOf(n).trim()).join(" | ")}`);
    if (hits[nth].props.disabled) throw new Error(`"${label}" is disabled`);
    await hits[nth].props.onClick({ preventDefault() {} });
    await this.settle();
  }

  text(): string {
    return this.tree.map((n) => (typeof n === "string" ? n : textOf(n))).join("\n");
  }
}

export function textOf(n: HostNode | string): string {
  return typeof n === "string" ? n : n.children.map(textOf).join("");
}
