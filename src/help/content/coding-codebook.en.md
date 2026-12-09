---
title: A study's codebook
category: coding
order: 30
summary: Manage all codes of a study in one place: names, descriptions, colours, subcodes and memos.
keywords: build codebook, shared codebook, language model, template analysis, codebook, codes, merge, merging, lumping, description, subcode, main code, colour, color, memo, export, word, docx, markdown, overview, writing results, thesis, paper, delete, delete all codes, start again, study
related: coding-what-is, coding-in-editor, coding-analysis, coding-qdpx
---

Every interview in a study shares the same codebook. In the study's {ui:library.tabCodes} tab you manage that codebook in one clear place, so each code means the exact same thing across all interviews.

## Steps

1. Click your study in the sidebar and open the {ui:library.tabCodes} tab.
2. Type a name at the bottom and click {ui:coding.add} to create a new code.
3. Fill in the **description** for each code (when does it apply?) and optionally a **memo** with your thoughts as you analyse. Changes save automatically when you leave a field.
4. Pick a colour from the ten colour dots to tell codes apart in the transcript.
5. Turn a code into a subcode by choosing a main code instead of {ui:coding.mainCode} in the drop-down below the colour dots.
6. Click the bin icon ({ui:coding.remove}) and confirm to delete a code.
7. To merge codes, tick two or more and click {ui:merge.open} at the bottom. Choose which code stays (by default the most used) and optionally give it a new name. In the editor too: open a code in the {ui:coding.title} panel and choose {ui:merge.with}. See below for what happens exactly.
8. To start the coding of the whole study again, for example before importing someone else's coding work, choose {ui:studyCoding.clear} at the top. You confirm twice, and can export the work first with {ui:studyCoding.clearExport}. The codebook, all codings and the language model's waiting proposals go; transcripts, quotes and the language model log stay.

9. When you write up your results, choose {ui:codebookExport.button} at the top. You get a Word or Markdown file with first an overview of all main codes with their subcodes, then per code its description, memo and how often it is used. Under {ui:codebookExport.passages}, choose {ui:codebookExport.none}, a few examples (from as many different participants as possible) or {ui:codebookExport.all} coded passages. The file is pseudonymised by default. With {ui:codebookExport.qdc} you get the codebook without passages for ATLAS.ti, MAXQDA or NVivo ([[coding-qdpx]]).

## One codebook for the whole study

When you code the interviews one after the other, the first interview decides the codebook: its themes, and sometimes the stance in the names ("Disapproval of partner's use" for someone who is fine with it). With {ui:build.button} a language model proposes one codebook for all interviews. This is how it works:

1. **Code openly first.** Code each interview, or a varied selection, with a language model and choose {ui:model.codebookFresh} under {ui:model.codebookUse} ([[coding-llm]]). Each interview then shows its own themes. Duplicate codes are fine at this stage.
2. **Build.** In the codebook, choose {ui:build.button} at the top and click {ui:build.copy}. The model gets no transcript text: only the codes with their descriptions, how often each interview uses them and a few reasons given with codings, pseudonymised. It proposes a codebook with neutral names and a description (when to use, when not) for each code, and says for each existing code where it goes.
3. **Review.** Paste the answer in {ui:model.stepAnswer}. You see the new codebook, with for each code which codes it comes from and how often they are used. Codes the model did not place that are in use stay as they are. Click {ui:build.apply}: the app merges and renames the codes in every interview, as with merging below. A mistake? {ui:merge.undo} in the message puts everything back.
4. **Apply.** Then code each interview with the new codebook: {ui:model.modeOpen} fills in what is still open, or code again with {ui:model.codebookFixed}.

Feel free to change the proposal: names, descriptions and the grouping stay editable.

Below each code name you see straight away how many passages and interviews use that code (across all coders combined).

## Merging codes

After open or broad coding you often have more codes than you need: different names for the same idea, or small codes that together make one theme. Merging makes them one code.

- Every passage of the merged codes gets the code that stays, in every interview of the study; so do a language model's waiting proposals. When two passages of the same coder overlap afterwards, they become one, so the counts in the matrix stay right.
- Nothing is lost: the descriptions and memos of the merged codes go under those of the code that stays, with their name in front. The memo gets a line saying what was merged and when, for your methods section. Memos on passages stay.
- Subcodes of a merged main code go under the code that stays (or under its main code, when that code is a subcode itself).
- A mistake? Click {ui:merge.undo} in the message that follows. It stays for ten seconds.

::: expert Where this way of working comes from
Code openly on part of the interviews first, then build a codebook and apply and adjust it on all interviews: that is how *template analysis* (King) and *codebook thematic analysis* work. The difference with coding one after the other is that the codebook grows from all interviews at once. Each code's memo says what it was built from, when and with which model, for your methods section.
:::

::: beginner Why a description matters
A short description stops a code from drifting in meaning as you read through your interviews. Write one or two sentences stating when the code applies and when it does not. That description is also sent along when you ask a language model for help ([[coding-llm]]) and is essential when working with a second coder ([[coding-two-coders]]).
:::

::: expert Codebook rules and limits
- **One level of subcodes.** A code is either a main code or a subcode under a main code. A main code that already has subcodes cannot be placed under another code.
- **Deleting a main code.** If you delete a main code that has subcodes, its subcodes stay as main codes of their own. The codings of the deleted code itself are removed.
- **Capacity and exchange.** A study can hold up to 500 codes. At the top of the tab you can also choose {ui:qdpxImport.button} or {ui:studyCoding.exportWork} ([[coding-qdpx]]).
- **Deleting across the study.** Removing a code from the codebook removes it for the entire study, including all passages coded with it.
:::
