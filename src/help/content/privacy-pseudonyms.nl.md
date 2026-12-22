---
title: Pseudoniemen maken
category: privacy
order: 10
summary: Namen en herkenbare details vervangen bij het exporteren, met een begeleide controle en een aparte sleutel.
keywords: pseudoniemen, pseudonimiseren, anonimiseren, namen, automatisch zoeken, sleutel, privacy, AVG
related: privacy-overview, quotes-make-export, export-formats, coding-llm
---

In het zijpaneel {ui:editor.anonymize} maak je vervangingsregels voor namen en andere herkenbare gegevens. Het originele transcript blijft in de app staan om na te luisteren; bij het exporteren worden de regels toegepast.

## Stappen

1. Open rechts het paneel {ui:editor.anonymize}.
2. Selecteer desgewenst eerst een naam in de tekst (tot vijf woorden) en klik op {ui:editor.addRule} onder {ui:editor.anonStudy} (voor alle interviews in de studie) of onder {ui:editor.anonInterview}.
3. Vul bij {ui:editor.find} het origineel in en bij {ui:editor.replaceWith} het pseudoniem, zoals `[collega 1]` of `[ziekenhuis]`.
4. Spring met {ui:editor.prevMatch} en {ui:editor.nextMatch} langs alle treffers. Komt iemand in meer interviews ter sprake, verplaats de regel dan met {ui:editor.anonToStudy}: een interviewregel vervangt de naam niet in de tekst van de andere interviews. In het codeboek en in je eigen notities en memo's gelden bij het exporteren alle regels van de studie.
5. Zet {ui:editor.anonShowInText} aan om pseudoniemen direct in de tekst te zien. Wijs een pseudoniem aan voor het origineel, of klik erop om te bewerken.

## Automatisch zoeken

Klik op {ui:check.start} bij {ui:check.title}. De app loopt mogelijke herkenbare gegevens één voor één langs: hoofdletters midden in een zin, termen uit je namenlijst, datums, jaartallen, lange nummers, postcodes, e-mailadressen en telefoonnummers. Per vondst kun je {ui:check.listen} en kiezen voor {ui:check.replace} (met voorstel zoals `[naam 1]`), {ui:check.keep} (wordt niet opnieuw gevraagd) of {ui:check.later}. In een studie bepaalt {ui:check.studyWide} of je keuze voor alle interviews geldt.

De zoektocht kijkt ook buiten de tekst, naar wat een export of een pakket voor een taalmodel laat zien: de namen van de sprekers, de titel, de interviewer, notities en tags, notities bij citaten, memo's bij codes en de namen en omschrijvingen in het codeboek. Zo'n vondst begint de rij, met erbij waar hij staat ("ook in: titel"). Heet een spreker "Petra de Vries", dan zie je die naam dus ook als hij nooit wordt uitgesproken. Een regel geldt voor al die plekken; een spreker met een rol als naam ("Interviewer", "Spreker 2") wordt niet gemeld.

## Pseudoniemensleutel bewaren

In een studie kies je via {ui:home.more} naast de studie in de zijbalk voor {ui:studyExport.keyTitle}. Je krijgt een CSV met origineel, vervanging, interview en aantal.

::: beginner Waarom blijft het origineel in de app?
Tijdens het naluisteren hoor je de echte namen. Omdat het origineel blijft staan, controleer je makkelijker of alles klopt. Bij exporteren (met {ui:export.anonymize} aan, de standaard) en in een pakket voor een taalmodel vervangt de app alles in tekst, sprekernamen, titels en notities.
:::

::: expert Hoe de regels werken
- Vergelijken is niet hoofdlettergevoelig en geldt voor hele woorden (ook meerwoordige namen, ook met een stopwoord, stilte of notitie ertussen: "Jan [uhm] de Vries"). De langste regel wint; vervangingen worden niet nogmaals vervangen.
- Schrijfvarianten (zoals "Jan" en "Jans") vereisen aparte regels.
- {ui:check.title} werkt met tekstregels en vindt niet alles: lees het transcript altijd zelf na.
:::

::: privacy Audio en sleutel
De opname zelf wordt niet gepseudonimiseerd (alleen bij [[quotes-make-export]] kun je pseudoniemen wegpiepen en de stem vermommen). Bewaar de pseudoniemensleutel altijd gescheiden van de transcripten.
:::
