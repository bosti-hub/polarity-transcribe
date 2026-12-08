---
title: Een map in de gaten houden
category: record
order: 80
summary: Nieuwe opnames in een gekozen map automatisch als interview laten binnenkomen — en desgewenst meteen transcriberen.
keywords: map in de gaten houden, watch folder, automatisch importeren, onedrive, icloud, google drive, telefoon
related: record-import, record-batch, transcribe-queue, privacy-overview
---

Komen je opnames vanzelf in één vaste map terecht (bijvoorbeeld vanaf je telefoon via OneDrive, iCloud of Google Drive, of wanneer je bestanden van een recorder kopieert)? Dan kan de app die map in de gaten houden zolang ze open staat.

## Stappen

1. Open {ui:common.settings} en scrol naar {ui:watch.title}.
2. Klik op {ui:watch.choose} en kies de map die de app moet volgen.
3. Kies bij {ui:watch.study} waar nieuwe interviews terechtkomen: in {ui:watch.library} of in een van je studies.
4. Zet {ui:watch.transcribe} aan als nieuwe opnames direct in de wachtrij mogen (mits er een spraakmodel geïnstalleerd is). Laat dit uit als je opnames eerst zelf wilt bijsnijden en de opties wilt nakijken.
5. Met {ui:watch.change} kies je een andere map; met {ui:watch.stop} zet je de functie weer uit.

::: beginner Wat wordt wel en niet opgepakt?
Alleen **nieuwe** audio- en videobestanden die direct in de gekozen map verschijnen nádat je de map hebt ingesteld, worden een interview. De app pakt het volgende bewust **niet** op:
- bestanden die al in de map stonden toen je hem koos;
- bestanden in submappen;
- bestanden die geen audio of video zijn;
- bestanden die nog worden geschreven of gesynchroniseerd (de app wacht tot de bestandsgrootte niet meer verandert);
- bestanden die eerder al zijn binnengehaald (verwijder je een interview in de app, dan komt het niet opnieuw terug).

De controle draait alleen terwijl Polarity Transcribe open is.
:::

::: privacy Wat gebeurt er met de map?
De app bekijkt de gekozen map elke 15 seconden en opent nieuwe opnames alleen om te lezen; je originele bestanden blijven op hun plek. Polarity Transcribe uploadt zelf niets. Kies je een map die door OneDrive, iCloud of Google Drive wordt gesynchroniseerd, dan regelt die clouddienst de synchronisatie — controleer of je opleiding het opslaan van opnames in die cloudmap toestaat.
:::

::: expert Technische details
- **Stabiliteitscheck:** een nieuw bestand wordt pas geïmporteerd wanneer de bestandsgrootte bij twee opeenvolgende controles (15 seconden na elkaar) gelijk blijft, zodat een lopende kopie of cloudsync eerst kan afronden.
- **Taal:** nieuwe interviews krijgen de taal van de gekozen studie, of anders de laatst gekozen interviewtaal.
- **Geheugenlijst:** de app onthoudt tot 5.000 eerder geziene bestandspaden per map. Klik je op {ui:watch.stop} of kies je een andere map, dan wordt die lijst gewist.
:::
