---
title: Audio en video importeren
category: record
order: 20
summary: Welke bestandsformaten werken, hoe je een of meer opnames importeert en bijsnijdt, en wat er met je originele bestand gebeurt.
keywords: importeren, audio, video, slepen, mp3, m4a, wav, mp4, bijsnijden, inkorten, datum, origineel
related: record-new, record-two-mics, transcribe-options, privacy-overview
---

Je kunt losse of meerdere audio- en videobestanden rechtstreeks in de app slepen of via de verkenner kiezen. Bij een videobestand leest de app alleen het geluidsspoor uit.

## Stappen

1. **Sleep je bestand(en) op het startscherm**, of klik op {ui:home.new} (of {ui:library.newInterview}) en blader naar de bestanden.
   - **1 bestand:** de app opent direct {ui:setup.title}.
   - **2 bestanden (bij een gesprek):** de app vraagt in {ui:library.twoFilesTitle} of het {ui:library.twoFilesSame} is (twee microfoons, zie [[record-two-mics]]) of {ui:library.twoFilesSeparate}.
   - **3 of meer bestanden** (of 2+ als {ui:library.kindLecture}): elk bestand wordt een eigen interview en wordt een voor een op de achtergrond ingelezen.
2. **Controleer naam en datum.** De bestandsnaam wordt de titel van het interview (liggende streepjes worden spaties). De datum komt standaard uit de bestandsdatum van de opname; die kun je later wijzigen bij {ui:interview.title}.
3. **Snijd begin en einde bij (optioneel).** Onder {ui:setup.trimTitle} zie je de waveform. Sleep de begin- en eindrand, zet de afspeelpositie met {Space} en druk op {I} ({ui:setup.setIn}) of {O} ({ui:setup.setOut}), of typ tijden in {ui:setup.inPoint} en {ui:setup.outPoint}. Met {ui:setup.resetTrim} selecteer je weer de hele opname.
4. Klik op {ui:setup.toOptions} om de taal en opties na te kijken ([[transcribe-options]]).

::: beginner Waarom begin en einde bijsnijden?
Aan het begin en einde van een opname staat vaak geklets, geritsel of stilte. Knip je dat weg, dan gaat het transcriberen sneller en raakt de sprekerherkenning niet in de war door andere stemmen vóór het gesprek. Alleen het gemarkeerde stuk wordt getranscribeerd.
:::

::: privacy Je originele bestand blijft onaangeroerd
De app opent je oorspronkelijke opname alleen om te lezen. Het bestand wordt nooit gewijzigd, verplaatst of verwijderd. Voor afspelen, de waveform en transcriberen maakt de app een eigen werkkopie in haar lokale opslagmap. Verwijder je een interview in de app, dan blijft je origineel gewoon staan.
:::

::: expert Formaten, waarschuwingen en sneltoetsen
- **Audio:** `m4a`, `m4b`, `mp3`, `mp2`, `wav`, `w64`, `aac`, `ogg`, `oga`, `opus`, `spx`, `flac`, `wma` (ook WMA Voice), `aiff`, `aif`, `aifc`, `amr`, `awb`, `3ga`, `caf`, `dss` (Olympus/Philips dictafoons), `gsm`, `mka`, `weba`.
- **Video:** `mp4`, `mov`, `mkv`, `webm`, `m4v`, `3gp`, `3g2`, `wmv`, `avi`, `ts`, `mts`, `m2ts`, `mpg`, `mpeg`, `flv`, `mxf` (alleen het geluid wordt uitgelezen).
- **Propriëtaire formaten:** versleutelde of gesloten formaten zoals `.ds2` (DSS Pro), oude Sony `.dvf`/`.msv` en DRM-beveiligde `.m4p` kunnen niet direct worden gelezen; zet ze eerst in de software van de recorder om naar WAV of MP3.
- **Oversturing:** is de opname op veel plekken te hard opgenomen, dan toont de app een waarschuwing op de opnamekaart.
- **Vervangen of verwijderen:** via het `…`-menu op de opnamekaart in {ui:setup.title} kies je {ui:setup.replace} of {ui:setup.removeFile}.
- **Sneltoetsen op de waveform:** {Space} (afspelen/pauzeren), {I} (begin), {O} (einde), {+} en {-} (in- en uitzoomen).
- **Tijden bij export:** ook als je een stuk wegsnijdt, blijven tijdcodes bij export standaard gelijk lopen met je oorspronkelijke opnamebestand.
:::
