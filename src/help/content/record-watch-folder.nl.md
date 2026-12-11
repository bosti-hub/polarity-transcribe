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
- bestanden die nog worden geschreven of gesynchroniseerd (de app wacht tot grootte en tijd van het bestand niet meer veranderen en, op Windows, geen ander programma er nog in schrijft);
- bestanden die eerder al zijn binnengehaald (verwijder je een interview in de app, dan komt het niet opnieuw terug).

Kan een nieuwe opname nog niet worden ingelezen (bijvoorbeeld omdat het bestand nog niet compleet is), dan probeert de app het nog een paar keer. Lukt het dan nog niet, dan meldt de app dat één keer en laat het bestand verder met rust: voeg de opname dan zelf toe aan het interview. Sluit je de app voordat een nieuwe opname is ingelezen, dan gaat ze de volgende keer verder.

De controle draait alleen terwijl Polarity Transcribe open is.
:::

::: privacy Wat gebeurt er met de map?
De app bekijkt de gekozen map elke 15 seconden en opent nieuwe opnames alleen om te lezen; je originele bestanden blijven op hun plek. Polarity Transcribe uploadt zelf niets. Kies je een map die door OneDrive, iCloud of Google Drive wordt gesynchroniseerd, dan regelt die clouddienst de synchronisatie — controleer of je opleiding het opslaan van opnames in die cloudmap toestaat.
:::

::: expert Technische details
- **Stabiliteitscheck:** een nieuw bestand wordt pas geïmporteerd wanneer grootte en wijzigingstijd bij twee opeenvolgende controles (15 seconden na elkaar) gelijk blijven en, op Windows, geen ander programma het nog open heeft om te schrijven (Verkenner en robocopy zetten de eindgrootte al voordat de kopie klaar is).
- **Pogingen:** een bestand telt pas als binnengehaald wanneer het is ingelezen. Mislukt het inlezen, dan probeert de app het bij een volgende controle opnieuw in hetzelfde interview, tot 5 keer.
- **Taal:** nieuwe interviews krijgen de taal van de gekozen studie, of anders de laatst gekozen interviewtaal.
- **Geheugenlijst:** de app onthoudt welke bestanden ze al zag in `watch.json` in haar gegevensmap, zodat dat ook na een herstart blijft. Paden van bestanden die nog in de map staan, vergeet ze nooit; van bestanden die weg zijn, bewaart ze de laatste 5.000. Klik je op {ui:watch.stop} of kies je een andere map, dan wordt die lijst gewist.
- **Grote mappen:** de app leest hoogstens 5.000 bestanden van de map. In een vollere map kunnen nieuwe opnames onopgemerkt blijven: haal oudere opnames er dan uit.
:::
