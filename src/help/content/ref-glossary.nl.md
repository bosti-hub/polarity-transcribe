---
title: Woordenlijst
category: reference
order: 20
summary: Uitleg van alle begrippen die Polarity Transcribe gebruikt, alfabetisch op een rij.
keywords: woordenlijst, begrippen, jargon, verbatim, dresing, jefferson, pseudonimiseren, codeboek, kappa, qdpx, diarisatie, whisper
related: start-what-is, coding-what-is, privacy-pseudonyms, export-formats
---

Hieronder staan de begrippen die je in Polarity Transcribe en bij het uitwerken van onderzoeksinterviews tegenkomt.

## Begrippen van A tot Z

| Begrip | Betekenis |
|---|---|
| **Anonimiseren en pseudonimiseren** | Bij **pseudonimiseren** vervang je namen en herkenbare gegevens door een code of plaatsaanduiding (zoals `[naam 1]` of `R01`), waarbij een aparte sleutel de koppeling bewaart. De app pseudonimiseert via vervangingsregels in {ui:editor.anonymize} (pas definitief bij export). Volledig **anonimiseren** betekent dat herleiden helemaal niet meer mogelijk is; gepseudonimiseerde gegevens blijven onder de AVG persoonsgegevens. |
| **Batch omzetten** | Via {ui:batch.title} zet je een hele map met opnames in één keer om naar tekst- of ondertitelbestanden, zonder ze in je bibliotheek te bewaren (tenzij je dat aanzet). |
| **Beurt (alinea)** | Eén aaneengesloten stuk tekst van dezelfde spreker in het transcript. Met {Enter} splits je een beurt en met {Backspace} aan het begin voeg je hem samen met de vorige. |
| **Code** | Een label dat je tijdens kwalitatieve analyse aan een tekstfragment koppelt om een thema of onderwerp terug te vinden (zie [[coding-what-is]]). |
| **Codeboek** | De gedeelde lijst van alle codes (met beschrijving, kleur, subcodes en memo) binnen een studie, beheerd op het tabblad {ui:library.tabCodes}. |
| **Cohens kappa** | Maat voor de overeenstemming tussen twee codeurs, gecorrigeerd voor toeval, te zien op het tabblad {ui:library.tabCoders}. Vanaf ongeveer `0,6` geldt dat vaak als voldoende (zie [[coding-two-coders]]). |
| **Deelnemercode** | Pseudonieme code voor een geïnterviewde, zoals `R01`, `R02`. Het voorvoegsel stel je per studie in via {ui:library.studySettings}. |
| **Dresing & Pehl** | Veelgebruikte transcriptieconventie voor stiltes bij export: `(.)` voor ongeveer 1 seconde, `(..)` voor 2, `(...)` voor 3 en `(5)` voor langere pauzes in hele seconden. |
| **Focusgroep** | Groepsgesprek met meerdere deelnemers. In {ui:setup.title} kies je hiervoor {ui:setup.group} en het aantal personen (4 tot 8, inclusief gespreksleider). |
| **Jefferson / GAT** | Transcriptieconventie waarbij pauzes bij export worden geschreven in tienden van een seconde tussen haakjes, zoals `(3.5)`. |
| **Leesversie** | Exportoptie ({ui:export.clean}) die opvulwoorden (`[uhm]`), stiltes en korte luisterreacties weglaat voor een vlot leesbare tekst. Notaties zoals `[lacht]` blijven staan. |
| **Letterlijk (woordelijk / verbatim)** | Een transcript waarin ook aarzelingen (`[uhm]`), herhalingen en gemeten stiltes behouden blijven. In {ui:setup.title} regel je dit met {ui:setup.verbatim}. |
| **Memo** | Korte onderzoeksnotitie bij een code ({ui:coding.memo}), bij een gecodeerd fragment ({ui:coding.passageMemo}) of bij een interview ({ui:interview.notes}). |
| **Notatie** | Beschrijving van niet-gesproken gedrag of een opmerking tussen vierkante haken, zoals `[lacht]`, `[zucht]` of `[onverstaanbaar 12:31]`, in te voegen via het paneel {ui:editor.tags}. |
| **Opvulwoord (stopwoord)** | Aarzelingen zoals `[uhm]`, `[eh]` of `[hmm]`. Ze blijven staan in een woordelijk transcript en verdwijnen in de {ui:export.clean}. |
| **Pauzedrempel** | De minimale lengte van een stilte ({ui:setup.pauseThreshold}) waarna de app een stiltetag zoals `[stilte 3.5s]` invoegt. Wordt tijdens het transcriberen toegepast. |
| **Pseudoniemensleutel** | Een los CSV-bestand (via {ui:studyExport.keyTitle}) met het overzicht van welke echte naam door welk pseudoniem is vervangen. Bewaar dit bestand altijd apart van je transcripten. |
| **REFI-QDA (.qdpx)** | Open uitwisselingsformaat (`.qdpx`) om studies, transcripten, deelnemerskenmerken, codes en gecodeerde fragmenten uit te wisselen tussen analyseprogramma's zoals ATLAS.ti, MAXQDA, NVivo, QualCoder en Polarity Transcribe. |
| **Spraakmodel (Whisper)** | Het offline spraakherkenningsmodel dat op je computer draait. In {ui:common.settings} kies je tussen {ui:models.standard} (Whisper large-v3-turbo), {ui:models.light} (Whisper small) en {ui:models.max} (Whisper large-v3). |
| **Sprekers onderscheiden (diarisatie)** | Het automatisch bepalen wie wanneer spreekt: per eigen microfoon, op basis van geluidsrichting bij twee microfoons, of op stemgeluid bij één opname. |
| **Stemafdruk** | Een reeks van 256 getallen die samenvat hoe de stem van de interviewer klinkt (geen geluidsopname). Alleen gemaakt als je de experimentele stemherkenning per studie aanzet; biometrisch persoonsgegeven. |
| **Studie** | Een bundeling van interviews binnen één onderzoek met gedeelde instellingen, deelnemerslijst, pseudoniemen, labels, citaten en een codeboek. |
| **Subcode** | Een code die één niveau onder een hoofdcode valt in het codeboek. |
| **Twijfelwoord** | Een geel gemarkeerd woord waarover de spraakherkenning onzeker was. Met {F8} spring je naar het volgende twijfelwoord; de gevoeligheid stel je in via {ui:settings.doubtThreshold}. |
| **Veiligheidsspoor** | Een stereobestand waarin beide kanalen dezelfde opname bevatten op een verschillend volume (in plaats van één spreker per kanaal). De app herkent dit automatisch in {ui:setup.title}. |
| **Woordenlijst** | Lijst van namen, plaatsen en vaktermen die de spraakherkenning helpt bij de spelling: per interview ({ui:setup.glossary}), per studie en persoonlijk in {ui:settings.wordList}. |
