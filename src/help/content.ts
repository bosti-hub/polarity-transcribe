// Reads every topic file at build time. Vite bundles them as plain strings: no network, no
// separate files to ship.

import { buildRegistry } from "./registry";

const files = import.meta.glob("./content/*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

export const registry = buildRegistry(files);
