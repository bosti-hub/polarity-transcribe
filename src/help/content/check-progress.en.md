---
title: Checked up to here and review status
category: check
order: 70
summary: Track how far you have proofread a transcript and manage each interview's review status.
keywords: checked up to here, progress, review status, to check, checked, anonymised, done, filters
related: check-editor, check-doubts, studies-interview-details, export-study
---

Long interviews are rarely checked in one sitting. With {ui:editor.scReviewed} and the interview's review status, you can see at a glance where you stopped—both inside the transcript and in the library.

## Steps

1. Place the cursor in the last turn you have checked (or pause playback at that turn).
2. Press {Mod+Shift+Enter} or click the percentage button for {ui:editor.scReviewed} in the toolbar.
3. Every turn up to and including that turn gets a green left border and a checkmark next to its timestamp. The button shows what percentage of the interview you have covered.
4. When you reach the final turn and the interview is still set to {ui:interview.review_todo}, a prompt offers {ui:editor.markChecked} to switch the status straight to {ui:interview.review_checked}.

## Status and filters in the overview

In the {ui:interview.title} side panel, set the interview's stage under {ui:interview.review}:

- **{ui:interview.review_todo}** — newly transcribed, still needs proofreading.
- **{ui:interview.review_checked}** — listened through and corrected.
- **{ui:interview.review_anonymised}** — names and identifying details have been pseudonymised.
- **{ui:interview.review_done}** — completely finished.

Next to the status there may be a second, outlined label. The app sets it itself, from the interview's coding; you cannot choose it. Point at it for an explanation.

- **{ui:codingStage.open}** — a language model coded openly; there is no round with the codebook over the whole interview yet.
- **{ui:codingStage.finishing}** — that round is there, but parts or proposals are still open, or the earlier model coding is still there (step 5 on the codebook card, [[coding-codebook]]).
- **{ui:codingStage.codebook}** — the whole interview is coded with the codebook and nothing of earlier model rounds is left.
- **{ui:codingStage.coded}** — coded by hand, or filled in by a language model. Whether that is finished the app cannot know: set the interview to {ui:interview.review_done} then.

Whenever the library or a study holds more than three interviews, a filter bar appears automatically at the top. Filter by status (or choose {ui:library.filterAll}), by {ui:library.tags} and with {ui:home.search}. When the filter finds nothing, click {ui:library.clearFilters} to show everything again.

::: beginner Difference between the two markers
{ui:editor.scReviewed} is a bookmark *inside* one interview so you know where to pick up tomorrow. {ui:interview.review} tracks the stage of the *whole* interview across the library and your study.
:::

::: expert Where review status is used elsewhere
- In {ui:studyExport.title}, you can enable {ui:studyExport.onlyChecked} to export only interviews marked {ui:interview.review_checked}, {ui:interview.review_anonymised} or {ui:interview.review_done}.
- The generated methods paragraph automatically counts how many interviews have moved past {ui:interview.review_todo}.
- When [[transcribe-voices]] is enabled for a study, the app learns the interviewer's voice as soon as you mark an interview {ui:interview.review_checked}.
:::

::: tip Moving the bookmark
You can move {ui:editor.scReviewed} forward or backward at any time by pressing {Mod+Shift+Enter} on another turn.
:::
