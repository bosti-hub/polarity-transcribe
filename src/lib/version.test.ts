import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("names one version everywhere it is written", () => {
  const read = (path: string) => readFileSync(path, "utf8");
  const version = JSON.parse(read("package.json")).version as string;
  expect(read("Cargo.toml")).toContain(`version = "${version}"`);
  // GitHub's "Cite this repository" and Zenodo take it from here.
  expect(read("CITATION.cff")).toContain(`\nversion: ${version}\n`);
});
