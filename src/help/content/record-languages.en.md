---
title: Other languages
category: record
order: 60
summary: Transcribing interviews in 30 languages, what less reliable means, label language and the automatic language check.
keywords: languages, other language, foreign, german, french, spanish, less reliable, language check, tags
related: transcribe-options, transcribe-terms, studies-setup, check-annotations
---

Polarity Transcribe can transcribe recordings in **30 languages**. The interview language is separate from the app's interface language ({ui:common.dutch} or {ui:common.english}).

## Steps

1. In {ui:setup.title}, go to step 2 ({ui:setup.options}), or open {ui:library.studySettings} to set the default language for a whole study.
2. Under {ui:setup.language}, choose {ui:common.dutch}, {ui:common.english}, or pick another language from {ui:common.otherLanguage}.
3. The app remembers the last interview language you chose for your next standalone recording.

## Supported languages

- **Higher reliability (19 languages):** Dutch, English, German, French, Spanish, Italian, Portuguese, Polish, Turkish, Romanian, Ukrainian, Russian, Czech, Swedish, Danish, Norwegian, Finnish, Catalan and Indonesian.
- **Marked {ui:common.lessReliable} (11 languages):** Bulgarian, Greek, Hungarian, Slovak, Croatian, Slovenian, Lithuanian, Latvian, Estonian, Vietnamese and Hindi.

::: beginner What changes with another language?
You can keep the app in English while transcribing a French or Spanish interview. The app's own labels — such as `[silence 3.5s]`, `[inaudible]` and default speaker names like `Speaker 1` — stay in your interface language (English or Dutch).

Dutch and English are the most thoroughly tuned, including filler words and inline listener reactions. German, French, Spanish and Italian also include filler words and common reactions. For the remaining languages, only general hesitation sounds (`uhm`, `hm`) are kept.
:::

::: warning What does less reliable mean?
Languages marked {ui:common.lessReliable} do work, but the speech model makes noticeably more errors in them than in Dutch or English. Plan for extra proofreading time against the audio.
:::

::: expert Automatic language check and unsupported scripts
- **Automatic language check:** at the start of every new transcription, the app listens to the opening speech chunks and checks them against all 30 languages. If the interview was accidentally set to the wrong language, the app switches automatically and says so in the editor's {ui:editor.info} panel, while keeping the label language unchanged.
- **Why are some languages missing?** The app currently supports only languages written left-to-right with spaces between words. Languages without word spaces (such as Chinese, Japanese and Thai) and right-to-left scripts (such as Arabic, Hebrew, Persian and Urdu) are not supported yet.
- **Spell check:** the optional spell check in the editor depends on the dictionaries installed on your operating system.
:::
