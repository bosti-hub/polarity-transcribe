import { beforeEach, expect, it, vi } from "vitest";
import { changeCoding, remapInStudy, removeInStudy, type CodingEdit } from "./codingEdit";
import { afterEditorSave, handleEditorClose, protectEditor } from "./editorSaves";
import type { Code, Study } from "./types";

const mocks = vi.hoisted(() => ({
  listProjects: vi.fn(), loadExtras: vi.fn(), applyCodingEdit: vi.fn(), putStudy: vi.fn(), bumpLibrary: vi.fn(),
}));
vi.mock("./api", () => ({ api: mocks }));
vi.mock("./store", () => ({ useApp: { getState: () => mocks } }));

const codes = ["A", "B"].map((id) => ({ id, name: id, color: 1, memo: "", description: "" } as Code));
const study = { id: "s", codes } as Study;
const next = [codes[1]];
const rename = [{ sources: ["A", "B"], target: "B" }];
const fields = { codings: [{ id: "one", code: "A", s: 0, e: 1, memo: "", speaker: "S1" }], proposals: [{ code: "A" }], modelLog: [{ kind: "sent" }] };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.listProjects.mockResolvedValue([{ id: "1", studyId: "s" }, { id: "other", studyId: "x" }, { id: "2", studyId: "s" }, { id: "3", studyId: "s" }]);
  mocks.loadExtras.mockImplementation(async (id) => id === "3" ? {} : fields);
  mocks.applyCodingEdit.mockImplementation(async (edit: CodingEdit) => ({ ...study, codes: edit.codes }));
});

it("checks all study interviews, commits once, and sends a guarded inverse for undo", async () => {
  const { moved, undo } = await remapInStudy(study, next, { kind: "merged" }, rename);
  expect(moved).toBe(2);
  expect(mocks.loadExtras.mock.calls.flat()).toEqual(["1", "2", "3"]);
  expect(mocks.applyCodingEdit).toHaveBeenCalledOnce();
  const edit = mocks.applyCodingEdit.mock.calls[0][0] as CodingEdit;
  expect(edit.interviews[2].after).toBeUndefined();
  expect(edit.interviews[0].after?.codings[0].code).toBe("B");
  expect(edit.interviews[0].after?.proposals[0].code).toBe("B");
  expect(edit.interviews[0].after?.modelLog).toEqual(fields.modelLog);
  await undo();
  const reverse = mocks.applyCodingEdit.mock.calls[1][0] as CodingEdit;
  expect(reverse.expected).toEqual(next);
  expect(reverse.codes).toEqual(codes);
  expect(reverse.interviews[0].before).toEqual(edit.interviews[0].after);
  expect(reverse.interviews[0].after).toEqual(fields);
  expect(mocks.bumpLibrary).toHaveBeenCalledTimes(2);
});

it("does not submit any write after a read failure", async () => {
  mocks.loadExtras.mockResolvedValueOnce(fields).mockRejectedValueOnce(new Error("broken"));
  await expect(removeInStudy(study, next, "A")).rejects.toThrow("broken");
  expect(mocks.applyCodingEdit).not.toHaveBeenCalled();
  expect(mocks.putStudy).not.toHaveBeenCalled();
});

it("does not show partial changes after a failed commit or failed undo", async () => {
  mocks.applyCodingEdit.mockRejectedValueOnce(new Error("disk full"));
  await expect(remapInStudy(study, next, undefined, rename)).rejects.toThrow("disk full");
  expect(mocks.putStudy).not.toHaveBeenCalled();
  expect(mocks.bumpLibrary).not.toHaveBeenCalled();
  const { removed, undo } = await removeInStudy(study, next, "A");
  expect(removed).toBe(2);
  expect(mocks.applyCodingEdit.mock.calls[1][0].interviews[0].after).toEqual({ codings: [], proposals: [], modelLog: fields.modelLog });
  mocks.applyCodingEdit.mockRejectedValueOnce(new Error("changed"));
  await expect(undo()).rejects.toThrow("changed");
  expect(mocks.putStudy).toHaveBeenCalledOnce();
});

it("saves the editor first, blocks navigation during changes and syncs only committed data", async () => {
  const sync = vi.fn();
  const save = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  const off = protectEditor(save, sync);
  try {
    await expect(removeInStudy(study, next, "A")).rejects.toThrow();
    expect(mocks.listProjects).not.toHaveBeenCalled();
    const leave = vi.fn();
    const pending = removeInStudy(study, next, "A");
    afterEditorSave(leave);
    const preventDefault = vi.fn();
    await handleEditorClose({ preventDefault });
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(leave).not.toHaveBeenCalled();
    await expect(changeCoding(study, [], undefined, () => undefined)).rejects.toThrow();
    const { undo } = await pending;
    expect(sync).toHaveBeenCalledTimes(2);
    await undo();
    expect(sync).toHaveBeenCalledWith("1", fields);
  } finally { off(); }
});


it("leaves move logging to the codebook diff and restores the original parents", async () => {
  const moved = [{ ...codes[0], parent: "B" }, codes[1]];
  const undo = await changeCoding(study, moved, undefined, () => undefined);
  const commit = mocks.applyCodingEdit.mock.calls[0][0] as CodingEdit;
  expect(commit.event).toBeUndefined();
  expect(commit.interviews.every((row) => row.after === undefined)).toBe(true);
  await undo();
  expect(mocks.applyCodingEdit.mock.calls[1][0]).toMatchObject({ expected: moved, codes });
});

it("restores coding and the previous model log when a clear is undone", async () => {
  const undo = await changeCoding(study, [], { kind: "cleared" }, () => ({ codings: [], proposals: [], modelLog: [] }));
  await undo();
  const reverse = mocks.applyCodingEdit.mock.calls[1][0] as CodingEdit;
  expect(reverse.codes).toEqual(codes);
  expect(reverse.interviews[0].after).toEqual(fields);
  expect(reverse.event).toEqual({ kind: "undone", from: "cleared" });
});
