---
title: Setting up a study
category: studies
order: 10
summary: Group the interviews of one research project in a study with shared defaults, participants and a codebook.
keywords: study, new study, sidebar, study settings, defaults, move, detach, delete, prefix, tags
related: studies-interview-details, transcribe-terms, coding-codebook, export-study
---

A **study** groups all the interviews of one research project. Every interview in a study shares the same default settings, participant list, pseudonymisation rules, quotes and codebook.

## Steps

1. In the left sidebar, click the plus icon next to {ui:library.studies} ({ui:library.newStudy}).
2. Enter {ui:study.name}, choose {ui:setup.language} and click {ui:study.create}.
3. Click the sliders icon at the top right for {ui:library.studySettings} (or open {ui:home.more} next to the study in the sidebar) to set the shared defaults:
   - **{ui:setup.language}** and **{ui:setup.pauseThreshold}** (between 1 and 30 seconds) for new interviews.
   - **{ui:setup.glossary}:** names and terms (comma-separated) passed to every interview in the study ([[transcribe-terms]]).
   - **{ui:study.interviewer}**, **{ui:study.participantPrefix}** (for example `P` for `P01`, `P02`) and **{ui:study.interviewerLabel}** (how the interviewer is named in transcripts; in two-speaker interviews the other speaker gets the participant code).
   - **{ui:study.tags}** and **{ui:study.notes}** for your project.
4. Click {ui:common.save}. Then drop recordings into the study or click {ui:library.newInterview}.

::: beginner Do you always need a study?
No. For a single recording or lecture you can simply work under {ui:library.all}. Once you have several interviews for the same project — or want features like a participants table, study-wide search, one pseudonym list or a shared codebook — a study makes life much easier. You can also move a standalone interview into a study later.
:::

::: expert Moving, detaching and deleting
- **Move or detach an interview:** open {ui:home.more} on an interview row and choose {ui:library.moveTo} (or change {ui:interview.study} in {ui:interview.title}). Pick another study, or {ui:library.noStudy} to detach it. The codes used in that interview and the study's pseudonym rules stay with it when you detach it. Its codes are merged into the study's codebook when you add an already coded interview to a study.
- **Sidebar menu:** {ui:home.more} next to a study also opens {ui:studyExport.title}, {ui:share.export}, {ui:studyExport.keyTitle} and {ui:methods.title}.
- **Participant attributes:** columns such as age group or role are not added in study settings, but in the {ui:library.tabParticipants} tab ([[studies-interview-details]]).
- **Language model (AI):** {ui:modelUse.setting} decides whether the study offers a language model for coding (off by default; see [[coding-llm]]).
- **Voice recognition:** at the bottom of {ui:library.studySettings} sits the optional {ui:study.voice.title} feature (off by default; see [[transcribe-voices]]).
- **Delete a study:** choose {ui:study.delete} in the sidebar menu or at the bottom of {ui:library.studySettings}. Pick either {ui:library.deleteStudyOnly} (your interviews remain under {ui:library.all}) or {ui:library.deleteStudyAll} (the interviews and working audio copies are removed too; your original recordings are never touched). With {ui:library.deleteStudyAll} the app asks once more, and you can save a working ZIP copy first, excluding original recordings and interviews awaiting transcription.
:::
