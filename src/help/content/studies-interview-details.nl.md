---
title: Interviewgegevens en deelnemers
category: studies
order: 20
summary: Gegevens per interview bijhouden en deelnemers met kenmerken beheren en exporteren als CSV.
keywords: interviewgegevens, deelnemers, kenmerken, attributen, tabel, CSV, labels, notities, focusgroep, voortgang, datum
related: studies-setup, check-progress, coding-analysis, export-study
---

Per interview houd je de basisgegevens bij (deelnemer, datum, interviewer, labels, notities en voortgang). In het tabblad {ui:library.tabParticipants} van een studie beheer je alle deelnemerscodes en hun kenmerken in één tabel.

## Stappen

### Interviewgegevens invullen

1. Open {ui:interview.title} op het voorbereidingsscherm (onder {ui:setup.options}) of in het rechterpaneel van de editor.
2. Controleer {ui:interview.study} en {ui:interview.participants}. Bij een nieuw interview in een studie maakt de app automatisch een deelnemer met de volgende code aan. Voor een focusgroep klik je op {ui:interview.addParticipantHint} om extra deelnemers te koppelen.
3. Pas zo nodig {ui:interview.date} (standaard de datum van het opnamebestand) en {ui:interview.interviewer} aan.
4. Voeg {ui:interview.tags} toe met {Enter} of een komma, schrijf veldnotities bij {ui:interview.notes} en werk zodra het transcript klaar is de {ui:interview.review} bij ([[check-progress]]). Alles wordt automatisch opgeslagen.

### Deelnemers en kenmerken beheren

1. Open je studie en klik op het tabblad {ui:library.tabParticipants}.
2. Typ een naam voor een nieuw kenmerk (bijvoorbeeld leeftijd, functie of locatie) en klik op {ui:library.addAttribute}. Er verschijnt een nieuwe kolom in de tabel.
3. Klik op een cel om de {ui:library.code} of een kenmerkwaarde in te vullen; de waarde wordt opgeslagen zodra je op {Enter} drukt of wegklikt.
4. Klik zo nodig op {ui:library.addParticipant} om handmatig een deelnemer toe te voegen, of klik op een interviewnaam in de kolom {ui:library.tabInterviews} om dat interview te openen.
5. Klik op {ui:library.exportCsv} om de hele tabel als CSV op te slaan.

::: beginner Waarom pseudonieme deelnemercodes?
Gebruik in de deelnemerstabel altijd pseudonieme codes zoals `R01`, `R02` — nooit echte namen. Die codes komen terug in je transcripten, je citatenlijst, je codeermatrix en je export. Kenmerken zoals leeftijdsgroep of rol maken het later makkelijk om groepen deelnemers met elkaar te vergelijken in {ui:library.tabAnalysis} ([[coding-analysis]]).
:::

::: expert Details van de tabel en CSV
- **Geen lege deelnemers:** koppel je een interview los van een deelnemer die alleen een code had (geen kenmerken of notities) en nergens anders gebruikt wordt, dan ruimt de app die lege deelnemer vanzelf op. Deelnemers met kenmerken blijven staan.
- **Limiet:** een studie kan tot 30 deelnemerskenmerken bevatten. Klik op het kruisje naast een kolomkop om een kenmerk te verwijderen.
- **CSV en analyseprogramma's:** de CSV gebruikt in het Nederlands puntkomma's (zodat Excel de kolommen meteen goed inleest) en bevat de kolommen `Code`, al je kenmerken en `Interviews`. Interviewnamen en kenmerken zijn gepseudonimiseerd met de regels van de studie en van elk interview. Bij {ui:studyExport.title} gaan de deelnemers en hun kenmerken ook mee als case-variabelen in het REFI-QDA-project en optioneel als {ui:studyExport.csv} ([[export-study]]).
:::
