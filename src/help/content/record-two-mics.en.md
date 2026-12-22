---
title: Two microphones or phones
category: record
order: 30
summary: Combine two recordings or a split-stereo file with one speaker per channel for much more reliable speaker attribution.
keywords: two microphones, two phones, split stereo, alignment, sync, overlap, bleed, placement
related: record-import, record-online, transcribe-options, check-speakers
---

When each speaker is close to their own microphone (for example two phones or a dual wireless clip-on mic set), the app tells speakers apart far more reliably than with a single recording.

## Steps

1. **Add both recordings to one interview.**
   - **Two separate files:** drop both files onto the start screen at once and pick {ui:library.twoFilesSame}. Or open one file first and click {ui:setup.addSecond} in {ui:setup.title}.
   - **One split-stereo file** (speaker 1 on left, speaker 2 on right): import that single file. Under {ui:setup.stereoTitle}, the app usually detects automatically whether it is {ui:setup.stereoAsTwo} or {ui:setup.stereoAsOne} (such as a safety track), and lets you override it.
2. **Check the alignment.** With two separate files, the app aligns them automatically under {ui:setup.trimTitle}. While {ui:setup.linkTracks} is on, start and end move together. Use {ui:setup.mute} on a track to listen to one microphone at a time.
3. **If automatic alignment fails**, the app warns you and you can trim each track individually.
4. Click {ui:setup.toOptions} and start the transcription.

::: beginner Do both phones have to start at the exact same second?
No. One phone can start half a minute earlier than the other. The app finds the exact offset automatically and also compensates for tiny clock-drift differences between the two devices while transcribing.

**Good placement:**
- Place each phone about 20 to 50 cm in front of its speaker, or clip a lapel mic to the collar.
- Choose a quiet room without heavy echo or clattering cups.
- Make a quick 10-second test recording first.
:::

::: tip Put phones in flight mode
This stops incoming calls or notification chimes from interrupting the recording or landing on the audio track.
:::

::: expert Bleed, overlap and limits
- **One microphone per speaker:** the app removes bleed picked up from the other speaker (down to a single word) and marks genuinely simultaneous speech as `[overlapping]`.
- **Both microphones hear everyone equally** (for example two phones sitting close together on a table): the app separates speakers by which microphone the sound reaches first, and notifies you in the editor.
- **Single-track stretch:** a part that only the first recording covers is assigned to speaker 1. A part that only the second recording covers (the first one started later or stopped earlier) is not transcribed: in that case open the longest recording first and add the other with {ui:setup.addSecond}. The app warns you when the second recording is at least a minute longer.
- **Checking in the editor:** the {ui:editor.info} panel shows sync offset, clock drift (ppm) and microphone separation (dB). During playback you can listen to track 1, track 2 or {ui:editor.listenBoth}.
:::
