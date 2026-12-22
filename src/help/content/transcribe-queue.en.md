---
title: The queue and progress
category: transcribe
order: 30
summary: Transcribing multiple interviews in sequence, the progress screen, interrupting and resuming, and speed settings (GPU, CPU, fast mode).
keywords: queue, progress, transcribe all, interrupt, resume, background, gpu, cpu, speed, fast mode
related: start-model, transcribe-options, record-batch, ref-troubleshooting
---

Polarity Transcribe runs one transcription at a time in the background. You can keep reading, editing or preparing other interviews while it works, and queue multiple recordings to run one after another.

## Steps

1. **Start one interview:** click {ui:setup.start} in {ui:setup.title}. The progress screen shows the overall percentage, estimated time left, each stage and the most recently recognised text under {ui:progress.livePreview}. If another transcription is still running, it shows {ui:progress.queuedTitle} instead, and the interview starts by itself when that one is done; {ui:progress.stop} takes it out of the queue again.
2. **Queue multiple interviews:** on the start screen (or inside a study), click {ui:library.transcribeAll}. Every interview in view that has a recording and is waiting, interrupted or failed is queued oldest first. Waiting interviews show the {ui:library.queued} badge.
3. **Keep working in the background:** click {ui:progress.toOverview} (or the back button) to leave the progress screen. Transcription keeps running, and its progress bar also appears in the interview list.
4. **Interrupt and resume:** click {ui:progress.stop} to pause cleanly after the current fragment — or simply close the app. Everything already recognised is saved. Reopen the interview later and click {ui:progress.resume} to continue where it stopped. If you were transcribing an interview **again**, you simply keep the transcript you had after stopping; it is only replaced once the new transcription is finished. Note: interrupting the interview that is running also takes the waiting interviews out of the queue. Click {ui:library.transcribeAll} afterwards to start them again.
5. **Adjust speed settings (optional):** open {ui:common.settings} > {ui:settings.transcription} for {ui:settings.fastMode}, {ui:settings.useGpu} and {ui:settings.threads}.

::: beginner Can I keep using my computer or close the app?
Yes. The app keeps your computer awake while transcribing, so you can work on something else or let a whole study run overnight. Just leave your laptop lid open so the system does not go to sleep.

Need to pack up? Click {ui:progress.stop} or close the app — nothing already transcribed is lost. Note that after restarting the app, an older queue does not resume on its own: click {ui:library.transcribeAll} again to pick up every unfinished interview.
:::

::: tip Run a whole series overnight
Drop all recordings of your study into the app, plug in your charger and click {ui:library.transcribeAll}. The app works through the entire list one by one.
:::

::: expert Graphics card, processor and fast mode
- **{ui:settings.useGpu}:** on by default whenever a faster graphics card or chip is present (Metal on Apple Silicon Macs, Vulkan on Windows). A dedicated graphics card is many times faster than the CPU; Apple Silicon Macs also gain a large boost from their GPU. For an unrecognised integrated or entry-level GPU, the first transcription benchmarks it against the CPU on a few seconds of audio (once per app version, up to a minute) and keeps whichever is faster. Turn this off only if you run into graphics issues.
- **{ui:settings.threads}:** defaults to {ui:settings.threadsAuto} (physical processor cores, capped at 8).
- **{ui:settings.fastMode}:** roughly 30% faster, trading a little accuracy and sensitivity to hesitations.
- **Priority:** interviews from your library go ahead of waiting batch files; the file already being transcribed is finished first ([[record-batch]]).
- **On failure:** if a job fails, the screen displays the error together with {ui:progress.backToSetup} and {ui:common.retry}.
:::
