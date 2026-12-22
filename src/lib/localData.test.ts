import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetProjectStorage, forgetStudyStorage, safeGetItem, safeSetItem } from "./localData";

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

describe("localData", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", makeMemoryStorage());
  });

  it("removes all per-project keys without touching unrelated data", () => {
    safeSetItem("pt.coding.context:p1", "Research question");
    safeSetItem("pt.coding.scope:p1", "broad");
    safeSetItem("pt.coding.fresh:p1", "1");
    safeSetItem("pt.coding.pseudoOk:p1", "fp");
    safeSetItem("pt.sparseSeen.p1", "1");
    safeSetItem("pt.coding.context:p2", "Other interview");

    forgetProjectStorage("p1");

    expect(safeGetItem("pt.coding.context:p1")).toBeNull();
    expect(safeGetItem("pt.coding.scope:p1")).toBeNull();
    expect(safeGetItem("pt.coding.fresh:p1")).toBeNull();
    expect(safeGetItem("pt.coding.pseudoOk:p1")).toBeNull();
    expect(safeGetItem("pt.sparseSeen.p1")).toBeNull();
    expect(safeGetItem("pt.coding.context:p2")).toBe("Other interview");
  });

  it("removes a deleted interview's verdicts from those kept for its study", () => {
    safeSetItem("pt.opinions:s1", '[["p1|1.00|c1",{"fits":true,"reason":"over haar moeder"}],["p2|1.00|c1",{"fits":false,"reason":"anders"}]]');
    forgetProjectStorage("p1", "s1");
    expect(safeGetItem("pt.opinions:s1")).toBe('[["p2|1.00|c1",{"fits":false,"reason":"anders"}]]');
    // A list of the last one removed, and one that is damaged.
    forgetProjectStorage("p2", "s1");
    expect(safeGetItem("pt.opinions:s1")).toBe("[]");
    safeSetItem("pt.opinions:s1", "{oeps");
    forgetProjectStorage("p2", "s1");
    expect(safeGetItem("pt.opinions:s1")).toBeNull();
  });

  it("removes all per-study keys and deleted interviews' keys", () => {
    safeSetItem("pt.opinions:s1", '[["k",{"verdict":"yes","reason":"sensitive"}]]');
    safeSetItem("pt.coding.context:s1", "Study research question");
    safeSetItem("pt.coding.scope:s1", "focused");
    safeSetItem("pt.coding.fresh:s1", "0");
    safeSetItem("pt.guide.codebook:s1", "open");
    safeSetItem("pt.build.packages:s1", '[{"ref":"CB-123456","at":1,"items":[]}]');
    safeSetItem("pt.tie.packages:s1", '[{"ref":"TO-123456","at":1,"items":[]}]');
    safeSetItem("pt.coding.pseudoOk:p1", "fp1");
    safeSetItem("pt.opinions:s2", "keep");

    forgetStudyStorage("s1", ["p1"]);

    expect(safeGetItem("pt.opinions:s1")).toBeNull();
    expect(safeGetItem("pt.coding.context:s1")).toBeNull();
    expect(safeGetItem("pt.coding.scope:s1")).toBeNull();
    expect(safeGetItem("pt.coding.fresh:s1")).toBeNull();
    expect(safeGetItem("pt.guide.codebook:s1")).toBeNull();
    expect(safeGetItem("pt.build.packages:s1")).toBeNull();
    expect(safeGetItem("pt.tie.packages:s1")).toBeNull();
    expect(safeGetItem("pt.coding.pseudoOk:p1")).toBeNull();
    expect(safeGetItem("pt.opinions:s2")).toBe("keep");
  });

  it("swallows storage exceptions gracefully", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    });
    expect(safeGetItem("x")).toBeNull();
    expect(() => safeSetItem("x", "1")).not.toThrow();
    expect(() => forgetStudyStorage("s1", ["p1"])).not.toThrow();
  });
});
