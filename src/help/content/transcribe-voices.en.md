---
title: Recognising the interviewer by voice (experimental)
category: transcribe
order: 40
summary: Let the app remember the interviewer's voice within one study — how to enable and use it, privacy requirements and how to erase voice prints.
keywords: voice recognition, voice print, interviewer, biometric, experimental, gdpr, privacy, forget
related: studies-setup, check-speakers, privacy-overview, check-progress
---

With {ui:study.voice.title}, the app can remember what the interviewer's voice sounds like within one study, so it automatically names the interviewer in other interviews of **the same study**. This trial feature is off by default.

## Steps

1. Open {ui:library.studySettings} for your study and scroll to {ui:study.voice.title}.
2. Turn the switch on. (This switch and its buttons act immediately, separate from {ui:common.save}.)
3. **Teach the voice:** mark a checked interview as {ui:interview.review_checked} ([[check-progress]]), making sure the interviewer carries the name set under {ui:study.interviewerLabel} (or the interviewer's name). If you already have checked interviews, click {ui:study.voice.learn}.
4. **Apply to other interviews:** for new interviews in the study, the app looks for the interviewer automatically after transcription. For existing unchecked interviews, click {ui:study.voice.apply}.
5. **Confirm uncertain matches:** when the match is clear, the app names the speaker automatically. When unsure, the {ui:editor.speakers} panel in the editor asks you to confirm.
6. **Switch off or erase:** remove a single print with {ui:study.voice.forget}, erase all of them with {ui:study.voice.forgetAll}, or turn off {ui:study.voice.title} — switching it off immediately deletes every stored voice print for that study.

::: beginner Why use this alongside normal speaker naming?
In a two-speaker study interview, the app normally guesses who the interviewer is by who asks the questions. That works most of the time, but can slip when a participant asks many questions back. Remembering the interviewer's voice makes speaker naming much steadier across a series of interviews.
:::

::: privacy Biometric data (GDPR Article 9)
A voice print is 256 numbers (not audio; speech cannot be played back from it), yet because it identifies a person it counts as **biometric data** under GDPR Article 9.
- Only enable this with the interviewer's **explicit consent**, and note it in your data management plan or ethics application where required.
- The app **only** makes prints of the interviewer, never of participants.
- Prints live locally in one file per study inside `voices`, are never compared across studies, never transmitted and are **not** included when sharing a ZIP.
- They are erased automatically when you switch the feature off, delete or remove an interview from the study, or delete the study.
:::

::: expert Requirements and thresholds
- **Requirements:** the local speaker model (27 MB) and decoded audio (not available for ZIP-imported interviews without recordings).
- **Learning:** at least 20 s of clean interviewer speech with consistency ≥ 0.80. Up to the 30 newest prints per study are kept.
- **Matching:** automatic naming requires score ≥ 0.60, at least 30 s of speech and a 0.15 margin over other speakers; a score of at least 0.45 that does not meet all three asks for confirmation in the editor. In two-speaker interviews, the other speaker receives the participant code automatically.
:::
