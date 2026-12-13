import assert from "node:assert/strict";
import { test } from "node:test";
import { checkRelease } from "./check-release.mjs";

const cargo = '[workspace.package]\nversion = "1.0.1"';
const tag = "refs/tags/v1.0.1";
const published = { tag_name: "v1.0.1", draft: false };

test("allows a new version and an existing draft", () => {
  checkRelease(cargo, "1.0.1", tag, [[]]);
  checkRelease(cargo, "1.0.1", tag, [[{ ...published, draft: true }]]);
});
test("blocks published tags even on manual builds or later pages", () => {
  for (const ref of [tag, "refs/heads/main"]) {
    assert.throws(() => checkRelease(cargo, "1.0.1", ref, [[], [published]]), /published/);
  }
});
test("rejects mismatched tags, versions and missing release data", () => {
  assert.throws(() => checkRelease(cargo, "1.0.1", "refs/tags/v1.0.0", [[]]), /Expected tag/);
  assert.throws(() => checkRelease(cargo, "1.0.0", tag, [[]]), /must match/);
  assert.throws(() => checkRelease(cargo, "1.0.1", tag, []), /Invalid/);
});
