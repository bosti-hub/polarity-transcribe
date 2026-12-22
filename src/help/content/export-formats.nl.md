---
title: Welk formaat voor welk programma?
category: export
order: 10
summary: Kies het juiste exportformaat voor één interview: Word, PDF, analysesoftware, ondertitels of data.
keywords: exporteren, word, docx, pdf, afdrukken, maxqda, atlas.ti, nvivo, refi-qda, qdpx, srt, vtt, ondertitels, ondertitels in video, csv, json, leesversie, dresing, jefferson
related: export-study, privacy-pseudonyms, quotes-make-export, coding-qdpx
---

Vanuit de editor exporteer je één interview naar Word, analysesoftware, ondertitels of ruwe data. Het transcript in de app blijft ongewijzigd.

## Stappen

1. Klik rechtsboven in de editor op {ui:editor.export}.
2. Laat het tabblad op {ui:export.tabTranscript} staan (of kies {ui:quotes.title} voor citaten, zie [[quotes-make-export]]).
3. Kies een formaat en stel eventuele opties in ({ui:export.timestamps}, {ui:export.numbering}, {ui:export.notation}, {ui:export.clean}, {ui:export.anonymize} en {ui:export.withAudio}).
4. Klik op {ui:export.saveAs} (of {ui:export.print} bij {ui:export.pdf}) en kies een map.

## Overzicht van de formaten

| Formaat | Waarvoor geschikt |
|---|---|
| {ui:export.docx} | Lezen, delen en printen; met stijlen, kopgegevens en nummering ({ui:export.numberingParagraph} of {ui:export.numberingLine}). |
| {ui:export.txt} / {ui:export.md} | Platte tekst of Markdown met kopgegevens, tijdcodes en alineanummering. |
| {ui:export.pdf} | Opent het afdrukvenster van je computer, waar je kiest voor Bewaar als PDF of Microsoft Print to PDF. |
| {ui:export.maxqda} | Word met f4-tijdstempels (`#00:12:31-4#`) achter elke alinea, zoals MAXQDA en ATLAS.ti lezen om tekst aan audio te koppelen. |
| {ui:export.nvivo} | Word-tabel met tijdsduur, spreker en inhoud, afgestemd op de transcriptimport van NVivo. |
| {ui:export.csv} | Eén beurt per rij (nummer, begin, einde, spreker, tekst) voor Excel of SPSS. Tijden staan er als u:mm:ss (`0:25:10`), zodat Excel ze als tijd leest. |
| {ui:export.zip} | Een werkkopie om in Polarity Transcribe mee verder te werken, niet gepseudonimiseerd ([[export-share-zip]]). |
| {ui:export.srt} / {ui:export.vtt} | Ondertitels (max. 2 regels van 42 tekens, 1 tot 7 seconden, ca. 20 tekens/s). Was de opname een video, dan kun je ze met {ui:batch.embed} ook in een kopie van die video laten zetten ([[record-batch]]). |
| {ui:export.json} | Ruwe transcriptgegevens met alle woordtijden. |

::: beginner Welke opties kies ik?
- Zet {ui:export.clean} aan voor een vlot leesbare tekst zonder opvulwoorden (`[uhm]`), stiltes en korte luisterreacties. Notaties zoals `[lacht]` blijven staan. In ondertitels eindigt een ondertitel nog steeds bij een stilte, zodat er geen tekst verschijnt voordat die gezegd wordt.
- Gebruik je pseudoniemen ([[privacy-pseudonyms]]), laat {ui:export.anonymize} dan aan staan.
- Een REFI-QDA-project (`.qdpx`) maak je voor een hele studie via [[export-study]].
:::

::: expert Tijden, stiltes en audio meeleveren
- Bij {ui:export.notation} kies je {ui:export.notationPolarity}, {ui:export.notationDresing} of {ui:export.notationJefferson} (niet bij {ui:export.clean}, ondertitels of JSON).
- Met {ui:export.withAudio} schrijft de app de bijgesneden en uitgelijnde audio (`MP3`, `M4A` of `WAV`) naast het transcript. De tijden beginnen dan bij `0:00`; zonder audio volgen ze de oorspronkelijke opname.
- Het importeren in MAXQDA, ATLAS.ti en NVivo is nog niet met de hand in die programma's zelf getest; de bestanden volgen hun gedocumenteerde indeling.
:::

::: privacy Audio wordt niet gepseudonimiseerd
Zet je {ui:export.withAudio} samen met {ui:export.anonymize} aan, dan bevat het geluidsbestand nog steeds de echte stemmen en uitgesproken namen.
:::
