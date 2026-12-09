import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
import { execSync } from "node:child_process";

/** Which build this is, from git: shown in Settings so a test build can be told apart. */
function buildInfo() {
  const git = (args: string) => execSync(`git ${args}`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  try {
    return { number: Number(git("rev-list --count HEAD")), commit: git("rev-parse --short HEAD"), dirty: git("status --porcelain") !== "", date: new Date().toISOString() };
  } catch {
    return { number: 0, commit: "", dirty: false, date: new Date().toISOString() };
  }
}

// Tauri expects a fixed port and ignores its own Rust sources.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __BUILD__: JSON.stringify(buildInfo()) },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  clearScreen: false,
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**", "**/target/**", "**/crates/**", "**/test-audio/**", "**/models/**"] },
  },
  build: { target: "es2022", chunkSizeWarningLimit: 1500 },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
