---
title: A study's codebook
category: coding
order: 30
summary: Manage all codes of a study in one place: names, descriptions, colours, subcodes and memos.
keywords: log, codebook log, move codes, regroup, steps, audit trail, methods section, build codebook, shared codebook, language model, template analysis, codebook, codes, merge, merging, lumping, description, subcode, main code, colour, color, memo, export, word, docx, markdown, overview, writing results, thesis, paper, delete, delete all codes, start again, study
related: coding-what-is, coding-in-editor, coding-analysis, coding-qdpx
---

Every interview in a study shares the same codebook. In the study's {ui:library.tabCodes} tab you manage that codebook in one clear place, so each code means the exact same thing across all interviews.

## Steps

On the left is the codebook as a tree: each main code with its subcodes below it, one line per code, with how often the code is used on the right. An orange exclamation mark means the code has no description yet. On the right is the code you click, to edit.

1. Click your study in the sidebar and open the {ui:library.tabCodes} tab.
2. Type a name below the tree and click {ui:coding.add} for a new main code. A subcode you make on the right, at the bottom of a main code.
3. Click a code and fill in its **description** on the right (when do you use this code, and when not?) and optionally a **memo** with your thoughts as you analyse. Changes are saved when you leave a field.
4. Pick a colour for a main code; its subcodes get a shade of it.
5. Under {ui:coding.under}, choose a main code to make a code a subcode, or {ui:coding.mainCode} to make it a main code. A name is there only once in each place: renaming or moving a code to where a code of that name is already is refused, so a language model's answer always means one code.
6. **Several codes at once.** Tick codes in the tree. On the right you can then {ui:codebook.move} them to another main code together, or merge them with {ui:merge.open}. Choose which code stays (by default the most used) and optionally give it a new name. Merging works in the editor too: open a code in the {ui:coding.title} panel and choose {ui:merge.with}. See below for what happens exactly.
7. A long list? Search by name at the top of the tree, or show only the codes {ui:codebook.undescribed} or {ui:codebook.unused}.
8. Click the bin icon ({ui:coding.remove}) and confirm to delete a code. It goes from the whole study: its coded passages and the language model's waiting proposals for it go from every interview. A mistake? Click {ui:merge.undo} in the message that follows.
9. Under {ui:codebook.more} are exporting, importing and {ui:studyCoding.clear}. The last starts the coding of the whole study again, for example before importing someone else's coding work. You confirm twice, and can export the work first with {ui:studyCoding.clearExport}. The codebook, all codings and the language model's waiting proposals go; transcripts, quotes and the logs stay. A mistake? Click {ui:merge.undo} in the message that follows straight away; after that it is no longer possible.

10. When you write up your results, choose {ui:codebookExport.button} under {ui:codebook.more}. You get a Word or Markdown file with first an overview of all main codes with their subcodes, then per code its description, memo and how often it is used. Under {ui:codebookExport.passages}, choose {ui:codebookExport.none}, a few examples (from as many different participants as possible) or {ui:codebookExport.all} coded passages. The file is pseudonymised by default. With {ui:codebookExport.qdc} you get the codebook without passages for ATLAS.ti, MAXQDA or NVivo ([[coding-qdpx]]).

## Merging codes

After open or broad coding you often have more codes than you need: different names for the same idea, or small codes that together make one theme. Merging makes them one code.

- Every passage of the merged codes gets the code that stays, in every interview of the study; so do a language model's waiting proposals. When two passages of the same coder overlap afterwards, they become one, so the counts in the matrix stay right.
- Nothing is lost: the descriptions and memos of the merged codes go under those of the code that stays, with their name in front. The memo gets a line saying what was merged and when, for your methods section. Memos on passages stay.
- Subcodes of a merged main code go under the code that stays (or under its main code, when that code is a subcode itself). One whose name a subcode there has already gets its old main code's name after it, such as `Stress (Home)`; merge the two afterwards if they mean the same.
- A mistake? Click {ui:merge.undo} in the message that follows. It stays for ten seconds.

## One codebook for the whole study

When you code the interviews one after the other, the first interview decides the codebook: its themes, and sometimes the stance in the names ("Disapproval of partner's use" for someone who is fine with it). So come back to your codes after a few interviews.

When your study has two or more transcribed interviews, the card **{ui:guide.title}** is at the top of the codebook. It sees how far you are, ticks off what is done and has a button for most steps. You can fold the card, or hide it when you work differently (bring it back under {ui:codebook.more}). By default you code yourself, and then these are the steps:

1. **{ui:guide.h1}.** Start with two or more interviews that differ from each other. Duplicate codes are fine at this stage.
2. **{ui:guide.h2}.** Merge codes that mean the same (see above) and put related codes under a main code.
3. **{ui:guide.h3}.** Write down when the code applies and when it does not. {ui:codebook.undescribed} in the tree shows what is still missing.
4. **{ui:guide.h4}.** Code the other interviews, then go through the first ones again for codes that came in later. [[studies-search]] makes that quick.

**With a language model.** When {ui:modelUse.setting} is on for this study ([[coding-llm]]), {ui:build.button} lets a language model propose one codebook for all interviews. The card then shows these steps:

1. **Code openly first.** Code each interview, or a varied selection, with a language model and choose {ui:model.codebookFresh} under {ui:model.codebookUse} ([[coding-llm]]). The button on the card opens the interview with that choice made. Each interview then shows its own themes. Duplicate codes are fine at this stage.
2. **Build.** Choose {ui:build.button} and click {ui:build.copy}. The model gets no transcript text: only the codes with their descriptions, how often each interview uses them and at most three passage memos per code (the model's reasons, but also what you wrote there yourself), pseudonymised. It proposes a codebook with neutral names and a description (when to use, when not) for each code, and says for each existing code where it goes. Paste the answer back; the app then goes to {ui:build.step3} by itself.

   **Check.** At the top a few lines tell whether the answer is complete: how many codes and themes, whether each existing code has a place, whether each code has a description, and which lines the app could not read. When no code has a description, the app only applies it when you tick that you mean to. Below is the new codebook, with for each code which codes it comes from and how often they are used. Codes the model did not place that are in use stay as they are; one named as a new code goes into it, and a subcode follows its main code (with the old main code's name after it if that name is taken there). Click {ui:build.apply}: the app merges and renames the codes in every interview, as with merging below. A mistake? {ui:merge.undo} in the message puts everything back.
3. **Go through it.** Read the names and descriptions and change what is not right. {ui:codebook.undescribed} in the tree shows what still needs a description. Paste an answer that was applied already in {ui:build.button} again, and the app sees that and only takes its descriptions.
4. **Code again with the codebook.** Then code each interview again with the new codebook: choose {ui:model.codebookFixed} and {ui:model.modeAll}. The model then codes the whole interview with the final codes and descriptions, as someone coding by hand goes through everything again once the codebook is fixed. The card shows per interview whether that happened. ({ui:model.modeOpen} only fills in what is still open; the open coding then stays and step 5 is not needed.)

   The codebook is fixed then, and the instructions say so: the model only makes up a new code when a substantial part of the interview fits no code, at most one or two per part, and when it hesitates between an existing code and a new one, it takes the existing one with Doubt: in the reason. A few new codes belong to coding; forcing a passage into a code that does not fit is worse. But someone coding by hand then looks back at the interviews already done. So the card shows a code that came in after an interview was coded with the codebook, and that another interview does use. Per interview you choose:
   - **{ui:guide.s4Merge}** with an existing code. When the new code is like a code that was there already, this is usually the best choice: that interview could get that code.
   - **{ui:guide.s4Checked}**: you read the interview for this code yourself ([[studies-search]] makes that quick).
   - **{ui:guide.s4Leave}**: you deliberately do not check it.

   The last two go into the codebook log, for your methods section; {ui:merge.undo} in the message takes it out again.
5. **Replace the earlier coding.** Once the round with the codebook is finished (every part read in, every proposal decided), the card offers {ui:guide.s5Do} per interview. The app first shows how many codings of earlier model rounds (open coding, filling in) go and how many of the round with the codebook stay. What you coded, changed or kept yourself always stays, and the codebook does not change. {ui:merge.undo} in the message puts it back. After that, only the coding with the final codebook counts in the analysis, and the interview list says {ui:codingStage.codebook} ([[check-progress]]). If you undid the round with the codebook itself, the card does not offer to replace.

Models do not always answer in exactly the form asked. The app also reads an answer with its own numbers for the codes (N01, 1.1), a table (also copied from a chat), a list with indented subcodes, and assignments like "C01 → name" or with the old name in front.

The numbers C01… in an answer mean the codes as they were in the package. So each package has a reference (`Reference: CB-7F3A2C`) that the model repeats at the top of its answer, and the app remembers which code had which number. If you move or delete a code in the meantime, the app still reads the answer with the numbering of its own package. An answer that belongs to an unknown package, names numbers the package did not have, has numbers that do not fit the names, or was applied before, is not carried out: codings would end up under the wrong code. Copy a new package then and ask the model again.

Click a code and you see on the right, below its name, how many passages and interviews use that code (across all coders combined).

## The log

{ui:codebookLog.button} shows every change to the codebook, with date and time: codes added, renamed, moved, merged or deleted, new descriptions, a codebook built with a language model (with the package and the answer), imports, interviews checked (or deliberately not) for a code that came in later, and undoing. So your methods section can show how the codebook came about. {ui:codebookLog.save} gives it as a text file, pseudonymised like the codebook export unless you switch {ui:export.anonymize} off. The log starts with your first code.

::: beginner Why a description matters
A short description stops a code from drifting in meaning as you read through your interviews. Write one or two sentences stating when the code applies and when it does not. That description is also sent along when you ask a language model for help ([[coding-llm]]) and is essential when working with a second coder ([[coding-two-coders]]).
:::

::: expert Where this way of working comes from
Code openly on part of the interviews first, then build a codebook and apply and adjust it on all interviews: that is how *template analysis* (King) and *codebook thematic analysis* work. The difference with coding one after the other is that the codebook grows from all interviews at once. Each code's memo says what it was built from, when and with which model, for your methods section.
:::

::: expert Codebook rules and limits
- **One level of subcodes.** A code is either a main code or a subcode under a main code. A main code that already has subcodes cannot be placed under another code.
- **Deleting a main code.** If you delete a main code that has subcodes, its subcodes stay as main codes of their own. One whose name a main code has already gets the deleted code's name after it, such as `Work (Emotions)`. The codings of the deleted code itself are removed.
- **One name per place.** Two main codes, or two subcodes of the same main code, cannot have the same name: a new name, a move or the new name of a merge that is taken is refused. The same name under two different main codes is fine (`Emotions / Work` next to `Work`). A main code cannot be named like another code with its main code (`Work / Stress` next to the subcode `Stress` of `Work`): a language model could not tell them apart. Typing `Work / Stress` as a new code makes the subcode.
- **Capacity and exchange.** A study can hold up to 5,000 codes. Under {ui:codebook.more} you can also choose {ui:qdpxImport.button} or {ui:studyCoding.exportWork} ([[coding-qdpx]]).
- **Deleting across the study.** Removing a code from the codebook removes it for the entire study, including all passages coded with it and the waiting proposals for it, in every interview. {ui:merge.undo} in the message puts them back.
:::

## Recovery after an interruption

Before merging, reassigning or deleting codes, the app checks the interviews. It temporarily keeps the previous codebook and affected interview data on your computer. If the app stops during the save, it restores these data on the next launch. If the disk is full, free some space first. Leave the recovery file in place.

Use {ui:merge.undo} in the notification to reverse the change. If the codebook or coding has changed since, the app protects the newer work and can no longer undo the earlier change.
