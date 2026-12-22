---
title: Coding with a language model
category: coding
order: 40
summary: Prepare a pseudonymised package for a chat model of your choice and read its proposals back in.
keywords: focused, broad, fill in, open fragments, second round, language model, AI, LLM, Copilot, ChatGPT, Claude, Gemini, open coding, proposals, package, pseudonymise, main codes, log, undo, layer, colours
related: coding-in-editor, coding-codebook, coding-two-coders, privacy-pseudonyms
---

You can ask a language model such as your university's Copilot, ChatGPT, Claude or Gemini to help with coding. The app builds a pseudonymised text package that you copy and paste yourself; the answer returns as proposals you review one by one.

## Switch it on first

By default you code yourself and the language model is off. Talk to your supervisor first: not every programme or method allows AI in coding. If it is allowed, switch on {ui:modelUse.setting} in {ui:library.studySettings}, or choose {ui:modelUse.link} under {ui:coding.moreTools} in the {ui:coding.title} panel or under {ui:codebook.more} in the {ui:library.tabCodes} tab. The choice holds for the whole study. For an interview without a study it holds for that interview only.

When you switch it off again the buttons disappear. What is coded already, and proposals still waiting, stay. You then find the log under {ui:coding.moreTools} ({ui:coding.modelLog}). In a study from an older version it is on if you already used a language model there.

## Steps

1. Click {ui:coding.modelButton} in the editor's {ui:coding.title} panel (or choose {ui:coding.withModel} from {ui:home.more} on the interview).
2. In {ui:model.stepPackage}, choose under {ui:model.speakers} whose words to code (the interviewer is unticked by default) and optionally fill in {ui:model.context}.
3. Under {ui:model.scope}, choose {ui:model.scopeFocused}, {ui:model.scopeNormal} or {ui:model.scopeBroad} (see below). To give the model something extra for this round, write it under {ui:model.extra}.
4. Under {ui:model.split}, choose {ui:model.parts} (default over 20 minutes) or {ui:model.whole}. If your codebook is still empty, {ui:model.groups} is on: the model then groups its codes under 3 to 7 main codes.
5. Check {ui:model.pseudo}. If possible names remain, click {ui:model.checkNow} ([[privacy-pseudonyms]]). Then tick the confirmation box; {ui:model.preview} shows exactly what you share. For a next package the box is already ticked, as long as the pseudonymised text has not changed (nor, when you code with the codebook, the codebook).
6. Under {ui:model.how}, pick {ui:model.paste} ({ui:model.copy} per part) or {ui:model.attach} ({ui:model.copyPrompt} and {ui:model.saveFiles}).
7. Paste part 1 into a new chat and wait for the reply; paste any remaining parts into the same conversation. Working part by part, each part whose answer you read in turns green, and the next part is ready. If the model proposed new codes in an earlier part that you have not decided on yet, the instructions of the next parts name them, so the model uses them again, also in a new conversation. Accepted codes are in the codebook already. Under {ui:model.preview} you choose which part to look at.
8. Paste the answers one below the other in {ui:model.stepAnswer}, fill in {ui:model.usedModel} and add them. Each part has a reference (`Reference: PT-3F7A-1`) that the model repeats at the top of its answer. If you paste the answer of another interview by mistake, the app recognises it by the reference and reads nothing in. The same goes for answers to two different packages (such as `PT-3F7A-…` and `PT-9B21-…`): paste those one at a time, because each package numbers its fragments its own way. When an answer names no reference, you first tick that it belongs to this interview: the numbers F012… mean something else in every interview. A code name in the answer only counts as an existing code when it is that code's name (perhaps with something in brackets after it); a name that only looks like it becomes a new code that you see before you accept it.
9. Review each proposal in {ui:coding.title} with {ui:coding.accept} or {ui:coding.reject} (or {ui:coding.acceptAll} / {ui:coding.rejectAll}). Each proposal already shows in the colour its code will keep. Where the model doubted whether a code fits, it says {ui:coding.doubt}: look at those closely. Accept one and the doubt is in the memo.

The package deliberately asks the model for a fixed approach: with an empty codebook inductive (close to what the participant says, without interpreting further), with a codebook deductive (a code only when the fragment fits its description). So write good descriptions for your codes: the model gets them.

## How broadly to code

- **{ui:model.scopeFocused}:** only what is directly about your research question. Suits *focused coding*, when you already know what you are looking for.
- **{ui:model.scopeNormal}:** your research question, taken broadly, and the participant's clear experiences, feelings and views. This is how most thematic analysis works.
- **{ui:model.scopeBroad}:** as much as possible, like line-by-line *initial coding* in an exploratory phase. You get more codes, which you merge afterwards.

The level applies to every interview of a study, so the counts in the matrix stay comparable; the app warns when the previous round in an interview had another level. At every level the model may give a code to a range of fragments (`F033-F036`) when an idea runs on. In open coding and filling in, a fragment gets at most two codes. Coding the whole interview with the codebook, a fragment may get the fitting code of each theme (at most three), the model starts a new line as soon as another subject comes in, and before it answers it goes through every code of the codebook once more. That way a second theme in a long passage is not left out. The level and any extra instruction are in the log with each package, for your methods section.

## Coding openly while there is a codebook

When your study has codes, the model codes with that codebook by default ({ui:model.codebookFixed}). To let each interview show its own themes first, choose {ui:model.codebookFresh} under {ui:model.codebookUse}: the model codes openly, as if there were no codebook yet. Names already in the codebook become those codes; the rest are new. Then build one codebook for the whole study with {ui:build.button} ([[coding-codebook]]). The choice holds for the whole study and is noted with the package in the log.

## Filling in what is still open

When an interview is coded already, choose {ui:model.modeOpen} under {ui:model.mode}. The model then gets the whole interview as context, with the codes behind each fragment that has any, and codes only the participant's fragments that have no code yet. Answers about fragments that had a code already are skipped. Useful when your codebook grew after this interview, or to code more broadly than the first time. Waiting proposals count as coded: decide on them first. Working in parts, a part without open fragments need not be sent; the app skips it.

## Limits

- **The model codes whole fragments.** A proposal is always on a whole fragment: a turn, or one to three sentences of a long turn. When only part of a fragment is about the code, the whole fragment still gets it. In ATLAS.ti or MAXQDA you choose the exact words of each coding. You can do that here too, but only when you code yourself: select the words you want, give them the code and remove the model's coding ([[coding-in-editor]]). The model deliberately names only fragment numbers and quotes no text: that way it cannot invent a quote or put a code on the wrong words.
- **The model only sees the package.** It knows your codebook with the descriptions and this one interview, not your other interviews. When it leaves out a code you expected in an interview, read the passages yourself and sharpen the code's description if needed ([[coding-codebook]]).
- **The model is a second opinion.** The same package does not give exactly the same answer twice, and models differ from each other. You decide on every proposal.

## Layers

What you accept goes into a layer of its own: one per round (package), like layers in a drawing program. A round lasts until every part is answered: copying the package again while you wait for an answer keeps the same round. A package made after that, even with the same choices, is a new round with a new reference. Under {ui:coding.moreTools} > {ui:coding.layerTitle} in the panel you find those layers, with your {ui:coding.layerOwn} at the bottom. Each layer is whole in itself: when the model gives a passage the same code as an earlier round, that code goes into the new layer too, so removing the older layer leaves the passage coded. Only what you coded that way yourself is skipped. When you had already coded part of a fragment with that code before you read the answer in, the app skips that fragment and your own coding stays as it is. When you do so while the proposal is waiting, accepting makes one passage over both; that passage is your own and not in the layer.

- The eye hides a layer or shows it again. Hide the language model layer and you see only your own coding; hide your own coding and you see only what the model did. Hiding removes nothing and lasts only while the interview is open.
- Change a coding (a memo, for example) or click {ui:coding.keepCoding}, and it moves to your own coding. The star stays, as a reminder that it came from a language model.
- {ui:coding.layerKeep} moves all codings of a round to your own coding in one go. After that you can no longer delete them as a layer.
- {ui:coding.layerUndo} removes the codings of that round still in the layer, and the proposals of that round still waiting. The new codes the round made go too, if nothing uses them any more: no other layer, no own coding and, in a study, no other interview. Codes you made yourself always stay, as do codes with a description or memo (such as the codes of a built codebook).

## Colours

Each main code gets a colour family of its own, as far as possible from the families already in use; only when all ten are taken do they repeat. A subcode stays in its main code's family, but a little different in hue and lighter or darker, so subcodes can be told apart in the text too. Change a main code's colour and its subcodes follow.

## The log

{ui:model.stepLog} shows what you shared with a language model and what came back of it: every package you copied or saved, every answer you read in (with the model you named), and what you accepted, rejected, kept or undid. Deleting all codes of a study shows in red in the log of every interview that has one, with how many codings went there. Click {ui:model.logShow} to see the text itself, or {ui:model.logSave} for a text file for your supervisor or your methods section. The log belongs to the interview: it goes along when you share the study or the interview as a ZIP with someone you work with, and otherwise only leaves your computer when you save it as a text file yourself.

::: beginner How does the app know which passage the model means?
The app splits the transcript into numbered fragments (`F001`, `F002`, …): a turn, or one to three sentences of a long turn. That way a code lands on the sentences it is about, not on a whole block. When the model gives the same code to fragments that follow each other, the app makes them one passage, also when the interviewer briefly says something in between ("mm-hmm", "Which one?"). When an idea runs over more fragments, the model gives a range (`F033-F036`); the interviewer's fragments in it are passed over silently. The model only names those numbers and never quotes text, so it cannot invent or alter quotes: the app looks up the exact words and times itself. With an empty codebook, the model proposes new codes (*open coding*).
:::

::: privacy The app sends nothing itself
Polarity Transcribe never connects to any language model. Pseudonymisation rules are always applied (including to speaker names and your research context) and you confirm no identifying details remain before copying. Only use a chat service your institution allows; a pseudonymised transcript is still personal data under the GDPR.
:::

::: expert 15-minute parts, second coder and reliability
- **15-minute parts:** some Copilot versions mainly read the start of long texts. Splitting works more reliably; the app shows which parts have answers and warns if `END` is missing.
- **Second coder:** in a study with a codebook, {ui:model.readAs} lets you import the reply as a second coder instead of {ui:model.readAsProposals}, to compare in {ui:library.tabCoders} ([[coding-two-coders]]). Proposed new code names are skipped in that mode.
- **Not a final result:** in testing, a small model coded about half as much as a large one, and two good models agreed on only about two thirds. Treat it as a second opinion.
:::
