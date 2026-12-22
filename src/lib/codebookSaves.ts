import type { Code } from "./types";

/**
 * Saving the codebook is answered after a moment (longer on a slow or busy disk). A change made
 * before that builds on what was sent, not on what the screen still shows, so two quick changes do
 * not undo each other.
 */
export class CodebookSaves {
  private sent: Code[] | null = null;

  /** The codes as last sent, or as `shown` when nothing is on its way. */
  latest(shown: Code[]): Code[] {
    return this.sent ?? shown;
  }

  async send<T>(codes: Code[], write: () => Promise<T>): Promise<T> {
    this.sent = codes;
    try {
      return await write();
    } finally {
      if (this.sent === codes) this.sent = null;
    }
  }
}
