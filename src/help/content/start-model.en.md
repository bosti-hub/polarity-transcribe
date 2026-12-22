---
title: Choosing a speech model
category: start
order: 40
summary: Which speech models exist, how large they are, how to download or import them offline, and when to switch.
keywords: speech model, whisper, download, size, standard, light, maximum, offline, import, voice model
related: start-first-interview, transcribe-queue, privacy-overview, ref-troubleshooting
---

To turn speech into text, the app needs a one-time speech model. You choose it on first launch, or later in {ui:common.settings}.

## The models

| Model | Engine model | Size | When to choose it |
|---|---|---|---|
| {ui:models.standard} | Whisper large-v3-turbo | ~874 MB | {ui:models.recommended}. Best balance of speed and accuracy. |
| {ui:models.light} | Whisper small | ~190 MB | About three times faster, but noticeably more errors. Only for slow laptops. |
| {ui:models.max} | Whisper large-v3 | ~1.1 GB | Slightly more accurate, but much slower without a fast graphics card. |

Together with the speech model, the app downloads a small speaker model (27 MB) to tell voices apart on a single recording. If that file is ever missing, a notice with {ui:models.extrasDownload} appears on the active model.

## Steps

1. Open {ui:common.settings} and scroll to {ui:models.title} under {ui:settings.transcription}. (On the welcome screen, click {ui:models.moreOptions} to reveal the other models alongside {ui:models.standard}.)
2. Click {ui:models.download} on the model you want. While downloading, you can click {ui:models.pause} and continue later with {ui:models.resume}.
3. Once downloaded, the app checks the file automatically ({ui:models.verifying}).
4. If you have more than one model installed, click {ui:models.use} to switch. To free disk space, open {ui:models.more} > {ui:models.remove}.

::: beginner Which model should I pick?
Choose {ui:models.standard}. It performs well in Dutch, English and the other supported languages, and is the best fit for almost every computer. Only switch to {ui:models.light} if transcription is painfully slow on your laptop, and expect more proofreading afterwards.
:::

::: privacy Offline after one download
The app downloads speech models from Hugging Face and the speaker model from GitHub over HTTPS, verifying each file against a built-in SHA-256 checksum. No recordings or personal data are sent. Once the models are installed, transcription works completely offline.
:::

::: expert Installing without internet access
Working on a computer that must stay offline? Download the `.bin` speech model and the `.onnx` speaker model on another computer, copy them over and click {ui:models.importFile} under {ui:models.title} twice — once for each file. Direct download URLs for the {ui:models.standard} model and the speaker model are listed in the project README. Transcription requires a 64-bit processor with AVX2 on Windows, or an Apple Silicon Mac (M1 or newer).
:::
