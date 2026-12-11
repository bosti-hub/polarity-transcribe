---
title: Een online interview opnemen
category: record
order: 40
summary: Een Teams-, Zoom- of Meet-gesprek lokaal opnemen op twee aparte sporen (microfoon en computergeluid), zonder meeting-bot.
keywords: online interview, opnemen, teams, zoom, meet, microfoon, systeemaudio, opnametest, toestemming, crash
related: record-new, record-two-mics, privacy-overview, ref-troubleshooting
---

Met {ui:record.entry} neem je een gesprek via Teams, Zoom, Meet of een ander belprogramma rechtstreeks op je eigen computer op. Er komt geen bot in het gesprek en niets verlaat je apparaat.

## Stappen

1. Klik op {ui:home.new} (of {ui:library.newInterview} binnen een studie), kies {ui:library.kindConversation} en klik op {ui:record.entry}.
2. Vul {ui:record.name} in (en kies {ui:record.language} als je niet in een studie werkt).
3. Kies onder {ui:record.you} je microfoon. Laat onder {ui:record.them} de schakelaar {ui:record.system} aanstaan en kies bij {ui:record.output} het apparaat waarop je de ander hoort, ook als dat je oortjes zijn. **Zonder deze schakelaar staat de ander niet in de opname**: met oortjes of een koptelefoon op hoort je microfoon alleen jou. Sluit je een headset of oortjes aan terwijl dit scherm openstaat, dan verschijnen die binnen een paar seconden in de lijsten.
4. **Doe de opnametest.** Zet oortjes of een koptelefoon op en klik onder {ui:record.testTitle} op {ui:record.testRun}. De app neemt eerst 5 seconden van je microfoon op, speelt daarna 3 seconden een zachte toon af via het gekozen uitvoerapparaat en gooit de test meteen weer weg. Doe de test opnieuw als je een ander apparaat kiest.
5. Vraag de gesprekspartner om toestemming en klik op {ui:record.start}. De eerste keer vraagt je besturingssysteem om toegang tot de microfoon en (op Mac) systeemaudio.
6. Houd tijdens het gesprek de twee geluidsmeters voor {ui:record.you} en {ui:record.them} in de gaten. Blijft je microfoon stil (langer dan 5 seconden) of komt er geen computergeluid binnen (langer dan 20 seconden), dan toont de app een waarschuwing. Gaat het geluid van het gesprek ineens naar een ander apparaat, bijvoorbeeld omdat je halverwege oortjes verbindt, dan zegt de app dat ook (zie hieronder).
7. Klik na afloop op {ui:record.stop} (of op {ui:record.discard} om de opname te verwijderen). De app voegt beide sporen samen tot één stereo-opname en opent {ui:setup.title}, klaar om bij te snijden en te transcriberen.

::: beginner Waarom een koptelefoon en Niet storen?
De app zet jouw microfoon links en het computergeluid rechts, zodat ze zeker weet wie wat zegt. Met oortjes of een koptelefoon voorkom je dat je microfoon de ander via je speakers opvangt. {ui:record.system} neemt **alles** op wat via dat apparaat afspeelt, ook meldingen — zet dus Niet storen aan.
:::

::: beginner Bluetooth-oortjes
Bluetooth-oortjes werken, ook als microfoon. Gebruik je ook hun microfoon, dan schakelen de meeste oortjes over op 'bellen': het geluid wordt mono en klinkt als een telefoon, wat de transcriptie iets minder goed kan maken. Beter is: kies hier én in Teams of Zoom de microfoon van je laptop (of een losse microfoon) en laat de oortjes alleen het geluid afspelen. Kies de oortjes dan bij {ui:record.output}. Schakelen de oortjes tijdens de opname tussen 'bellen' en gewoon afspelen, bijvoorbeeld omdat Teams hun microfoon opent of sluit, dan neemt de app gewoon verder op.

**Verbind ze vóór je begint.** De app neemt het hele gesprek op van de apparaten die je bij de start kiest. Verbind je halverwege oortjes, dan zet je computer het geluid meestal daarop, en Teams of Zoom volgen vaak. Het apparaat dat de app opneemt wordt dan stil, en de ander komt niet meer in de opname. De app ziet dat en waarschuwt. Zet dan in Teams of Zoom (of in het geluidsmenu van je computer) het geluid terug op het apparaat dat de app opneemt, of stop en begin een nieuwe opname.
:::

::: privacy Enige kopie en toestemming
Anders dan bij geïmporteerde bestanden is de opname van een online interview (`recording.m4a`) de **enige kopie**. Verwijder je het interview, dan is de opname weg; dat geldt ook voor {ui:setup.replace} of {ui:setup.removeFile} in {ui:setup.title} (de app vraagt het eerst). Moet je opnames bewaren voor je opleiding, exporteer de audio dan (met {ui:export.withAudio}, of bij een studie-export met {ui:studyExport.originals}, dat deze opname ongewijzigd kopieert). Vraag vooraf altijd toestemming.
:::

::: expert Besturingssystemen, herstel na crash en grenzen
- **macOS:** voor computergeluid is macOS 14.6 of nieuwer nodig (toegang bij Systeeminstellingen > Privacy en beveiliging > Schermopname en systeemaudio, naast Microfoon). Op oudere versies werkt alleen de microfoon.
- **Windows:** gebruikt WASAPI-loopback; geef desktop-apps microfoontoegang in Windows-instellingen. Computergeluid op Windows is nog beperkt getest — doe altijd eerst {ui:record.testRun}.
- **Crashherstel:** beide sporen worden continu weggeschreven naar `recordings`; na een crash herstelt de app de opname bij de volgende start.
- **Programma's die het geluid omleiden** (zoals eqMac of een equalizer) zetten een eigen apparaat tussen Teams en je oortjes. Doe dan zeker eerst {ui:record.testRun}.
- **Grenzen:** er is geen pauzeknop tijdens het opnemen. Meerdere sprekers aan de andere kant delen één spoor en worden nog niet op stem gesplitst.
:::
