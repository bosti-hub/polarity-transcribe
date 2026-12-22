// What a failed command says to the researcher.

// Failures while saving that a researcher can do something about, in the app's language. Anything
// else is shown as it comes, so a report of a problem has the exact words.
// Error numbers mean something else on Windows than on a Mac.
const WINDOWS = typeof navigator !== "undefined" && /Windows/.test(navigator.userAgent);
const KNOWN_ERRORS: [RegExp, nl: string, en: string][] = [
  [WINDOWS ? /os error (112|39)\)/ : /os error 28\)/, "De schijf is vol. Maak ruimte en probeer het opnieuw.", "The disk is full. Free up space and try again."],
  // Replacing a file that Word has open fails with this number too, not with 32.
  [WINDOWS ? /could not replace [\s\S]*os error 5\)/ : /(?!)/, "Dit bestand kan niet worden vervangen. Is het nog open in een ander programma, zoals Word? Sluit het daar en probeer het opnieuw.", "This file cannot be replaced. Is it still open in another program, such as Word? Close it there and try again."],
  [WINDOWS ? /os error 5\)/ : /os error (13|1)\)/, "Geen toegang tot dit bestand of deze map.", "No access to this file or folder."],
  // Windows only: a number that does not occur elsewhere, so it never matches there.
  [WINDOWS ? /os error 32\)/ : /(?!)/, "Dit bestand is nog open in een ander programma. Sluit het daar en probeer het opnieuw.", "This file is still open in another program. Close it there and try again."],
  [/^Coding recovery pending/, "Een onderbroken wijziging van je codes is nog niet hersteld. Controleer of de schijf vol is en start de app opnieuw.", "An interrupted change to your codes is not restored yet. Check whether the disk is full and restart the app."],
  [/(Codebook|Coding|The interviews) changed\. Reopen/, "De codes zijn intussen veranderd. Open de studie opnieuw en probeer het nog eens.", "The codes changed in the meantime. Open the study again and retry."],
  [/^Interview busy/, "Een interview wordt nog bijgewerkt. Probeer het zo opnieuw.", "An interview is still being updated. Try again in a moment."],
  [/^Save the interview before/, "Het open interview kon niet worden opgeslagen, dus de studie is niet gewijzigd.", "The open interview could not be saved, so the study was not changed."],
  [/^A study edit is in progress/, "Er loopt al een wijziging van de studie. Probeer het zo opnieuw.", "A change to the study is still running. Try again in a moment."],
  [/^no audio track found/, "In dit bestand is geen geluid gevonden. Is het een opname, en staat het nog op dezelfde plek?", "No sound was found in this file. Is it a recording, and is it still in the same place?"],
  [/^extras\.json:/, "Het bestand met de codes en citaten van dit interview is beschadigd. Het is niet overschreven.", "The file with this interview's codes and quotes is damaged. It was not overwritten."],
];

/** Human-readable message from whatever a failed command threw. */
export function errorMessage(e: unknown): string {
  const raw = typeof e === "string" ? e : e instanceof Error ? e.message : String(e);
  const known = KNOWN_ERRORS.find(([pattern]) => pattern.test(raw));
  if (!known) return raw;
  // App.tsx keeps the document's language equal to the app's.
  const dutch = typeof document !== "undefined" && document.documentElement.lang === "nl";
  return `${known[dutch ? 1 : 2]} (${raw})`;
}
