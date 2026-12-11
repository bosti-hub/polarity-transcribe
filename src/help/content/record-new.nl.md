---
title: Nieuwe transcriptie: wat kies je?
category: record
order: 10
summary: Uitleg bij het venster Nieuwe transcriptie: gesprek of hoorcollege, met of zonder studie, online opnemen of bestaand werk binnenhalen.
keywords: nieuwe transcriptie, nieuw interview, gesprek, hoorcollege, presentatie, studie, binnenhalen, keuzemenu
related: record-import, record-online, studies-setup, export-import-transcript
---

Klik op {ui:home.new} (of {ui:library.newInterview} wanneer je een studie open hebt) om nieuw materiaal in de app te brengen. In één venster kies je wat je wilt doen.

## Stappen

1. **Kies links eerst wel of geen studie.** Open in de zijbalk een studie als dit interview bij een onderzoek hoort; de taal, woordenlijst, stiltedrempel en deelnemercodes worden dan vanzelf overgenomen. Onder {ui:library.all} start een losse transcriptie zonder studie.
2. **Kies {ui:library.importKind}.**
   - {ui:library.kindConversation}: voor interviews, gesprekken en focusgroepen. De app houdt sprekers uit elkaar en schrijft standaard woordelijk (met stopwoorden en stiltes).
   - {ui:library.kindLecture}: voor één spreker aan het woord. De app zet het aantal sprekers op 1 en schakelt {ui:setup.verbatim} uit, zodat je direct een leesbare tekst krijgt zonder stopwoorden en stiltes.
3. **Sleep of kies je opname(s)** in het grote vak. De app onthoudt de volgende keer welk soort opname je koos.
4. **Of kies een andere route onderaan het venster:**
   - {ui:record.entry} (zichtbaar bij {ui:library.kindConversation}): neem een online gesprek (Teams, Zoom, Meet) of een interview in dezelfde ruimte lokaal op ([[record-online]]).
   - {ui:batch.entry}: zet een hele map met opnames direct om naar tekst- of ondertitelbestanden ([[record-batch]]).
   - Onder {ui:library.bringIn}: importeer een zelf getypt transcript via {ui:transcriptImport.entry} ([[export-import-transcript]]), een codeerproject via {ui:qdpxImport.entryShort} ([[coding-qdpx]]) of een gedeeld archief via {ui:share.import} ([[export-share-zip]]).

::: beginner Gesprek of hoorcollege — wat is het verschil?
Bij een **interview** wil je meestal weten wie wat zei, inclusief aarzelingen (`[uhm]`) en stiltes. Bij een **hoorcollege of presentatie** praat er maar één persoon en zitten stopwoorden juist in de weg. De keuze stelt alleen die beginwaarden voor je in; je kunt ze in de voorbereiding altijd nog aanpassen.

Weet je nog niet of je een studie nodig hebt? Je kunt een los interview achteraf altijd verplaatsen naar een studie via het menu {ui:home.more} > {ui:library.moveTo}.
:::

::: expert Snelkoppelingen met slepen en neerzetten
- Sleep je audio- of videobestanden rechtstreeks op het startscherm (zonder het venster te openen), dan behandelt de app ze als {ui:library.kindConversation}.
- Staat het venster {ui:home.new} wel open en kies je {ui:library.kindLecture}, dan krijgen bestanden die je erop sleept direct de hoorcollege-instellingen (één spreker, geen stopwoorden). Meerdere bestanden worden dan meteen losse transcripties.
- Sleep je een `.zip`-bestand dat iemand met Polarity Transcribe deelde op het startscherm, dan start {ui:share.import} automatisch.
:::
