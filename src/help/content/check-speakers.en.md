---
title: Speakers and turns
category: check
order: 40
summary: Rename speakers, split or merge turns, and reassign a whole turn or a short reply to the right person.
keywords: speakers, turns, rename, split, merge, said by, interviewer, participant, roles
related: check-editor, record-focus-group, transcribe-voices, studies-setup
---

In the editor you can rename speakers and fix turns or short replies that ended up under the wrong person.

## Steps

1. Open the {ui:editor.speakers} panel on the right.
2. Click a speaker's name, type the new name (for example `Interviewer` or `P01`) and press {Enter}. The name updates on every turn and in inline listening sounds throughout the transcript.
3. If someone is missing from the list, click {ui:editor.newSpeaker}.
4. Click the speaker's name on the left of any paragraph to assign that whole turn to someone else.

## Splitting, merging and reassigning turns

- **Split a turn.** Place the cursor where the next speaker begins and press {Enter}. The paragraph splits into two turns; click the new turn's speaker label to pick the right speaker.
- **Merge turns.** Place the cursor at the very start of a turn and press {Backspace}. Its text merges into the turn above it.
- **Reassign part of a turn with {ui:editor.saidBy}.** Select one or more words inside another speaker's turn. A {ui:editor.saidBy} button appears below your selection (not while the {ui:coding.title} panel is open: {ui:coding.pick} is there instead). Pick the right speaker:
  - **One sentence** stays inline as a bracketed reply, for example `[Interviewer: yes, right]`. Annotations, pauses and other replies in the selection stay too, right after it; filler sounds such as `[um]` in it are left out.
  - **More than one sentence** is split out into a turn of its own.
  - **The whole paragraph** selected? That changes the speaker of the entire turn.

::: beginner How speakers are named automatically in a study
When a two-speaker interview belongs to a study, the app names the speakers automatically after transcribing when it is clear who asks the questions: that speaker gets the {ui:study.interviewerLabel} from {ui:library.studySettings} (by default `Interviewer`), and the other speaker gets the interview's participant code (such as `P01`). When it is not clear, they stay `Speaker 1` and `Speaker 2` and you fill in the names yourself. Always check while proofreading that the two roles are not swapped.
:::

::: expert Details and voice recognition
- The editor has eight speaker colours, matching focus groups of up to eight speakers.
- If the experimental [[transcribe-voices]] option is enabled for the study, the {ui:editor.speakers} panel may show which speaker matches the interviewer's voice or ask you to confirm it with one click.
- Inline replies such as `[P01: yes]` keep their audio timestamps and update automatically if you rename that speaker later.
:::

::: tip Short turns on a single microphone
On a single-microphone recording, very short turns ("yes", "no", "mm") are the most likely to land on the wrong speaker. Use {ui:editor.saidBy} to assign them cleanly without cut and paste.
:::
