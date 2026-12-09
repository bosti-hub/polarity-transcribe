// One codebook for a whole study, made with a language model. When interviews are coded one after
// the other, the first one coded shapes the codebook: its themes, and the stance in its names. Here
// the codebook as it stands (each code with how often each interview uses it and a few of the
// model's reasons, never transcript text) goes to a model, which proposes one shared codebook with
// neutral names and descriptions, and says where each existing code goes. What the researcher
// accepts is carried out as merges and renames, in every interview, and can be undone.

import { anonymizeText } from "./anonymize";
import { codeLabel, codeTree, harmonizeColors, nextColor, normalizeName, reasonText, splitName, subColor, tidyName } from "./coding";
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
  /** The study's pseudonymisation rules, for code names and descriptions. */
  rules: AnonymizeRule[];
}

/** At most this many codes in the shared codebook, for a codebook of `n` codes now. */
export function buildLimit(n: number): number {
  return Math.min(30, Math.max(12, Math.round(n * 0.6)));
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
      "Antwoord met één codeblok en niets anders. Eerst het nieuwe codeboek, één regel per code, elke hoofdcode vóór zijn subcodes:\nCODE | hoofdcode | beschrijving\nCODE | hoofdcode / subcode | beschrijving\nDaarna één regel per bestaande code:\nC01 | hoofdcode / subcode",
      "Sluit af met de regel: EINDE",
    ],
    divider: "--- CODEBOEK ---",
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
      "Answer with one code block and nothing else. First the new codebook, one line per code, each main code before its subcodes:\nCODE | main code | description\nCODE | main code / subcode | description\nThen one line per existing code:\nC01 | main code / subcode",
      "End with the line: END",
    ],
    divider: "--- CODEBOOK ---",
    noDescription: "(no description)",
    examples: "examples:",
    and: "and",
  },
};

const oneLine = (s: string) => s.replace(/[|\r\n]+/g, " / ").replace(/\s+/g, " ").trim();
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Up to `max` different reasons the codings of a code have, taken in turn from each interview. */
function examplesOf(code: string, interviews: BuildInterview[], max = 3): string[] {
  const lists = interviews.map((iv) =>
    iv.codings
      .filter((c) => c.code === code && c.memo.trim())
      .map((c) => oneLine(anonymizeText(reasonText(c.memo.split("; ")[0]), iv.rules))),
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
  const lines = [L.intro(o.interviews.length, labelList), ""];
  const context = o.context.trim().replace(/\s+/g, " ");
  if (context) lines.push(`${L.context} ${anon(context)}`, "");
  lines.push(L.task, "", L.rules);
  L.r(buildLimit(tree.length), codeNumber(0, tree.length), codeNumber(tree.length - 1, tree.length)).forEach((r, i) => lines.push(`${i + 1}. ${r}`));
  lines.push("", L.divider);
  tree.forEach(({ code }, i) => {
    const use = o.interviews.map((iv) => `${iv.label}: ${iv.codings.filter((c) => c.code === code.id).length}`).join(", ");
    const description = oneLine(anon(code.description)) || L.noDescription;
    const examples = examplesOf(code.id, o.interviews);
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
  /** Not in a CODE line, only named in a line that assigns an existing code (or as a main code). */
  implied?: boolean;
}

export interface CodebookAnswer {
  codes: BuiltCode[];
  /** Existing code id → key of the code it goes to. */
  mapping: Map<string, string>;
  /** Lines that could not be read. */
  problems: string[];
  ended: boolean;
}

const keyOf = (main: string, sub: string) => `${normalizeName(main)}/${normalizeName(sub)}`;

/** Read the model's answer against the codebook it was given (numbered in codebook order). */
export function readCodebookAnswer(text: string, codes: Code[]): CodebookAnswer {
  const tree = codeTree(codes);
  const built: BuiltCode[] = [];
  const byKey = new Map<string, BuiltCode>();
  const mapping = new Map<string, string>();
  const problems: string[] = [];
  let ended = false;

  /** The code a name means, made (as implied) when the answer did not define it. */
  const ensure = (raw: string, description = "", implied = true): BuiltCode | null => {
    const { main, sub } = splitName(tidyName(raw));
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

  const lines = text.split(/\r?\n/);
  // CODE lines first, so assignments find the codes they name whatever the order.
  for (const pass of ["define", "assign"] as const) {
    for (const rawLine of lines) {
      let s = rawLine.trim();
      if (pass === "define" && /^(?:einde|end)\.?$/i.test(s)) ended = true;
      if (!s || /^`{3,}/.test(s) || /^(?:einde|end)\.?$/i.test(s) || (/^\|?[\s:|-]+\|?$/.test(s) && s.includes("-"))) continue;
      s = s
        .replace(/^(?:[-*•]|\d+[.)])\s+/, "")
        .replace(/^\|\s*/, "")
        .replace(/\s*\|$/, "")
        .replace(/\*\*/g, "");
      const fields = s.split("|").map((f) => f.trim());
      const head = fields[0] ?? "";
      if (/^(?:code|nieuw|new)$/i.test(head) && fields[1]) {
        if (pass === "define") ensure(fields[1], fields.slice(2).join(" | ").trim(), false);
        continue;
      }
      const numbers = codeNumbers(head);
      const onlyNumbers = head.replace(/C\s*\d+|[\s,;&+\-–—]|t\/m|to|tot|en|and/gi, "") === "";
      if (numbers.length > 0 && onlyNumbers && fields[1]) {
        if (pass === "define") continue;
        const target = ensure(fields[1]);
        for (const n of numbers) {
          const old = tree[n - 1]?.code;
          if (!old || !target) {
            problems.push(rawLine.trim());
            break;
          }
          if (!mapping.has(old.id)) mapping.set(old.id, target.key);
        }
        continue;
      }
      if (pass === "define") problems.push(rawLine.trim());
    }
  }
  return { codes: built, mapping, problems, ended };
}

/** Every "C07", "C07, C09" and "C07-C09" in a field. */
function codeNumbers(field: string): number[] {
  const out: number[] = [];
  for (const m of field.matchAll(/C\s*0*(\d{1,3})(?:\s*(?:-|–|—|t\/m|to|tot)\s*C?\s*0*(\d{1,3}))?/gi)) {
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (b >= a && b - a <= 60) for (let n = a; n <= b; n++) out.push(n);
    else out.push(a);
  }
  return out;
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
  const unplaced = codes.filter((c) => !answer.mapping.has(c.id));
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
  for (const item of plan.items) {
    const base = item.keep ? byId.get(item.keep) : undefined;
    const id = base?.id ?? crypto.randomUUID();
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
  // Codes left as they were: under their main code when that is still there.
  for (const c of plan.kept) {
    const parent = c.parent && (out.some((x) => x.id === c.parent) || plan.kept.some((x) => x.id === c.parent)) ? c.parent : undefined;
    const kept: Code = { ...c };
    if (parent) kept.parent = parent;
    else delete kept.parent;
    out.push(kept);
  }
  const ordered = [...out.filter((c) => !c.parent), ...out.filter((c) => c.parent)];
  return { codes: harmonizeColors(ordered) ?? ordered, merges };
}
