---
title: Citaten maken en exporteren
category: quotes
order: 10
summary: Passages uit interviews bewaren met spreker en tijd, bundelen per studie en exporteren als tekst of audiofragment.
keywords: citaten, quotes, Mod+U, exporteren, audiofragmenten, stem onherkenbaar, TV-stem, fluisterstem, wegpiepen
related: check-editor, privacy-pseudonyms, privacy-overview, export-study
---

Tijdens het nakijken kun je sterke passages direct vastleggen als citaat. De app bewaart de spreker en het tijdstip mee, zodat je citaten later makkelijk terugluistert en exporteert voor je verslag of presentatie.

## Stappen

1. Selecteer in de editor de tekst die je wilt bewaren (de app breidt een halve selectie zelf uit tot hele woorden).
2. Druk op {Mod+U}, klik op {ui:quotes.add} in de werkbalk, of open rechts het paneel {ui:quotes.title} en klik daar op {ui:quotes.add}.
3. Voeg in het paneel {ui:quotes.title} bij elk citaat desgewenst een {ui:quotes.note} of thema toe. Klik op de spreker en tijd onder een citaat om het fragment terug te luisteren.
4. Om te exporteren klik je in het paneel {ui:quotes.title} op de exportknop (of open je {ui:editor.export} en kies je het tabblad voor citaten). Voor alle citaten van een hele studie tegelijk open je in de studie het tabblad {ui:library.tabQuotes} of kies je {ui:studyExport.title}.
5. Kies het tekstformaat ({ui:export.docx}, {ui:export.csv}, {ui:export.txt} of {ui:export.md}), stel eventueel {ui:quoteExport.numbered} en audio-opties in, en klik op {ui:quoteExport.export}.

## Audiofragmenten en stem onherkenbaar maken

Zet je {ui:quoteExport.audio} aan, dan knipt de app per citaat een los geluidsbestand (`MP3`, `M4A (AAC)` of `WAV`) met hetzelfde nummer (`C01`, `C02`, …) in één nieuwe map naast je tekstbestand.

- **{ui:quoteExport.margin}.** Kies 0, 0,5, 1 of 2 seconden extra geluid voor en na het citaat.
- **{ui:quoteExport.voice}.** Kies tussen {ui:quoteExport.voiceOriginal}, {ui:quoteExport.voiceTv} (lagere, duidelijke stem met wisselende verschuiving: goed verstaanbaar, maar niet gegarandeerd onomkeerbaar) en {ui:quoteExport.voiceWhisper} (onomkeerbaar omdat toonhoogte en intonatie verdwijnen, maar minder goed verstaanbaar).
- **Pseudoniemen.** Heb je pseudonimiseringsregels, dan kun je {ui:quoteExport.pseudonymiseText} aanzetten én {ui:quoteExport.bleep} om een korte piep over elke naam op je lijst te zetten.

::: beginner Citaten versus codes
Citaten zijn bedoeld om snel mooie voorbeeldzinnen voor je verslag of presentatie te verzamelen. Wil je systematisch thema's toekennen en analyseren over meerdere interviews, gebruik dan liever het paneel {ui:coding.title} (zie [[coding-in-editor]]).
:::

::: expert Details van de citaatexport
- Als je {ui:quoteExport.audio} inschakelt, staat {ui:quoteExport.numbered} altijd aan zodat elk geluidsbestand exact overeenkomt met het nummer in de tekstlijst.
- Bij een citaat uit een geïmporteerd transcript zonder opname wordt geen geluidsbestand gemaakt.
- In een studie worden citaten gesorteerd op deelnemer, interviewdatum en tijd; elk citaat krijgt de deelnemercode mee (of de sprekernaam buiten een studie).
:::

::: privacy Luister audiofragmenten altijd zelf na
Zelfs met {ui:quoteExport.voiceWhisper} en {ui:quoteExport.bleep} blijven uitgesproken details die niet op je pseudoniemenlijst staan gewoon hoorbaar. Luister elk fragment na voordat je het deelt, en deel alleen audio als je ethische toestemming dat toelaat.
:::
