---
title: Een spraakmodel kiezen
category: start
order: 40
summary: Welke spraakmodellen er zijn, hoe groot ze zijn, hoe je ze downloadt of offline importeert, en wanneer je wisselt.
keywords: spraakmodel, whisper, downloaden, grootte, standaard, licht, maximaal, offline, importeren, stemmodel
related: start-first-interview, transcribe-queue, privacy-overview, ref-troubleshooting
---

Om spraak naar tekst om te zetten heeft de app eenmalig een spraakmodel nodig. Je kiest het bij de eerste start, of later in {ui:common.settings}.

## De modellen

| Model | Technisch model | Grootte | Wanneer kiezen? |
|---|---|---|---|
| {ui:models.standard} | Whisper large-v3-turbo | ca. 874 MB | {ui:models.recommended}. Beste balans tussen snelheid en nauwkeurigheid. |
| {ui:models.light} | Whisper small | ca. 190 MB | Ongeveer drie keer sneller, maar merkbaar meer fouten. Alleen voor trage laptops. |
| {ui:models.max} | Whisper large-v3 | ca. 1,1 GB | Iets nauwkeuriger, maar veel trager zonder snelle grafische kaart. |

Samen met het spraakmodel downloadt de app een klein stemmodel (27 MB) om sprekers op één opname uit elkaar te houden. Ontbreekt dat bestand later, dan verschijnt bij het actieve model een melding met de knop {ui:models.extrasDownload}.

## Stappen

1. Open {ui:common.settings} en ga naar {ui:models.title} onder {ui:settings.transcription}. (Bij de eerste start klik je op {ui:models.moreOptions} om naast {ui:models.standard} ook de andere modellen te zien.)
2. Klik bij het gewenste model op {ui:models.download}. Tijdens het downloaden kun je op {ui:models.pause} klikken en later doorgaan met {ui:models.resume}.
3. Na het downloaden controleert de app het bestand automatisch ({ui:models.verifying}).
4. Heb je meerdere modellen geïnstalleerd, klik dan op {ui:models.use} om te wisselen. Via {ui:models.more} > {ui:models.remove} verwijder je een model weer om schijfruimte vrij te maken.

::: beginner Welk model kies ik als beginner?
Kies {ui:models.standard}. Het werkt goed voor Nederlands, Engels en de andere talen, en is voor bijna elke computer de beste keuze. Schakel pas over op {ui:models.light} als het transcriberen op jouw laptop echt te lang duurt, en weet dat je dan meer fouten moet verbeteren.
:::

::: privacy Offline na één download
De app downloadt spraakmodellen van Hugging Face en het stemmodel van GitHub, over HTTPS, en controleert elk bestand met een ingebouwde SHA-256-controlesom. Er worden geen opnames of gegevens verstuurd. Zodra de modellen binnen zijn, werkt transcriberen volledig offline.
:::

::: expert Offline installeren zonder internet
Werk je op een computer die nooit aan internet mag? Download het gewenste `.bin`-modelbestand en het stemmodel (`.onnx`) op een andere computer, zet ze over en klik in {ui:models.title} twee keer op {ui:models.importFile} — één keer voor elk bestand. De directe links voor het model {ui:models.standard} en het stemmodel staan in de README van het project. De app vereist op Windows een 64-bits processor met AVX2 en op Mac een Apple Silicon-chip (M1 of nieuwer).
:::
