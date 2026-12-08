---
title: Coding with a language model
category: coding
order: 40
summary: Prepare a pseudonymised package for a chat model of your choice and read its proposals back in.
keywords: language model, AI, LLM, Copilot, ChatGPT, Claude, Gemini, open coding, proposals, package, pseudonymise
related: coding-in-editor, coding-codebook, coding-two-coders, privacy-pseudonyms
---

You can ask a language model such as your university's Copilot, ChatGPT, Claude or Gemini to help with coding. The app builds a pseudonymised text package that you copy and paste yourself; the answer returns as proposals you review one by one.

## Steps

1. Click {ui:coding.withModel} in the editor's {ui:coding.title} panel (or choose it from {ui:home.more} on the interview).
2. In {ui:model.stepPackage}, choose under {ui:model.speakers} whose words to code (the interviewer is unticked by default) and optionally fill in {ui:model.context}.
3. Under {ui:model.split}, choose {ui:model.parts} (default over 20 minutes) or {ui:model.whole}.
4. Check {ui:model.pseudo}. If possible names remain, click {ui:model.checkNow} ([[privacy-pseudonyms]]). Then tick the confirmation box; {ui:model.preview} shows exactly what you share.
5. Under {ui:model.how}, pick {ui:model.paste} ({ui:model.copy} per part) or {ui:model.attach} ({ui:model.copyPrompt} and {ui:model.saveFiles}).
6. Paste part 1 into a new chat and wait for the reply; paste any remaining parts into the same conversation.
7. Paste the answers one below the other in {ui:model.stepAnswer} and add them.
8. Review each proposal in {ui:coding.title} with {ui:coding.accept} or {ui:coding.reject} (or {ui:coding.acceptAll} / {ui:coding.rejectAll}).

::: beginner How does the app know which passage the model means?
The app splits the transcript into numbered fragments (`F001`, `F002`, …). The model only names those numbers and never quotes text, so it cannot invent or alter quotes: the app looks up the exact words and times itself. With an empty codebook, the model proposes new codes (*open coding*).
:::

::: privacy The app sends nothing itself
Polarity Transcribe never connects to any language model. Pseudonymisation rules are always applied (including to speaker names and your research context) and you confirm no identifying details remain before copying. Only use a chat service your institution allows; a pseudonymised transcript is still personal data under the GDPR.
:::

::: expert 15-minute parts, second coder and reliability
- **15-minute parts:** some Copilot versions mainly read the start of long texts. Splitting works more reliably; the app shows which parts have answers and warns if `END` is missing.
- **Second coder:** in a study with a codebook, {ui:model.readAs} lets you import the reply as a second coder instead of {ui:model.readAsProposals}, to compare in {ui:library.tabCoders} ([[coding-two-coders]]). Proposed new code names are skipped in that mode.
- **Not a final result:** in testing, a small model coded about half as much as a large one, and two good models agreed on only about two thirds. Treat it as a second opinion.
:::
