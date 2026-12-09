/** Which build this is, filled in by vite.config.ts from git when the app is built. */
declare const __BUILD__: {
  /** Number of commits: rises with every commit, so a higher number is newer. */
  number: number;
  /** Short commit hash, empty outside a git checkout. */
  commit: string;
  /** Built with changes that were not committed yet. */
  dirty: boolean;
  /** When it was built (ISO time). */
  date: string;
};
