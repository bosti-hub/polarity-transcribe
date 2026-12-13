// Called on both build hosts immediately before tauri-action can upload assets.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function checkRelease(cargo, npmVersion, ref, pages) {
  const version = cargo.match(/\[workspace\.package\][^[]*?\bversion\s*=\s*"([^"]+)"/)?.[1];
  if (!version || version !== npmVersion) throw new Error("Cargo and npm versions must match");
  const tag = "v" + version;
  if (ref.startsWith("refs/tags/") && ref !== "refs/tags/" + tag) throw new Error("Expected tag " + tag);
  if (!Array.isArray(pages) || !pages.length || !pages.every(Array.isArray)) throw new Error("Invalid release list");
  if (pages.flat().some((release) => release.tag_name === tag && release.draft !== true)) {
    throw new Error(tag + " is published. Bump the patch version first.");
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pages = execFileSync("gh", [
    "api", "--paginate", "--slurp", `repos/${process.env.GITHUB_REPOSITORY}/releases?per_page=100`,
  ], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  checkRelease(readFileSync("Cargo.toml", "utf8"), JSON.parse(readFileSync("package.json", "utf8")).version,
    process.env.GITHUB_REF, JSON.parse(pages));
}
