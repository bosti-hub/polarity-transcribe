---
title: Instellingen, updates en verwijderen
category: reference
order: 40
summary: Alle onderdelen van Instellingen, hoe updates werken, waar je gegevens staan en hoe je interviews of studies verwijdert.
keywords: instellingen, taal, thema, donker, updates, gegevensmap, opslagmap, verwijderen, opname verwijderen, studie verwijderen, bitlocker, filevault
related: privacy-overview, start-model, ref-shortcuts, ref-troubleshooting
---

Via het tandwiel ({ui:common.settings}) pas je de app aan. Elke wijziging werkt direct; er is geen opslaanknop.

## Overzicht van Instellingen

- **{ui:settings.general}:** {ui:settings.uiLanguage} (Nederlands of Engels, los van de interviewtaal) en {ui:settings.theme} ({ui:settings.themeSystem}, {ui:settings.themeLight}, {ui:settings.themeDark}).
- **{ui:settings.editorSection}:** {ui:settings.rewind} (uit of 1–5 s), eigen toetsen of voetpedalen voor {ui:settings.keyPlayPause}, {ui:settings.keyBack} en {ui:settings.keyForward} ([[ref-shortcuts]]), en {ui:settings.spellcheck}.
- **{ui:settings.transcription}:** {ui:models.title} (downloaden, wisselen, offline importeren, verwijderen), {ui:settings.wordList}, {ui:settings.fastMode}, {ui:settings.useGpu}, {ui:settings.threads} en {ui:settings.doubtThreshold}.
- **{ui:coding.title}:** {ui:settings.coderName} voor het vergelijken met een medecodeur.
- **{ui:watch.title}:** vaste map kiezen voor nieuwe opnames, plus {ui:watch.study} en {ui:watch.transcribe} ([[record-watch-folder]]).
- **{ui:settings.privacy}:** {ui:settings.dataFolder} met {ui:settings.openFolder}, plus {ui:settings.checkUpdates} en {ui:settings.checkNow}.
- **{ui:help.title}:** {ui:settings.openHelp}, {ui:settings.helpLevel} ({ui:help.levelBeginner} of {ui:help.levelExpert}), en {ui:tutorial.openLong}.
- **{ui:settings.about}:** versie, MIT-licentie, {ui:settings.sourceCode}, {ui:settings.reportProblem} en {ui:settings.systemInfo}.

## Updates

Bij het opstarten controleert de app via GitHub of er een nieuwe versie is. Verschijnt er een melding op het startscherm, klik dan op {ui:update.now} (niet terwijl er een transcriptie, opname, batch of import loopt). De update wordt op handtekening gecontroleerd; projecten en instellingen blijven bewaard. Zet {ui:settings.checkUpdates} uit om volledig offline te werken.

Heb je de app uit de **Microsoft Store**? Dan houdt de Store hem bij en zoekt de app zelf niet naar updates.

## Waar je gegevens staan

Projecten, afgeleide audiokopieën, modellen en instellingen staan lokaal in de {ui:settings.dataFolder}:

- **Windows:** `%LOCALAPPDATA%\nl.polarity.transcribe` (lokaal, synchroniseert niet met een roaming profile). De Store-versie gebruikt dezelfde map: je studies blijven staan als je de app verwijdert of overstapt tussen de versie van GitHub en die uit de Store. Alleen als je bij het verwijderen van de GitHub-versie aanvinkt dat ook de app-gegevens weg moeten, verdwijnt alles, ook opnames die nergens anders staan. Wil je alles weg, verwijder dan ook deze map ({ui:settings.openFolder}).
- **Mac:** `~/Library/Application Support/nl.polarity.transcribe`.

Geïmporteerde opnames worden nooit verplaatst of aangepast. Alleen bij een opname die je in de app maakte, online of in dezelfde ruimte, is het bestand in de projectmap de enige kopie; exporteer die eerst als je hem wilt bewaren.

## Interviews, opnames en studies verwijderen

1. **Interview:** open {ui:home.more} naast het interview > {ui:common.delete} > {ui:home.deleteConfirm}. Het transcript en de afgeleide audiokopieën verdwijnen; originele geïmporteerde opnames en exports blijven staan (een opname die je in de app maakte, verdwijnt wel mee).
2. **Opname vóór transcriberen:** klik in {ui:setup.title} op {ui:setup.removeFile} (het origineel blijft staan; bij een opname die je in de app maakte vraagt de app het eerst, want die opname is de enige kopie).
3. **Studie:** open {ui:home.more} naast de studie (of {ui:library.studySettings}) > {ui:study.delete}. Kies {ui:library.deleteStudyOnly} (interviews blijven onder {ui:library.all}, met hun codes) of {ui:library.deleteStudyAll}. Dat laatste vraagt de app nog een keer, met de mogelijkheid om eerst een ZIP te bewaren.

::: privacy Schijfversleuteling
Verwijderen is op een SSD geen forensisch wissen. Gebruik schijfversleuteling (BitLocker of FileVault) en verwijder projecten zodra je klaar bent (zie [[privacy-overview]]).
:::
