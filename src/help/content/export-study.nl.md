---
title: Een hele studie exporteren
category: export
order: 20
summary: Exporteer alle getranscribeerde interviews van een studie tegelijk, met deelnemerstabel, REFI-QDA-project en optioneel de opnames.
keywords: studie exporteren, map, qdpx, refi-qda, deelnemers, csv, opnames, pseudoniemensleutel, maxqda, atlas.ti, nvivo
related: export-formats, coding-qdpx, privacy-pseudonyms, studies-setup
---

Met {ui:studyExport.title} schrijf je alle getranscribeerde interviews van een studie in één keer naar een eigen map, klaar voor analyse of archivering.

## Stappen

1. Selecteer de studie in de zijbalk en klik bovenin op {ui:studyExport.title}, of open {ui:home.more} naast de studie en kies {ui:studyExport.title}.
2. Laat het tabblad op {ui:export.tabTranscript} staan (of kies {ui:quotes.title} voor alle citaten van de studie, zie [[quotes-make-export]]). Wil je de studie bewaren of doorgeven om er in Polarity Transcribe verder aan te werken (een werkkopie)? Kies dan onder {ui:export.groupAnalysis} {ui:export.zip} en {ui:export.zipSave} ([[export-share-zip]]).
3. Kies een bestandsformaat (standaard {ui:export.maxqda}; zie [[export-formats]]) en stel de opmaakopties in.
4. Kies welke extra bestanden meegaan: {ui:studyExport.qdpx}, {ui:studyExport.csv}, {ui:studyExport.originals} en {ui:studyExport.onlyChecked}.
5. Klik op {ui:studyExport.choose}. De app maakt in de gekozen map een nieuwe map met de naam van de studie.

## Wat er in de map komt

- **Eén transcript per interview**, met de deelnemercode vooraan in de bestandsnaam als die is ingevuld. Met {ui:studyExport.onlyChecked} worden interviews met status {ui:interview.review_todo} overgeslagen.
- **{ui:studyExport.qdpx}** (optioneel): één bestand met alle interviews als tekst, deelnemers met kenmerken als cases, labels als groepen, en het codeboek met gecodeerde fragmenten (zie [[coding-qdpx]]).
- **{ui:studyExport.csv}** (optioneel): deelnemers en kenmerken voor Excel of analysesoftware.
- **Map {ui:studyExport.audioFolder}** (optioneel): kopieën van de oorspronkelijke opnames (bij een interview dat in de app is opgenomen: die opname; bij twee bestanden per interview alleen het eerste); tijdcodes in de export lopen gelijk met deze bestanden.

::: beginner Welke combinatie kies ik?
Voor MAXQDA, ATLAS.ti of NVivo kun je de standaardopties laten staan: je krijgt losse Word-bestanden met tijdstempels, het `.qdpx`-project en de deelnemerstabel. Zet {ui:studyExport.onlyChecked} aan als je alleen nagekeken interviews wilt meenemen.
:::

::: expert Pseudoniemen en de pseudoniemensleutel
- Met {ui:export.anonymize} gelden studie- én interviewregels voor transcripten, titels, notities, labels, deelnemerskenmerken en het codeboek.
- De **pseudoniemensleutel** gaat bewust nooit mee in de exportmap. Die sla je apart op via {ui:home.more} naast de studie > {ui:studyExport.keyTitle}.
- Ondertitels (SRT/VTT) en {ui:export.pdf} zijn alleen beschikbaar per los interview.
:::

::: privacy Opnames in de export zijn niet gepseudonimiseerd
Zet je {ui:studyExport.originals} aan, dan bevatten die bestanden de echte stemmen en uitgesproken namen, ook wanneer {ui:export.anonymize} aan staat.
:::
