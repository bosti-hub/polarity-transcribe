---
title: Focus groups
category: record
order: 50
summary: How to prepare a group discussion of four to eight speakers, how the app separates voices and where the limits lie.
keywords: focus group, group discussion, group, multiple speakers, moderator, 8 speakers, diarisation
related: record-import, transcribe-options, check-speakers, studies-interview-details
---

On a single recording, Polarity Transcribe can tell up to eight speakers apart. Here is how to prepare a focus group.

## Steps

1. Import the focus group recording as {ui:library.kindConversation}.
2. In {ui:setup.title}, under {ui:setup.speakers}, choose {ui:setup.group}.
3. In the dropdown next to it, pick the total number of speakers (4 to 8). **Count the moderator too.**
4. Trim away small talk before and after the discussion under {ui:setup.trimTitle}, then click {ui:setup.toOptions}.
5. If you are working inside a study, you can link multiple participants under {ui:interview.title} using {ui:interview.addParticipantHint}.
6. Click {ui:setup.start}, then review and rename the speakers in the editor's {ui:editor.speakers} panel ([[check-speakers]]).

::: beginner Why do I have to enter the number of speakers myself?
The app does not count speakers automatically, because one person's voice can vary enough (quiet vs. animated) to look like two different voices. You already know how many people were at the table.

When recording, place the recorder in the middle of the table on a soft surface (such as a notebook) to dampen table knocks, and ask participants to avoid talking over one another when possible.
:::

::: warning Check speaker labels carefully
In a single-microphone focus group, speakers are separated by voice alone. People with similar voices can end up under one speaker label, and very short turns ("yes", "right") are the most likely to be misattributed. Plan to verify speaker labels as you proofread.
:::

::: expert How it works and limits
- **Voice clustering:** the app uses the local speaker model (WeSpeaker, 27 MB) to cluster speech into the chosen number of speakers (4 to 8). The editor provides eight speaker colours.
- **No stereo direction:** with a stereo recorder, sound direction is only used for two or three speakers, not for groups.
- **No automatic role naming:** automatically naming the interviewer and participant code in a study only applies to two-speaker conversations.
- **Online focus groups:** in {ui:record.entry}, multiple people on the remote side of the call share one track and are not yet split by voice.
- **Field status:** focus groups still have limited field testing on real recordings; expect some extra speaker cleanup.
:::
