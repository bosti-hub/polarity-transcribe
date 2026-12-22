---
title: Problemen oplossen
category: reference
order: 30
summary: Oplossingen voor veelvoorkomende problemen met installeren, opnemen, spraakmodellen, snelheid en importeren.
keywords: problemen, fout, smartscreen, gatekeeper, mac, windows, geen geluid, microfoon, toestemming, model downloaden, traag, twijfelwoorden, importeren, systeeminformatie
related: start-model, record-online, check-doubts, ref-settings
---

Kom je ergens niet uit? Hieronder staan de meest voorkomende problemen met directe oplossingen. Staat je probleem er niet bij, dan kan een AI-assistent met deze handleiding meedenken ([[assistant-guide]]).

## Waarschuwing bij het installeren (Windows en Mac)

- **Windows (SmartScreen):** de installer van GitHub is niet ondertekend met een betaald certificaat, dus Windows waarschuwt de eerste keer. Bij de melding *Windows heeft uw pc beschermd* klik je op **Meer informatie** en daarna op **Toch uitvoeren**. Je hebt geen beheerdersrechten nodig.
- **Mac:** vanaf versie 1.0 is de app ondertekend en door Apple gecontroleerd (genotariseerd): sleep hem naar **Programma's** en open hem gewoon. Bij een oudere versie kan macOS zeggen dat de app niet gecontroleerd kan worden of beschadigd is. Open dan **Systeeminstellingen > Privacy en beveiliging**, scrol naar beneden en klik op **Open toch**; op macOS 13 of 14 werkt ook rechtsklikken op de app > **Open**.
- **Na de update naar 1.0 op een Mac** vraagt macOS nog één keer toestemming voor de microfoon en het systeemgeluid, omdat de handtekening van de app veranderd is.

## Geen geluid of stil spoor bij online opnemen

Gebruik vóór elk gesprek {ui:record.testRun} op het opnamescherm (zie [[record-online]]).

- **Microfoon blijft stil:** controleer of de juiste microfoon is gekozen en niet gedempt is, en geef de app toestemming. Op een Mac: **Systeeminstellingen > Privacy en beveiliging > Microfoon**. Op Windows: **Instellingen > Privacy en beveiliging > Microfoon** (zet toegang voor desktop-apps aan).
- **Geen computergeluid:** controleer of het volume aan staat en of je de ander hoort op je actieve koptelefoon of luidsprekers (op Windows 10/11 en macOS 14.6+ neemt de app het actieve computergeluid automatisch op; je hoeft geen apparaat te kiezen). Op een Mac heb je **macOS 14.6 of nieuwer** nodig én toestemming onder **Systeeminstellingen > Privacy en beveiliging > Schermopname en systeemaudio**. Gebruik altijd oortjes of een koptelefoon zodat je microfoon de ander niet opvangt.

## Spraakmodel ontbreekt of download mislukt

Open {ui:common.settings} > {ui:settings.transcription} > {ui:models.title}.

- Een onderbroken of mislukte download hervat je met {ui:models.resume} of {ui:common.retry}.
- Werkt sprekers onderscheiden op één opname niet? Controleer of het stemmodel van 27 MB ontbreekt en klik op {ui:models.extrasDownload}.
- **Geen internet of geblokkeerde firewall op je werkcomputer?** Download de twee modelbestanden op een andere computer (`ggml-large-v3-turbo-q8_0.bin` van Hugging Face en `wespeaker_en_voxceleb_resnet34_LM.onnx` van GitHub), zet ze over via bijvoorbeeld een USB-stick en importeer ze een voor een met {ui:models.importFile} (zie [[start-model]]).

## Transcriberen is traag of start niet

- **Oude processor of Intel-Mac:** op Windows vereist de spraakherkenning een 64-bits processor met AVX2 (ongeveer vanaf 2013); anders toont het startscherm een waarschuwing en kun je op die computer niet transcriberen. Intel-Macs worden niet ondersteund (wel Apple Silicon M1 of nieuwer).
- **Traag op een laptop:** zonder aparte grafische kaart kan transcriberen ongeveer net zo lang duren als de opname zelf. De computer blijft wakker en je kunt op elk moment onderbreken en later hervatten.
- **Versnellen:** controleer in {ui:common.settings} > {ui:settings.transcription} of {ui:settings.useGpu} aan staat (zet die juist uit als een grafische kaart fouten veroorzaakt). Eventueel kun je {ui:settings.fastMode} aanzetten (ongeveer 30% sneller, iets minder nauwkeurig) of kiezen voor het model {ui:models.light} (ongeveer drie keer sneller, maar merkbaar meer fouten in het Nederlands).

## Overal gele twijfelwoorden of veel fouten

- **Opnamekwaliteit:** achtergrondgeluid, galm, afstand tot de microfoon of oversturing veroorzaken de meeste fouten. Bij een overstuurde opname toont de app al een waarschuwing tijdens het voorbereiden.
- **Taal controleren:** de app controleert de gesproken taal automatisch aan het begin; in het paneel {ui:editor.info} zie je of de taal is omgezet.
- **Namen en jargon:** voeg terugkerende namen en vaktermen toe aan {ui:setup.glossary} of {ui:settings.wordList} voordat je transcribeert.
- **Gevoeligheid:** in {ui:common.settings} > {ui:settings.transcription} kun je met {ui:settings.doubtThreshold} minder of meer woorden laten markeren (zie [[check-doubts]]).

## Opslaan lukt niet of de app opent niet

- **{ui:unsaved.title}:** meestal is de schijf vol. Maak ruimte en klik op {ui:common.retry}. Lukt dat niet, bewaar dan met {ui:unsaved.export} een kopie op een andere plek, zoals een USB-stick. Met {ui:unsaved.discard} gaan alleen je laatste wijzigingen verloren.
- **Melding bij het opstarten over je codes:** de vorige keer werd een wijziging van je codes onderbroken en de app kan die niet terugdraaien. Je opnames en transcripten zijn niet veranderd. Maak ruimte en kies **Opnieuw proberen**. Met **Toch openen** kunnen sommige interviews de oude codes hebben en andere de nieuwe; de app bewaart het herstelbestand in de gegevensmap.
- **Een interview kan niet worden gelezen:** is het bestand met de codes van een interview beschadigd, dan ontbreekt dat interview in {ui:library.tabCodes}, {ui:library.tabAnalysis} en {ui:library.tabCoders}, met een melding erboven. Open het interview en kies {ui:unreadable.without}: je begint daar met lege codes, citaten en pseudoniemen, en de app bewaart het beschadigde bestand. Zolang dat niet gebeurd is, maakt de app geen gepseudonimiseerde export van het codeerwerk, omdat er dan namen in kunnen blijven staan.
- **Een opname is nog niet verwerkt:** meestal is de schijf vol. De opname is bewaard. Maak ruimte, sluit de app en open haar opnieuw: ze probeert het dan nog een keer en zet de opname bij je interviews.

## Importeren lukt niet

- **Opname:** controleer of het bestand niet beschadigd is en echt een geluidsspoor bevat (een video zonder geluid mislukt).
- **Eigen transcript:** alleen `.docx`, `.txt` en `.md` worden ondersteund. Zet elke spreker met een dubbele punt aan het begin van een beurt (`I: ...`, `R02: ...`).
- **ZIP-bestand:** alleen ZIP-bestanden die met {ui:share.export} in Polarity Transcribe zijn gemaakt, kunnen worden geïmporteerd. Is het bestand gemaakt met een nieuwere app-versie, werk de app dan eerst bij.
- **REFI-QDA (`.qdpx`):** alleen tekstdocumenten worden ingelezen; pdf, audio, video en afbeeldingen worden overgeslagen.

## Hulp vragen met systeeminformatie

Kom je er niet uit? Open {ui:common.settings} > {ui:settings.about} > {ui:settings.systemInfo}. Klik op {ui:common.copy} en plak de tekst bij je vraag of via {ui:settings.reportProblem}.

::: privacy Wat staat er in systeeminformatie?
De tekst bevat alleen gegevens over je computer en de app (versies, processor, geheugen, grafische kaart, modellen, FFmpeg, recente transcriptiecijfers en foutmeldingen). Opnames, transcripten, interviewnamen en mappaden staan er niet in, en de app verstuurt zelf niets.
:::

::: expert Mac-quarantaine via Terminal
Lukt het openen van een versie van vóór 1.0 via **Systeeminstellingen > Privacy en beveiliging** niet, dan kun je op eigen risico in Terminal het quarantainekenmerk verwijderen met:

```text
xattr -dr com.apple.quarantine "/Applications/Polarity Transcribe.app"
```
:::
