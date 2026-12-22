---
title: Een (online) interview opnemen
category: record
order: 40
summary: Een online gesprek (Teams, Zoom, Meet) op twee sporen opnemen, of een interview in dezelfde ruimte via je microfoon — lokaal en zonder meeting-bot.
keywords: online interview, offline interview, opnemen, teams, zoom, meet, microfoon, systeemaudio, opnametest, toestemming, bluetooth, crash
related: record-new, record-two-mics, privacy-overview, ref-troubleshooting
---

Met {ui:record.entry} neem je een gesprek rechtstreeks op je eigen computer op — een online gesprek via Teams, Zoom of Meet op twee aparte sporen, of een gesprek in dezelfde ruimte via je microfoon. Er komt geen bot in het gesprek en niets verlaat je apparaat.

## Stappen

1. Klik op {ui:home.new} (of {ui:library.newInterview} binnen een studie), kies {ui:library.kindConversation} en klik op {ui:record.entry}.
2. Vul {ui:record.name} in (en kies {ui:record.language} als je niet in een studie werkt).
3. Kies bij {ui:record.modeLabel} voor {ui:record.modeOnline} (twee sporen: microfoon en computergeluid) of {ui:record.modeRoom} (alleen microfoon).
4. Kies je microfoon (standaard staat die op **Automatisch**, zodat de opname vanzelf meeschakelt als je oortjes aansluit of loskoppelt). Op macOS 14.6+ en Windows wordt het computergeluid van je actieve uitvoer (inclusief Bluetooth hands-free) automatisch opgenomen.
5. **Doe de opnametest.** Klik onder {ui:record.testTitle} op {ui:record.testRun}. De app test 5 seconden je microfoon (en speelt bij een online gesprek daarna 3 seconden een zachte toon af om het computergeluid én eventuele speaker-echo in je microfoon te controleren) en gooit de test meteen weer weg.
6. Vraag de gesprekspartner om toestemming en klik op {ui:record.start}. De eerste keer vraagt je besturingssysteem om toegang tot de microfoon en (op Mac) systeemaudio.
7. Houd tijdens het gesprek de geluidsmeters in de gaten. Je kunt via {ui:record.switchMic} tijdens het opnemen van microfoon wisselen zonder de opname te stoppen. De app houdt je computer wakker zolang de opname loopt.
8. Klik na afloop op {ui:record.stop} (of op {ui:record.discard} om de opname te verwijderen). De app opent {ui:setup.title}, klaar om bij te snijden en te transcriberen.

::: beginner Waarom een koptelefoon en Niet storen bij online gesprekken?
Bij {ui:record.modeOnline} zet de app jouw microfoon links en het computergeluid rechts, zodat ze zeker weet wie wat zegt. Met oortjes of een koptelefoon voorkom je dat je microfoon de ander via je speakers opvangt. Het computergeluid neemt **alle** andere apps op, ook meldingen — zet dus Niet storen aan. Bij {ui:record.modeRoom} heb je geen koptelefoon nodig; de app herkent de sprekers achteraf aan hun stem.
:::

::: beginner Bluetooth-oortjes
Bluetooth-oortjes werken. Gebruik je ook hun microfoon, dan schakelen de meeste oortjes over op 'bellen': het geluid wordt mono en klinkt als een telefoon (8–16 kHz). De app waarschuwt hiervoor en biedt met één knop je ingebouwde laptopmicrofoon aan. Het beste resultaat krijg je door je laptopmicrofoon te kiezen (hier én in Teams of Zoom) en de oortjes alleen te gebruiken om te luisteren.
:::

::: privacy Enige kopie en toestemming
Anders dan bij geïmporteerde bestanden is een opname uit de app (`recording.m4a`) de **enige kopie**. Verwijder je het interview, dan is de opname weg; dat geldt ook voor {ui:setup.replace} of {ui:setup.removeFile} in {ui:setup.title} (de app vraagt het eerst). Moet je opnames bewaren voor je opleiding, exporteer de audio dan (met {ui:export.withAudio}, of bij een studie-export met {ui:studyExport.originals}, dat deze opname ongewijzigd kopieert). Vraag vooraf altijd toestemming.
:::

::: expert Besturingssystemen, automatisch herstel en grenzen
- **macOS:** voor computergeluid is macOS 14.6 of nieuwer nodig (toegang bij Systeeminstellingen > Privacy en beveiliging > Schermopname en systeemaudio, naast Microfoon). De app gebruikt een globale Core Audio-tap die alle andere apps opneemt en automatisch herstart als je wisselt tussen speakers en oortjes. Op oudere macOS-versies werkt {ui:record.modeRoom} wel gewoon.
- **Windows:** de app neemt zowel je standaard geluids- als standaard communicatie-uitvoer op via WASAPI endpoint-loopback (inclusief Bluetooth hands-free en automatisch meeschakelen bij apparaatwissels), terwijl virtuele microfoonkabels zoals OBS/VB-Cable buiten beeld blijven. Geef desktop-apps microfoontoegang in Windows-instellingen.
- **Apparaatwissels en crashherstel:** elk spoor wordt continu in segmenten weggeschreven naar `recordings`. Plug je tijdens het gesprek oortjes in, valt Bluetooth uit of verandert de sample rate, dan opent de app vanzelf een nieuw segment (of valt terug op de standaardmicrofoon) en voegt alles aan het einde naadloos samen. Na een crash herstelt de app de opname bij de volgende start. Bleef het computergeluid helemaal stil, dan schakelt de app automatisch terug op stemherkenning via je microfoon.
- **Schijfruimte en grenzen:** een opname op twee sporen gebruikt ruw ongeveer 0,7 GB per uur tot het afronden; bij minder dan 2 GB vrije ruimte krijg je een waarschuwing. Er is geen pauzeknop tijdens het opnemen. Meerdere sprekers aan de andere kant van een online gesprek delen één spoor en worden nog niet op stem gesplitst.
- **Volle schijf:** bij minder dan 500 MB vrije ruimte waarschuwt de app tijdens het opnemen. Raakt de schijf vol, dan loopt de opname door: ongeveer tien minuten geluid wacht in het geheugen en wordt weggeschreven zodra er ruimte is. Maak dus ruimte vóórdat je stopt. Lukt het verwerken na het stoppen niet, dan blijft de opname bewaard en probeert de app het bij de volgende start opnieuw.
:::
