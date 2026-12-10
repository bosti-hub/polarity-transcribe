# Writing the manual

The in-app manual (Help) is made of plain text files, one per topic and language, in
[`src/help/content/`](../src/help/content). Adding or changing a topic never needs a code change:
the contents list, search, "See also" and previous/next all follow from the files. The tests
(`npm test`, `src/help/content.test.ts`) fail on a broken link, a missing translation or an
interface label that no longer exists.

## A new topic in four steps

1. Pick an `id`: lowercase letters, digits and hyphens, starting with its section, for example
   `coding-memos`.
2. Create `<id>.nl.md` and `<id>.en.md` in `src/help/content/`. Both are required; the app falls back
   to the other language when one is missing, but the tests do not allow that.
3. Start each file with the front matter below, then write the topic with the template.
4. Run `npm test`. Open the Help screen (`npm run dev`, port 1420) and read it once in each level.

```text
---
title: Wat is coderen?              the page title and the title in the contents
category: coding                    a section id from src/help/categories.ts
order: 10                           position in the section; the same in both languages
summary: One line, shown under the title and in search results.
keywords: synonyms, words, people, might, type
related: coding-codebook, coding-in-editor      topic ids for "See also" (optional)
---
```

`category` and `order` must be the same in both files. `related` is merged from both.
A new **section** is one more entry in `src/help/categories.ts` (an icon, a title and a one-line
blurb per language).

## The template

Every topic follows the same order, so readers know where to look:

```text
One or two sentences: what this is for.

## Stappen / Steps                a numbered list of what the reader does
1. Click {ui:home.new}.
2. ...

::: beginner Wat is …?            background and plain-language explanation
:::

::: expert Details                shortcuts, limits, formats, edge cases
:::

::: tip / warning / privacy       when it helps; never more than one or two per topic
:::
```

Keep a topic to one task or idea, about 150 to 350 words in the body. Longer means two topics.

## The levels

The reader chooses **Beginner** or **Experienced** (Settings and the top of every topic). The same
text serves both. Blocks `::: beginner` start open for beginners and folded for experienced readers,
and the other way round for `::: expert`. Nothing is ever hidden, so the steps themselves must work
for both. Put in a beginner block what a student who has never coded or transcribed needs to know.
Put in an expert block what someone who has used MAXQDA or ATLAS.ti wants to know quickly.

## Syntax

| Write | Shows |
|---|---|
| `## Heading`, `### Heading` | headings (the title comes from the front matter, so start at `##`) |
| `**bold**`, `*italic*`, `` `code` `` | emphasis, and code or file names |
| `{ui:home.new}` | the interface label with that key, in the current language: **always use this for a button, menu or panel name**, never type the name by hand |
| `{Mod+U}`, `{Alt+←}` | a shortcut as keys, in ⌘ notation on a Mac and Ctrl elsewhere |
| `[[topic-id]]`, `[[topic-id\|text]]`, `[[topic-id#heading\|text]]` | a link to a topic, or to a heading in it (the heading as lowercase words with hyphens, without accents) |
| `- item`, `1. item` | lists; indent two spaces for a nested list |
| `\| a \| b \|` with a `\|---\|---\|` line below | a table |
| `::: beginner` … `:::` | a block, also `expert`, `tip`, `warning`, `privacy`; a title may follow the word |
| `{{shortcuts}}` | the generated table of editor shortcuts (`src/help/shortcuts.ts`) |
| `{{guide}}` | the button that saves the whole manual as one Markdown file for an AI assistant (`src/help/guide.ts`; that file is made from these topics, so a new topic is in it by itself) |
| `\*`, `\{`, `\[` | the character itself |

The interface label keys are the dot paths in `src/lib/i18n.ts` (`home.new`, `library.newInterview`,
`common.settings`, …). A key that does not exist (or contains a placeholder other than `{n}`, which
is shown as `…`) fails the tests.

## Style

- Dutch: *je*, korte zinnen, geen jargon zonder uitleg. English: plain, second person.
- Name things as the interface does (use `{ui:…}`), and say where to click.
- Say what happens to the person's data when it matters (what stays on the computer, what is
  exported). Check statements about privacy against [PRIVACY.md](PRIVACY.md).
- Only describe what the app does now. Check each claim against the code or by trying it. When
  something is limited, say so.
- No screenshots: they go out of date and are not in both languages. Describe where things are.
- Both languages say the same thing and have the same headings in the same order (the tests count
  them). Anchors differ per language because they come from the heading text.

## When you build a feature

A new feature or a renamed button means the manual changes in the same commit:

1. Is there a topic for it? Update it, or add one.
2. Did a label change? `{ui:…}` follows by itself, but read the sentence around it.
3. Is there a new shortcut? Add it to `src/help/shortcuts.ts`.
4. Does a new screen or dialog need a contextual `?` or "More help" link (`src/help/HelpLink.tsx`)?
5. Does the quick tour (`src/lib/tutorial.ts`) still tell the truth about what the app can do?
6. Run `npm test`.
