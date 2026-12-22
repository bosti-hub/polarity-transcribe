// One codebook for a whole study, made with a language model. When interviews are coded one after
// the other, the first one coded shapes the codebook: its themes, and the stance in its names. Here
// the codebook as it stands (each code with how often each interview uses it and a few of the
// model's reasons, never transcript text) goes to a model, which proposes one shared codebook with
// neutral names and descriptions, and says where each existing code goes. What the researcher
// accepts is carried out as merges and renames, in every interview, and can be undone.

import { anonymizeText, mergeRules } from "./anonymize";
import { codeLabel, codeTree, harmonizeColors, nextColor, normalizeName, reasonText, splitName, subColor, tidyName } from "./coding";
import { packageRef, refPattern } from "./packageRef";
import type { AnonymizeRule, Code, Coding, Language, Proposal } from "./types";

/** One interview as the package sees it. */
export interface BuildInterview {
  /** How the interview is named in the package (participant code, pseudonymised). */
  label: string;
  codings: Pick<Coding, "code" | "memo">[];
  proposals?: Pick<Proposal, "code">[];
  /** Pseudonymisation rules for this interview's memos (its own and the study's). */
  rules: AnonymizeRule[];
}

export interface BuildPackageOptions {
  lang: Language;
  codes: Code[];
  interviews: BuildInterview[];
  /** The research question, in the researcher's words. */
  context: string;
  /** Every interview's rules and the study's, for the context, code names and descriptions. */
  rules: AnonymizeRule[];
}

/** At most this many codes in the shared codebook, for a codebook of `n` codes now. */
export function buildLimit(n: number): number {
  return Math.min(30, Math.max(12, Math.round(n * 0.6)));
}

/** The code ids in the order the package numbers them: C01 is the first. */
export function codebookNumbering(codes: Code[]): string[] {
  return codeTree(codes).map(({ code }) => code.id);
}

/** The reference of a codebook package ("CB-7F3A2C"): it changes whenever the numbering does. */
export const BUILD_REF = "CB";
export function codebookRef(codes: Code[]): string {
  return packageRef(BUILD_REF, codebookNumbering(codes));
}

/** "C01" … "C40": the number of a code in the package (codebook order). */
export function codeNumber(i: number, total: number): string {
  return `C${String(i + 1).padStart(Math.max(2, String(total).length), "0")}`;
}

const B = {
  nl: {
    intro: (n: number, labels: string) =>
      `Je helpt bij een kwalitatieve analyse. Hieronder staat het codeboek van een studie met ${n} interviews (${labels}). De codes zijn per interview ontstaan, deels door open coderen. Daardoor leunt het codeboek op het interview dat als eerste gecodeerd werd, en overlappen sommige codes.`,
    context: "Over het onderzoek:",
    task: "Taak: stel één gezamenlijk codeboek voor dat recht doet aan alle interviews.",
    rules: "Regels:",
    r: (max: number, first: string, last: string) => [
      `Maak 3 tot 7 hoofdcodes (thema's), met hoogstens ${max} codes in totaal. Een subcode staat onder één hoofdcode.`,
      'Geef elke code een neutrale naam van één tot vier woorden die het onderwerp noemt, geen standpunt of oordeel, zodat hij past bij elke deelnemer, ook bij wie er anders over denkt. Dus "Houding tegenover partnergebruik", niet "Afkeuring partnergebruik".',
      "Voeg codes samen die over hetzelfde gaan. Houd een code die maar in één interview voorkomt, als hij iets eigens zegt over het onderzoek. Geef geen voorrang aan één interview.",
      "Schrijf bij elke code een beschrijving van hoogstens 40 woorden: waar de code over gaat, wanneer je hem wel gebruikt en wanneer niet.",
      `Wijs elke bestaande code (${first} tot en met ${last}) toe aan precies één code van het nieuwe codeboek, ook de hoofdcodes. Een hoofdcode mag een subcode worden en andersom.`,
      "Antwoord met één codeblok en niets anders. Begin het codeblok met de regel met het kenmerk hierboven (Kenmerk: …). Dan het nieuwe codeboek, één regel per code, elke hoofdcode vóór zijn subcodes. Begin elke regel met het woord NIEUW:\nNIEUW | hoofdcode | beschrijving\nNIEUW | hoofdcode / subcode | beschrijving\nDaarna één regel per bestaande code, met de volledige naam van de nieuwe code:\nC01 | hoofdcode / subcode",
      "Sluit af met de regel: EINDE",
    ],
    divider: "--- CODEBOEK ---",
    ref: "Kenmerk:",
    noDescription: "(geen beschrijving)",
    examples: "voorbeelden:",
    and: "en",
  },
  en: {
    intro: (n: number, labels: string) =>
      `You are helping with a qualitative analysis. Below is the codebook of a study of ${n} interviews (${labels}). The codes grew per interview, partly by open coding. So the codebook leans on the interview that was coded first, and some codes overlap.`,
    context: "About the research:",
    task: "Task: propose one shared codebook that does justice to all interviews.",
    rules: "Rules:",
    r: (max: number, first: string, last: string) => [
      `Make 3 to 7 main codes (themes), with at most ${max} codes in all. A subcode is under one main code.`,
      'Give each code a neutral name of one to four words that names the subject, not a stance or judgement, so it fits every participant, also one who thinks differently about it. So "Attitude to partner\'s use", not "Disapproval of partner\'s use".',
      "Merge codes that are about the same thing. Keep a code that occurs in one interview only, if it says something of its own about the research. Do not favour one interview.",
      "Write a description of at most 40 words for each code: what the code is about, when to use it and when not.",
      `Assign every existing code (${first} to ${last}) to exactly one code of the new codebook, main codes too. A main code may become a subcode and the other way round.`,
      "Answer with one code block and nothing else. Start the code block with the line with the reference above (Reference: …). Then the new codebook, one line per code, each main code before its subcodes. Start each line with the word NEW:\nNEW | main code | description\nNEW | main code / subcode | description\nThen one line per existing code, with the full name of the new code:\nC01 | main code / subcode",
      "End with the line: END",
    ],
    divider: "--- CODEBOOK ---",
    ref: "Reference:",
    noDescription: "(no description)",
    examples: "examples:",
    and: "and",
  },
};

const oneLine = (s: string) => s.replace(/[|\r\n]+/g, " / ").replace(/\s+/g, " ").trim();
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Up to `max` different reasons the codings of a code have, taken in turn from each interview (`rules`: every interview's; a reason can name anyone in the study). */
function examplesOf(code: string, interviews: BuildInterview[], rules: AnonymizeRule[], max = 3): string[] {
  const lists = interviews.map((iv) =>
    iv.codings
      .filter((c) => c.code === code && c.memo.trim())
      .map((c) => oneLine(anonymizeText(reasonText(c.memo.split("; ")[0]), mergeRules(iv.rules, rules)))),
  );
  const out: string[] = [];
  for (let i = 0; out.length < max && lists.some((l) => l.length > i); i++) {
    for (const l of lists) {
      const m = l[i];
      if (m && out.length < max && !out.some((x) => normalizeName(x) === normalizeName(m))) out.push(clip(m, 90));
    }
  }
  return out;
}

/** The package: instructions, then the codebook with use per interview and a few reasons. */
export function buildCodebookPackage(o: BuildPackageOptions): string {
  const L = B[o.lang];
  const tree = codeTree(o.codes);
  const labels = o.interviews.map((iv) => iv.label);
  const labelList = labels.length <= 1 ? (labels[0] ?? "") : `${labels.slice(0, -1).join(", ")} ${L.and} ${labels[labels.length - 1]}`;
  const anon = (s: string) => (o.rules.length ? anonymizeText(s, o.rules) : s);
  const lines = [`${L.ref} ${packageRef(BUILD_REF, tree.map(({ code }) => code.id))}`, "", L.intro(o.interviews.length, labelList), ""];
  const context = o.context.trim().replace(/\s+/g, " ");
  if (context) lines.push(`${L.context} ${anon(context)}`, "");
  lines.push(L.task, "", L.rules);
  L.r(buildLimit(tree.length), codeNumber(0, tree.length), codeNumber(tree.length - 1, tree.length)).forEach((r, i) => lines.push(`${i + 1}. ${r}`));
  lines.push("", L.divider);
  tree.forEach(({ code }, i) => {
    const use = o.interviews.map((iv) => `${iv.label}: ${iv.codings.filter((c) => c.code === code.id).length}`).join(", ");
    const description = oneLine(anon(code.description)) || L.noDescription;
    const examples = examplesOf(code.id, o.interviews, o.rules);
    lines.push(
      `${codeNumber(i, tree.length)} ${oneLine(anon(codeLabel(code, o.codes)))} – ${clip(description, 240)} – ${use}${examples.length ? ` – ${L.examples} ${examples.join("; ")}` : ""}`,
    );
  });
  return lines.join("\n");
}

// ------------------------------------------------------------------ reading the answer

/** A code of the proposed codebook. */
export interface BuiltCode {
  /** Loose key: main and sub, normalised. */
  key: string;
  main: string;
  /** Empty for a main code. */
  sub: string;
  description: string;
  /** Not in a line of the new codebook, only named in a line that assigns an existing code (or as a main code). */
  implied?: boolean;
}

export interface CodebookAnswer {
  codes: BuiltCode[];
  /** Existing code id → key of the code it goes to. */
  mapping: Map<string, string>;
  /** Lines that could not be read. */
  problems: string[];
  ended: boolean;
  /** C-numbers past the end of the package: the answer was made for another (bigger) package. */
  beyond: number[];
  /** C-numbers of the package whose code has been deleted since. */
  gone: number[];
}

const keyOf = (main: string, sub: string) => `${normalizeName(main)}/${normalizeName(sub)}`;

/** The key of a code of the codebook, as an answer's code would have it. */
function existingKey(code: Code, codes: Code[]): string {
  const parent = code.parent ? codes.find((c) => c.id === code.parent) : undefined;
  return parent ? keyOf(parent.name, code.name) : keyOf(code.name, "");
}

// Models answer in their own way, whatever the format asked for. What is read:
// - a line of the new codebook: "NIEUW | main / sub | description", with "CODE", "N01", "N01a",
//   "1.1", "T3" or nothing in front; the subcode in a column of its own ("main | sub |
//   description"); a subcode without its main code under the main code numbered the same ("N01a"
//   under "N01", "1.2" under "1") or indented under it; a table, also copied from a chat as text
//   with tabs; "N01 name – description" or "- name: description" without columns;
// - an assignment: "C01 | main / sub", "C01, C03", "C01-C04", "C01 → …", "C01: …", with the old
//   name, a new code's number or a reason in a column too; "-", "vervalt" or "none" for a code that
//   goes; "old name → new name" and "old name | new name" without the number;
// - when the answer has code blocks, only what is in them; headers, separator rows, headings and
//   bold are skipped; "EINDE" ends.

/** The example lines in the prompt ("C01 | main code / subcode"), in each language, as compared. */
const PROMPT_EXAMPLES = new Set(
  (["nl", "en"] as const).flatMap((lang) =>
    B[lang]
      .r(1, "C01", "C02")
      .flatMap((rule) => rule.split("\n").slice(1))
      .filter((l) => l.includes("|"))
      .map((l) => l.trim().replace(/\s+/g, " ").toLowerCase()),
  ),
);

/** A word of a table's header row. */
const HEADER_WORD =
  /^(?:code|codes|id|nr|no|nummer|number|naam|name|hoofdcode|hoofdcodes|main code|main codes|subcode|subcodes|sub code|thema|theme|beschrijving|description|omschrijving|definitie|definition|toewijzing|assignment|bestaande code|existing code|nieuwe code|new code|oude code|old code|nieuw|new|oud|old|naar|to|van|from|categorie|category|label|reden|reason)$/i;
const headerish = (f: string) => f.split(/\s*(?:\/|&|,|\(|\)|\ben\b|\band\b|\bof\b|\bor\b)\s*/i).every((p) => !p.trim() || HEADER_WORD.test(p.trim()));
/** A heading line ("Nieuw codeboek", "## Toewijzing", "Assignments:"). */
const HEADING = /^(?:#+\s.*|.*:\s*$|(?:het\s+|the\s+)?(?:nieuwe?\s+|new\s+)?(?:codeboek|codebook)|toewijzing(?:en)?|assignments?|bestaande codes|existing codes|mapping)$/i;
/** A number or label a model puts before a code of its new codebook ("CODE", "N01", "N1.2", "T3a", "1.1"). */
const ID = /^(?:code|nieuw|new|[a-z]{1,3}[-_.]?\d{1,3}(?:[._]\d{1,2})?[a-z]?|\d{1,2}(?:\.\d{1,2})*[a-z]?)$/i;
/** The same, with a digit, in front of the name in one column ("N01 Eerste contact", "1.2: Familie"). */
const ID_IN_FRONT = /^([a-z]{1,3}[-_.]?\d{1,3}(?:[._]\d{1,2})?[a-z]?|\d{1,2}(?:\.\d{1,2})*[a-z]?)[.:)]?\s+(\S.*)$/i;
/** The C-numbers an assignment starts with ("C01", "C01, C03", "C01-C04", "C01 t/m C04"), and what follows. */
const NUMBERS_IN_FRONT = /^(C\s*\d{1,3}(?:\s*(?:,|;|&|\+|-|–|—|t\/m|tot en met|tot|to|through|en|and)\s*C?\s*\d{1,3}\b)*)\s*(.*)$/i;
/** An arrow between an old and a new name. */
const ARROW = /\s*(?:→|->|=>|⇒)\s*/;
/** What a model writes for an existing code that goes, instead of a new code. */
const NONE = /^(?:-+|–|—|x|geen|none|niets|nothing|vervalt|vervallen|verwijderen|verwijderd|weg|schrappen|drop|dropped|remove|removed|delete|deleted|n\.?v\.?t\.?|n\/a)\.?$/i;
const isNone = (s: string) => NONE.test(s.trim().replace(/^\((.*)\)$/, "$1").trim());

const looksLikeName = (s: string) => s.length <= 70 && s.split(/\s+/).length <= 7 && !/[.!?;]$/.test(s);
/** A name without a remark in brackets about what it is ("Eerste contact (hoofdcode)"). */
const bare = (s: string) => s.replace(/\s*\((?:[^)]*\b(?:hoofdcode|subcode|main|sub|thema|theme|nieuw|new|overkoepelend|umbrella)\b[^)]*)\)\s*$/i, "").trim();
const idKey = (id: string) => id.toLowerCase().replace(/[-_]/g, ".");

interface Line {
  raw: string;
  fields: string[];
  indent: number;
  /** "1." in front of the line, taken off. */
  listNumber: string;
  /** A list item ("- …", "1. …"). */
  item: boolean;
}

/**
 * Read the model's answer against the codebook it was given. `numbering` is the code ids in the
 * order that package numbered them (see codebookNumbering and lib/packageRef): the order of now
 * when left out.
 */
export function readCodebookAnswer(text: string, codes: Code[], numbering: string[] = codebookNumbering(codes)): CodebookAnswer {
  const codeById = new Map(codes.map((c) => [c.id, c]));
  const beyond = new Set<number>();
  const gone = new Set<number>();
  const built: BuiltCode[] = [];
  const byKey = new Map<string, BuiltCode>();
  const byId = new Map<string, BuiltCode>();
  const mapping = new Map<string, string>();
  const problems: string[] = [];
  let ended = false;

  /** The code a name means, made (as implied) when the answer did not define it. */
  const ensure = (raw: string, description = "", implied = true): BuiltCode | null => {
    const { main, sub } = splitName(tidyName(bare(raw)));
    const m = main || sub;
    const s = main ? sub : "";
    if (!normalizeName(m)) return null;
    // A subcode needs its main code: made too when the answer skipped it.
    if (s && !byKey.has(keyOf(m, ""))) ensure(m);
    const key = keyOf(m, s);
    const found = byKey.get(key);
    if (found) {
      if (!implied) {
        if (description && !found.description) found.description = description;
        delete found.implied;
      }
      return found;
    }
    const code: BuiltCode = { key, main: m, sub: s, description, ...(implied ? { implied: true } : {}) };
    byKey.set(key, code);
    built.push(code);
    return code;
  };

  /** The code of the new codebook a name or number means, if the answer has it. */
  const lookup = (raw: string): BuiltCode | null => {
    const s = bare(raw);
    const front = ID_IN_FRONT.exec(s);
    const numbered = byId.get(idKey(s)) ?? (front ? byId.get(idKey(front[1])) : undefined);
    if (numbered) return numbered;
    for (const name of front ? [s, front[2]] : [s]) {
      const { main, sub } = splitName(tidyName(name));
      const exact = byKey.get(keyOf(main || sub, main ? sub : ""));
      if (exact) return exact;
      if (main) continue;
      // A subcode by its own name, when only one has it.
      const subs = built.filter((c) => c.sub && normalizeName(c.sub) === normalizeName(sub));
      if (subs.length === 1) return subs[0];
    }
    return null;
  };

  /** The main code a code numbered `id` hangs under: "N01a" under "N01", "1.2" under "1". */
  const parentByNumber = (id: string): BuiltCode | null => {
    const k = idKey(id);
    let best: { len: number; code: BuiltCode } | null = null;
    for (const [other, code] of byId) {
      if (code.sub || !k.startsWith(other) || k.length <= other.length) continue;
      const rest = k.slice(other.length);
      if (/^(?:\.\d{1,2}|[a-z])$/.test(rest) && (!best || other.length > best.len)) best = { len: other.length, code };
    }
    return best?.code ?? null;
  };

  /** A line as columns, without list markers, bold and table edges; null for a line to skip. */
  const read = (raw: string): Line | null => {
    const indent = (/^[ \t]*/.exec(raw)?.[0] ?? "").replace(/\t/g, "  ").length;
    let s = raw.trim().replace(/\*\*|__|`/g, "").trim();
    if (!s || (/^\|?[\s:|-]+\|?$/.test(s) && s.includes("-"))) return null;
    // The package reference ("Kenmerk: CB-7F3A2C").
    if (refPattern(BUILD_REF).test(s) && s.replace(refPattern(BUILD_REF), "").replace(/[\s|:]|kenmerk|reference|ref\b/gi, "") === "") return null;
    if (/^(?:einde|end)\.?$/i.test(s.replace(/^\|\s*/, "").replace(/\s*\|$/, ""))) {
      ended = true;
      return null;
    }
    let listNumber = "";
    let item = false;
    const numbered = /^(\d{1,2})[.)]\s+(?=\S)/.exec(s);
    if (numbered) {
      listNumber = numbered[1];
      item = true;
      s = s.slice(numbered[0].length);
    }
    if (/^[-*•+>]\s+/.test(s)) {
      item = true;
      s = s.replace(/^[-*•+>]\s+/, "");
    }
    let fields: string[];
    if (s.includes("|")) fields = s.replace(/^\|\s*/, "").replace(/\s*\|$/, "").split("|").map((f) => f.trim());
    else if (s.includes("\t")) fields = s.split(/\t+/).map((f) => f.trim());
    else fields = [s];
    if (fields.every(headerish)) return null;
    if (fields.length === 1 && HEADING.test(fields[0]) && !NUMBERS_IN_FRONT.exec(fields[0])?.[1]) return null;
    return { raw: raw.trim(), fields, indent, listNumber, item };
  };

  /** "C01 …": the existing codes it is about and the columns after the numbers; null when not an assignment. */
  const assignment = (fields: string[]) => {
    const m = NUMBERS_IN_FRONT.exec(fields[0]);
    const numbers = m?.[1] ? codeNumbers(m[1]) : [];
    if (!m || numbers.length === 0) return null;
    const rest = m[2].replace(/^(?:→|->|=>|⇒|=|:|–|—|-)\s*/, "");
    const after = [...rest.split(ARROW), ...fields.slice(1)].map((f) => f.trim()).filter(Boolean);
    return { numbers, after };
  };

  /** "Old name → new name" or "Old name | New name": the existing code and the new name. */
  const byName = (fields: string[]): { old: Code; to: string } | null => {
    const pair = fields.length === 1 && ARROW.test(fields[0]) ? fields[0].split(ARROW) : fields.length === 2 ? fields : null;
    if (!pair || pair.length !== 2 || ID.test(pair[0].trim())) return null;
    const name = normalizeName(bare(pair[0]));
    const old = codes.find((c) => normalizeName(codeLabel(c, codes)) === name) ?? codes.find((c) => normalizeName(c.name) === name);
    return old ? { old, to: pair[1].trim() } : null;
  };

  // Only what is in the code blocks, when there are any. The prompt's own example lines, pasted back
  // with the answer when a whole chat is copied, are not part of it.
  let lines = text.split(/\r?\n/).filter((l) => !PROMPT_EXAMPLES.has(l.trim().replace(/\s+/g, " ").toLowerCase()));
  if (lines.some((l) => /^\s*`{3,}/.test(l))) {
    let inside = false;
    lines = lines.filter((l) => {
      if (/^\s*`{3,}/.test(l)) {
        inside = !inside;
        return false;
      }
      if (!inside && /^\s*\**\s*(?:einde|end)\.?\s*\**\s*$/i.test(l)) ended = true;
      return inside;
    });
  }
  const parsed = lines.map(read).filter((l): l is Line => !!l);

  // The new codebook first, so assignments find the codes they name whatever the order.
  const pairs = new Set<Line>();
  let lastMain: { code: BuiltCode; indent: number } | null = null;
  const define = (line: Line, nested: boolean) => {
    const { fields, indent, listNumber } = line;
    let id = listNumber;
    let rest = fields;
    let numbered = !!listNumber;
    if (fields.length >= 2 && ID.test(fields[0])) {
      id = fields[0];
      rest = fields.slice(1);
      numbered = true;
    } else if (ID_IN_FRONT.test(fields[0])) {
      const f = ID_IN_FRONT.exec(fields[0]) as RegExpExecArray;
      id = f[1];
      rest = [f[2], ...fields.slice(1)];
      numbered = true;
    }
    // No columns: "name – description" or "name: description", in a list or after a number only.
    if (fields.length === 1) {
      const soft = /^(.{1,70}?)(?:\s+[–—-]\s+|:\s+)(.+)$/.exec(rest[0]);
      if (!soft || !looksLikeName(soft[1]) || !(numbered || line.item)) {
        problems.push(line.raw);
        return;
      }
      rest = [soft[1], soft[2]];
    }
    let name = rest[0];
    let description = rest.slice(1);
    // The subcode in a column of its own: "main | sub | description" ("main | | description" for a main code).
    if (rest.length >= 3 && !splitName(name).main && (rest[1] === "" || looksLikeName(rest[1]))) {
      if (rest[1]) name = `${name} / ${rest[1]}`;
      description = rest.slice(2);
    }
    if (!splitName(tidyName(bare(name))).main) {
      const parent = (id && parentByNumber(id)) || (nested && lastMain && indent > lastMain.indent ? lastMain.code : null);
      if (parent) name = `${parent.main} / ${name}`;
    }
    const code = ensure(name, description.filter(Boolean).join(" | ").trim(), false);
    if (!code) {
      problems.push(line.raw);
      return;
    }
    if (id && !/^(?:code|nieuw|new)$/i.test(id)) byId.set(idKey(id), code);
    if (!code.sub && nested) lastMain = { code, indent };
  };
  for (const line of parsed) {
    if (assignment(line.fields)) continue;
    if (line.fields.length === 1 && ARROW.test(line.fields[0])) {
      if (byName(line.fields)) pairs.add(line);
      else problems.push(line.raw);
      continue;
    }
    // "Old name | Short name" may be an assignment: decided once the new codebook is known.
    if (line.fields.length === 2 && byName(line.fields) && looksLikeName(line.fields[1])) {
      pairs.add(line);
      continue;
    }
    define(line, true);
  }
  for (const line of pairs) {
    if (line.fields.length === 2 && !lookup(line.fields[1])) {
      pairs.delete(line);
      define(line, false);
    }
  }

  // Then where each existing code goes.
  const place = (old: Code, target: BuiltCode | null) => {
    if (target && !mapping.has(old.id)) mapping.set(old.id, target.key);
  };
  const target = (name: string) => lookup(name) ?? (looksLikeName(name) && !ID.test(name) ? ensure(name) : null);
  for (const line of parsed) {
    const a = assignment(line.fields);
    if (a) {
      const olds = a.numbers.map((n) => {
        if (n < 1 || n > numbering.length) beyond.add(n);
        else if (!codeById.has(numbering[n - 1])) gone.add(n);
        return n >= 1 && n <= numbering.length ? codeById.get(numbering[n - 1]) : undefined;
      });
      if (olds.some((c) => !c) || a.after.length === 0) {
        problems.push(line.raw);
        continue;
      }
      // Leave out the old name when the model repeats it before the new one.
      const own = new Set((olds as Code[]).flatMap((c) => [normalizeName(codeLabel(c, codes)), normalizeName(c.name)]));
      const after = a.after.length > 1 ? a.after.filter((f) => !own.has(normalizeName(bare(f)))) : a.after;
      const candidates = after.length ? after : a.after;
      if (isNone(candidates[0])) continue;
      const to = candidates.map(lookup).find(Boolean) ?? target(candidates[0]);
      if (!to) {
        problems.push(line.raw);
        continue;
      }
      for (const old of olds as Code[]) place(old, to);
      continue;
    }
    if (!pairs.has(line)) continue;
    const pair = byName(line.fields);
    if (!pair || isNone(pair.to)) continue;
    const to = target(pair.to);
    if (to) place(pair.old, to);
    else problems.push(line.raw);
  }
  return { codes: built, mapping, problems, ended, beyond: [...beyond].sort((a, b) => a - b), gone: [...gone].sort((a, b) => a - b) };
}

/** Every "C07", "C07, C09" and "C07-C09" in a field. */
function codeNumbers(field: string): number[] {
  const out: number[] = [];
  for (const m of field.matchAll(/C\s*0*(\d{1,3})(?:\s*(?:-|–|—|t\/m|tot en met|tot|to|through)\s*C?\s*0*(\d{1,3}))?/gi)) {
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (b >= a && b - a <= 60) for (let n = a; n <= b; n++) out.push(n);
    else out.push(a);
  }
  return out;
}

/**
 * The descriptions an answer gives for codes the codebook already has: by main and subcode, or by
 * its own name when only one code has it (a code moved since). `all` when the answer's codebook
 * is the codebook as it is; `similar` when it mostly is (at least 80% both ways, as after the
 * answer was applied and a code or two moved or renamed): then the answer was applied before, and
 * only its descriptions are new.
 */
export function describedExisting(answer: CodebookAnswer, codes: Code[]): { matches: { code: Code; description: string }[]; all: boolean; similar: boolean } {
  const byKey = new Map(codes.map((c) => [existingKey(c, codes), c]));
  const defined = answer.codes.filter((c) => !c.implied);
  const own = (b: BuiltCode) => normalizeName(b.sub || b.main);
  const matchOf = (b: BuiltCode): Code | undefined => {
    const exact = byKey.get(b.key);
    if (exact) return exact;
    const sameName = codes.filter((c) => normalizeName(c.name) === own(b));
    return sameName.length === 1 && defined.filter((x) => own(x) === own(b)).length === 1 ? sameName[0] : undefined;
  };
  const pairs = defined.map((b) => ({ b, code: matchOf(b) }));
  const matched = new Set(pairs.flatMap((p) => (p.code ? [p.code.id] : [])));
  const matches = pairs.flatMap(({ b, code }) => (code && b.description.trim() ? [{ code, description: b.description.trim() }] : []));
  const all = defined.length > 0 && defined.length === codes.length && defined.every((b) => byKey.has(b.key));
  const similar = all || (defined.length > 0 && codes.length > 0 && matched.size >= 0.8 * codes.length && pairs.filter((p) => p.code).length >= 0.8 * defined.length);
  return { matches, all, similar };
}

/**
 * Existing codes whose own name and place the new codebook has too, that the answer sends to
 * another code: a model keeps such a code where it is. Two or more mean the numbers do not belong
 * to this codebook (an answer to an older package, read with the numbering of now).
 */
export function numberingConflicts(answer: CodebookAnswer, codes: Code[]): { code: Code; to: BuiltCode }[] {
  const defined = new Map(answer.codes.filter((c) => !c.implied).map((c) => [c.key, c]));
  const byKey = new Map(answer.codes.map((c) => [c.key, c]));
  return codes.flatMap((c) => {
    const key = existingKey(c, codes);
    const goes = answer.mapping.get(c.id);
    const to = goes ? byKey.get(goes) : undefined;
    return defined.has(key) && goes && goes !== key && to ? [{ code: c, to }] : [];
  });
}

/** An answer as compared with one read before: without code fences, spacing or case. */
function answerKey(text: string): string {
  return text
    .replace(/`{3,}[a-z]*/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** The time this very answer was applied before as a codebook, from the codebook log. */
export function appliedBefore(text: string, log: { at: number; kind: string; text?: string }[]): number | null {
  const key = answerKey(text);
  if (!key) return null;
  const hit = [...log].reverse().find((e) => e.kind === "built" && e.text && answerKey(e.text) === key);
  return hit ? hit.at : null;
}

// ------------------------------------------------------------------ the plan and carrying it out

export interface PlanItem {
  code: BuiltCode;
  /** The existing codes that go into it, most used first. */
  sources: string[];
  /** The existing code that becomes it (keeps its id, so its codings stay put): the most used. */
  keep?: string;
}

export interface CodebookPlan {
  items: PlanItem[];
  /** Existing codes the answer did not place, that are in use: they stay as they are. */
  kept: Code[];
  /** Existing codes the answer did not place, that nothing uses: they go. */
  dropped: Code[];
}

/** What accepting the answer does, given how often each code is used (codings and proposals). */
export function planCodebook(answer: CodebookAnswer, codes: Code[], usage: (id: string) => number): CodebookPlan {
  const order = new Map(codeTree(codes).map(({ code }, i) => [code.id, i]));
  const items: PlanItem[] = answer.codes.map((code) => {
    const sources = codes
      .filter((c) => answer.mapping.get(c.id) === code.key)
      .map((c) => c.id)
      .sort((a, b) => usage(b) - usage(a) || (order.get(a) ?? 0) - (order.get(b) ?? 0));
    return { code, sources, ...(sources.length ? { keep: sources[0] } : {}) };
  });
  // Main codes before their subcodes, in the answer's order.
  const mains = items.filter((i) => !i.code.sub);
  const sorted = mains.flatMap((m) => [m, ...items.filter((i) => i.code.sub && normalizeName(i.code.main) === normalizeName(m.code.main))]);
  // An existing code the answer did not place, named as one of the new codes, goes into that code:
  // otherwise the codebook would get two codes of one name.
  const labelOf = (b: BuiltCode) => normalizeName(b.sub ? `${b.main} / ${b.sub}` : b.main);
  const joined = new Set<string>();
  for (const c of codes) {
    if (answer.mapping.has(c.id)) continue;
    const item = sorted.find((i) => labelOf(i.code) === normalizeName(codeLabel(c, codes)));
    if (!item) continue;
    item.sources.push(c.id);
    item.keep ??= c.id;
    joined.add(c.id);
  }
  const unplaced = codes.filter((c) => !answer.mapping.has(c.id) && !joined.has(c.id));
  // An unplaced main code stays when an unplaced subcode in use hangs under it.
  const inUse = (c: Code) => usage(c.id) > 0 || unplaced.some((x) => x.parent === c.id && usage(x.id) > 0);
  return { items: sorted, kept: unplaced.filter(inUse), dropped: unplaced.filter((c) => !inUse(c)) };
}

/**
 * The codebook after the plan, and the merges to carry out in the interviews: per new code, the
 * existing codes that go into it (the kept one first). Descriptions come from the answer; what the
 * codes had before goes into the memo, with `note` (which codes it was made of).
 */
export function applyCodebookPlan(
  codes: Code[],
  plan: CodebookPlan,
  note: (names: string[]) => string,
): { codes: Code[]; merges: { sources: string[]; target: string }[] } {
  const byId = new Map(codes.map((c) => [c.id, c]));
  const out: Code[] = [];
  const merges: { sources: string[]; target: string }[] = [];
  const idOfMain = new Map<string, string>();
  // Where each existing code went, so a subcode left as it was follows its main code.
  const wentTo = new Map<string, string>();
  for (const item of plan.items) {
    const base = item.keep ? byId.get(item.keep) : undefined;
    const id = base?.id ?? crypto.randomUUID();
    for (const s of item.sources) wentTo.set(s, id);
    const name = item.code.sub || item.code.main;
    const description = item.code.description || base?.description || "";
    const old = item.sources.map((s) => byId.get(s)).filter((c): c is Code => !!c);
    const memo = [
      base?.memo.trim() ?? "",
      ...old.filter((c) => c.description.trim() && c.description.trim() !== description.trim()).map((c) => `${c.name}: ${c.description.trim()}`),
      ...old.filter((c) => c.id !== base?.id && c.memo.trim()).map((c) => `${c.name}: ${c.memo.trim()}`),
      old.length ? note(old.map((c) => codeLabel(c, codes))) : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    let code: Code;
    if (!item.code.sub) {
      // A main code keeps its colour when it was one; otherwise a hue of its own.
      const color = base && !base.parent && !out.some((c) => !c.parent && c.color === base.color) ? base.color : nextColor(out);
      code = { id, name, description, color, memo };
      idOfMain.set(normalizeName(item.code.main), id);
    } else {
      const parentId = idOfMain.get(normalizeName(item.code.main));
      const parent = out.find((c) => c.id === parentId);
      code = { id, name, description, color: parent ? subColor(parent, out) : nextColor(out), memo, ...(parent ? { parent: parent.id } : {}) };
    }
    out.push(code);
    if (item.sources.length > 1) merges.push({ sources: item.sources, target: id });
  }
  // Codes left as they were: under their main code, or the code it went into, when that is a main
  // code. A label taken by then gets the old main code's name after it (one name per place).
  const taken = new Set(out.map((c) => normalizeName(codeLabel(c, out))));
  const mainIds = new Set([...out, ...plan.kept].filter((c) => !c.parent).map((c) => c.id));
  for (const c of plan.kept) {
    const target = c.parent && (mainIds.has(c.parent) ? c.parent : wentTo.get(c.parent));
    const parent = target && mainIds.has(target) ? target : undefined;
    const kept: Code = { ...c };
    if (parent) kept.parent = parent;
    else delete kept.parent;
    const parentName = parent ? [...out, ...plan.kept].find((x) => x.id === parent)?.name : undefined;
    const labelFor = (name: string) => normalizeName(parentName !== undefined ? `${parentName} / ${name}` : name);
    const oldMain = c.parent ? byId.get(c.parent)?.name : undefined;
    if (taken.has(labelFor(kept.name)) && oldMain) kept.name = `${c.name} (${oldMain})`;
    for (let n = 2; taken.has(labelFor(kept.name)); n++) kept.name = `${c.name} (${n})`;
    taken.add(labelFor(kept.name));
    out.push(kept);
  }
  const ordered = [...out.filter((c) => !c.parent), ...out.filter((c) => c.parent)];
  return { codes: harmonizeColors(ordered) ?? ordered, merges };
}
