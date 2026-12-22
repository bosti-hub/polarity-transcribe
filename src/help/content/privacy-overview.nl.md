---
title: Wat verlaat je computer – en wat niet
category: privacy
order: 20
summary: Precies welke verbindingen de app maakt, waar gegevens op je computer staan en hoe je ze veilig verwijdert.
keywords: privacy, AVG, GDPR, offline, internet, opslag, map, verwijderen, BitLocker, FileVault, versleuteling, ethische commissie
related: privacy-pseudonyms, coding-llm, transcribe-voices, ref-settings
---

Alle verwerking van opnames en transcripten gebeurt lokaal op je computer. De app heeft geen account, geen telemetrie, geen gebruiksstatistieken en geen foutrapportage.

## Internetverkeer van de app

De app maakt slechts twee soorten verbinding, nooit met jouw gegevens:

1. **Modellen downloaden.** Alleen als jij dat start: het spraakmodel van `huggingface.co` en het stemmodel van `github.com` via HTTPS, met SHA-256-controle. Daarna werkt de app offline. Met {ui:models.importFile} importeer je modellen ook zonder internet.
2. **Updatecontrole.** Bij het opstarten (en via {ui:settings.checkNow}) haalt de app `latest.json` op bij `github.com` over HTTPS (GitHub ziet IP-adres, tijdstip, app-versie en besturingssysteem). Zet {ui:settings.checkUpdates} in {ui:common.settings} uit als je geen verbinding wilt. Een update installeert pas na klikken op {ui:update.now} en controle van de digitale handtekening. De Store-versie controleert niet zelf: daar werkt de Microsoft Store de app bij.

## Wanneer verlaten gegevens wel je computer?

Alleen wanneer jij zelf iets exporteert, deelt of kopieert:

- **Exports en {ui:share.export}.** Geëxporteerde bestanden (Word, CSV, QDPX, audio, ZIP) staan waar jij ze opslaat en vallen daarna buiten de app.
- **{ui:coding.withModel}.** De app verbindt niet met een chatdienst; jij kopieert of bewaart zelf een gepseudonimiseerd pakket en plakt dat in een toegestane dienst. Ook gepseudonimiseerde tekst is een persoonsgegeven (AVG artikel 4(5)).
- **Map in de gaten houden.** De app leest alleen lokaal; synchronisatie via OneDrive, iCloud of Google Drive loopt via die dienst.

## Waar alles wordt opgeslagen

Projecten, werkkopieën, instellingen en modellen staan in de lokale opslagmap ({ui:common.settings} > {ui:settings.privacy} > {ui:settings.openFolder}):

- **Windows:** `%LOCALAPPDATA%\nl.polarity.transcribe` (lokaal, niet gesynchroniseerd via roaming-profielen).
- **macOS:** `~/Library/Application Support/nl.polarity.transcribe`.

Geïmporteerde opnames blijven onaangeroerd (alleen-lezen); ze worden alleen gekopieerd als je daarom vraagt ({ui:studyExport.originals} bij een studie-export, of {ui:batch.embed} bij ondertitels). Alleen een opname die je in de app maakt, online of in dezelfde ruimte, staat als enige kopie (`recording.m4a`) in de projectmap. Er gaan geen bestanden naar de tijdelijke systeemmap.

Transcribeer je een interview opnieuw, of lees je een gecorrigeerde versie in, dan bewaart de app de tekst van daarvóór in de projectmap. Die kopie gaat niet mee in een export of ZIP, en verdwijnt als je het interview verwijdert.

## Verwijderen en schijfversleuteling

Een project verwijderen wist de projectmap (transcript en werkkopieën), maar laat geïmporteerde originelen en exports staan (een opname die je in de app maakte is dan wel weg). Dit is gewone bestandsverwijdering, geen forensisch wissen op een SSD.

::: beginner Schijfversleuteling en back-ups
De app versleutelt zelf niets. Zet schijfversleuteling aan op je computer (**BitLocker** op Windows, **FileVault** op macOS) en let op eigen back-up- of syncsoftware zoals OneDrive, iCloud of Time Machine.
:::

::: expert Derden, stemafdrukken en ethische toetsing
- `whisper.cpp`, Silero VAD, WeSpeaker (ONNX Runtime zonder telemetrie) en FFmpeg (zonder netwerkondersteuning) draaien volledig lokaal.
- De optionele functie {ui:study.voice.title} bewaart lokale stemafdrukken in `voices` (niet in ZIP, gewist bij uitzetten of verwijderen). Dat zijn biometrische gegevens (AVG artikel 9): gebruik ze alleen met toestemming van de interviewer.
- De volledige verklaring voor ethische commissies staat in `PRIVACY.md` bij de broncode.
:::

::: privacy Volledig offline werken
Importeer de modellen met {ui:models.importFile} en zet {ui:settings.checkUpdates} uit vóórdat je opnames toevoegt. De app maakt dan geen enkele netwerkverbinding.
:::
