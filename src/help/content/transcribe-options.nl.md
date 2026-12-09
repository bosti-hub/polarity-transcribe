---
title: Instellingen vóór het starten
category: transcribe
order: 10
summary: Alle opties op het voorbereidingsscherm: aantal sprekers, bijsnijden, taal, woordelijk of leesbaar, stiltedrempel en interviewgegevens.
keywords: voorbereiden, opties, instellingen, sprekers, groep, woordelijk, verbatim, stiltedrempel, stiltes, bijsnijden
related: record-import, transcribe-terms, transcribe-queue, record-focus-group
---

Voordat de transcriptie begint, doorloop je op het voorbereidingsscherm twee korte stappen: {ui:setup.stepAudio} en {ui:setup.options}. Bovenin kun je op de titel klikken om het interview direct een andere naam te geven.

## Stappen

1. **Stap 1 — {ui:setup.stepAudio}:**
   - Controleer je opname(s). Voeg eventueel met {ui:setup.addSecond} een tweede microfoon toe ([[record-two-mics]]). Bij een stereobestand controleer je {ui:setup.stereoTitle} ({ui:setup.stereoAsOne} of {ui:setup.stereoAsTwo}).
   - Kies bij één opname {ui:setup.speakers}: `1` voor een hoorcollege of presentatie, `2` of `3` voor een gesprek, of {ui:setup.group} voor een focusgroep van 4 tot 8 personen ([[record-focus-group]]).
   - Snijd onder {ui:setup.trimTitle} eventueel begin en einde bij op de waveform ([[record-import]]). Onderaan zie je een schatting van de duur op jouw computer.
   - Klik op {ui:setup.toOptions}.
2. **Stap 2 — {ui:setup.options}:**
   - Controleer {ui:setup.language} ([[record-languages]]).
   - Zet {ui:setup.verbatim} aan ({ui:setup.verbatimOn}) voor onderzoeksinterviews met `[uhm]` en stiltes, of uit ({ui:setup.verbatimOff}) voor een leesbare tekst zonder stopwoorden en pauzetags.
   - Stel bij {ui:setup.pauseThreshold} (zichtbaar als {ui:setup.verbatim} aanstaat) in vanaf hoeveel seconden stiltes een tag krijgen zoals `[stilte 3.5s]`. De standaard is 3 seconden (instelbaar van 1 tot 30 seconden in stappen van 0,5).
   - Vul onder {ui:setup.glossary} namen, plaatsen en jargon in ([[transcribe-terms]]).
   - Vul onder {ui:interview.title} desgewenst studie, deelnemer, datum, interviewer, labels en notities in ([[studies-interview-details]]).
3. Klik op {ui:setup.start} (of op {ui:setup.backToAudio} om terug te gaan naar stap 1).

::: beginner Welke instellingen moet ik echt nakijken?
De meeste waarden staan al goed. Kijk vóór het starten vooral naar drie dingen:
1. klopt {ui:setup.speakers} (vooral `1` bij een college of {ui:setup.group} bij een focusgroep)?
2. staat {ui:setup.language} op de juiste taal?
3. heb je het voor- en napraatje weggesneden bij {ui:setup.trimTitle}?

Houd {ui:setup.verbatim} bij een interview meestal aan. Wil je later toch een schone tekst om te lezen, dan kun je bij het exporteren altijd nog {ui:export.clean} aanvinken zonder opnieuw te transcriberen.
:::

::: warning Achteraf aanpassen betekent opnieuw transcriberen
De keuzes voor {ui:setup.verbatim}, {ui:setup.pauseThreshold}, bijsnijden en {ui:setup.speakers} worden tijdens het transcriberen toegepast. Wil je ze achteraf veranderen, dan moet je via het menu `…` in de editor op {ui:editor.retranscribe} klikken; daarbij vervangt de app je huidige transcript en je eigen correcties.
:::

::: expert Studie-standaarden en opnieuw transcriberen
- Interviews in een studie nemen taal, stiltedrempel en woordenlijst automatisch over uit {ui:library.studySettings}; aanpassingen op dit scherm gelden alleen voor dit interview.
- Is er nog geen spraakmodel geïnstalleerd, dan blijft {ui:setup.start} uitgeschakeld tot je er een hebt gedownload via {ui:common.settings} ([[start-model]]).
- Heeft het interview een zelf geïmporteerd transcript ([[export-import-transcript]]), dan overschrijft {ui:setup.start} je tekst niet maar koppelt het je bestaande woorden opnieuw aan de opname.
:::
