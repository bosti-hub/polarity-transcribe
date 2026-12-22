import { expect, it } from "vitest";
import { CodebookSaves } from "./codebookSaves";
import type { Code } from "./types";

const code = (over: Partial<Code> = {}): Code => ({ id: "a", name: "A", description: "", color: 0, memo: "", ...over });

it("builds a change on the one still being saved", async () => {
  const saves = new CodebookSaves();
  let disk = [code()];
  const answers: (() => void)[] = [];
  const save = (next: Code[]) => saves.send(next, () => new Promise<void>((done) => answers.push(() => { disk = next; done(); })));
  // The screen still shows the codebook from before both changes.
  const shown = disk;
  const change = (patch: Partial<Code>) => save(saves.latest(shown).map((c) => ({ ...c, ...patch })));
  const first = change({ description: "When it applies" });
  const second = change({ color: 3 });
  answers[0]();
  await first;
  // The first answer is in, the second is not: the next change still builds on the second.
  expect(saves.latest(shown)[0].color).toBe(3);
  answers[1]();
  await second;
  expect(disk).toEqual([code({ description: "When it applies", color: 3 })]);
  expect(saves.latest(disk)).toBe(disk);
});

it("goes back to what is stored after a failed save", async () => {
  const saves = new CodebookSaves();
  const shown = [code()];
  await expect(saves.send([code({ color: 5 })], () => Promise.reject(new Error("disk full")))).rejects.toThrow("disk full");
  expect(saves.latest(shown)).toBe(shown);
});
