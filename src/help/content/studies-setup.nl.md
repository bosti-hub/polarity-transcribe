---
title: Een studie opzetten
category: studies
order: 10
summary: Interviews van één onderzoek bundelen in een studie met gedeelde instellingen, deelnemers en codeboek.
keywords: studie, nieuw onderzoek, zijbalk, studie-instellingen, standaardwaarden, verplaatsen, loskoppelen, verwijderen, voorvoegsel, labels
related: studies-interview-details, transcribe-terms, coding-codebook, export-study
---

Met een **studie** bundel je alle interviews van één onderzoek. Alle interviews in een studie delen dezelfde standaardinstellingen, een deelnemerslijst, pseudonimiseringsregels, citaten en één codeboek.

## Stappen

1. Klik in de linkerzijbalk naast {ui:library.studies} op het plusje ({ui:library.newStudy}).
2. Vul {ui:study.name} in, kies {ui:setup.language} en klik op {ui:study.create}.
3. Klik rechtsboven op het pictogram voor {ui:library.studySettings} (of in de zijbalk via {ui:home.more} naast de studie) om de gedeelde instellingen aan te passen:
   - **{ui:setup.language}** en **{ui:setup.pauseThreshold}** (tussen 1 en 30 seconden) voor nieuwe interviews.
   - **{ui:setup.glossary}:** namen en vaktermen (gescheiden door komma's) die bij elk interview in de studie worden meegenomen ([[transcribe-terms]]).
   - **{ui:study.interviewer}**, **{ui:study.participantPrefix}** (bijvoorbeeld `R` voor `R01`, `R02`) en **{ui:study.interviewerLabel}** (hoe de interviewer in het transcript heet; bij gesprekken met twee sprekers krijgt de ander automatisch de deelnemercode).
   - **{ui:study.tags}** en **{ui:study.notes}** voor je onderzoek.
4. Klik op {ui:common.save}. Sleep daarna opnames in de studie of klik op {ui:library.newInterview}.

::: beginner Heb je altijd een studie nodig?
Nee. Voor een losse opname of hoorcollege kun je gewoon onder {ui:library.all} werken. Zodra je meerdere interviews voor hetzelfde onderzoek hebt — of functies zoals een deelnemerstabel, studiebreed zoeken, één pseudoniemenlijst of een gedeeld codeboek wilt gebruiken — werkt een studie veel fijner. Je kunt een los interview ook later nog naar een studie verplaatsen.
:::

::: expert Verplaatsen, loskoppelen en verwijderen
- **Interview verplaatsen of loskoppelen:** open {ui:home.more} achter een interview en kies {ui:library.moveTo} (of wijzig {ui:interview.study} in {ui:interview.title}). Kies een andere studie, of {ui:library.noStudy} om het interview los te koppelen. De gebruikte codes en de pseudoniemregels van de studie blijven bij het interview als je het loskoppelt. Voeg je een al gecodeerd interview aan een studie toe, dan gaan de codes mee naar het codeboek van die studie.
- **Zijbalkmenu:** via {ui:home.more} naast een studie open je ook {ui:studyExport.title}, {ui:share.export}, {ui:studyExport.keyTitle} en {ui:methods.title}.
- **Deelnemerskenmerken:** kolommen zoals leeftijd of functie voeg je niet in de instellingen toe, maar in het tabblad {ui:library.tabParticipants} ([[studies-interview-details]]).
- **Taalmodel (AI):** met {ui:modelUse.setting} bepaal je of de studie een taalmodel aanbiedt bij het coderen (standaard uit; zie [[coding-llm]]).
- **Stemherkenning:** onderaan {ui:library.studySettings} staat de optionele functie {ui:study.voice.title} (standaard uit; zie [[transcribe-voices]]).
- **Studie verwijderen:** kies {ui:study.delete} in het zijbalkmenu of onderaan {ui:library.studySettings}. Je kiest tussen {ui:library.deleteStudyOnly} (je interviews blijven bewaard onder {ui:library.all}) of {ui:library.deleteStudyAll} (ook de interviews en audiokopieën worden gewist; je originele opnames blijven altijd staan). Bij {ui:library.deleteStudyAll} vraagt de app het nog een keer, en kun je eerst een werkkopie als ZIP bewaren zonder originele opnamen of nog niet getranscribeerde interviews.
:::
