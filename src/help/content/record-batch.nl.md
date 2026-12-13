---
title: Een map vol opnames (batch)
category: record
order: 70
summary: Veel opnames in één keer omzetten naar tekst- of ondertitelbestanden, zonder ze allemaal los in de bibliotheek te bewaren.
keywords: batch, map, bulk, veel opnames, hoorcolleges, automatisch, overslaan, ondertitels, srt, vtt
related: record-import, record-watch-folder, transcribe-queue, export-formats
---

Met {ui:batch.title} zet je een hele map met opnames in één keer om naar tekst- of ondertitelbestanden, met dezelfde instellingen voor alle bestanden. Handig voor bijvoorbeeld een reeks hoorcolleges die je niet in de editor hoeft na te kijken.

## Stappen

1. Klik op het startscherm op {ui:home.new} (of {ui:library.newInterview}) en klik onderin op {ui:batch.entry}.
2. Voeg bestanden toe onder {ui:batch.sources}: klik op {ui:batch.pickFolder} of {ui:batch.pickFiles}, of sleep een map of bestanden in het vak. Zet {ui:batch.recursive} aan of uit om submappen mee te nemen. Vink eventueel losse opnames uit.
3. Kies onder {ui:batch.settingsTitle} voor {ui:library.kindLecture} (één spreker, leesbare tekst) of {ui:library.kindConversation} (meerdere sprekers, letterlijk), stel {ui:batch.language} in en vul zo nodig {ui:batch.glossary} in.
4. Stel onder {ui:batch.output} het formaat en de opslagplek in:
   - **Formaten:** kies een of meer uit `.txt`, `.srt`, `.vtt`, `.docx` en `.md`, en kies voor tekstformaten of {ui:batch.timestamps} aan moet.
   - **{ui:batch.destination}:** kies {ui:batch.destSource} (dezelfde map en naam als de opname) of {ui:batch.destFolder} (één gekozen map, met behoud van submappen).
   - **{ui:batch.onExists}:** laat dit op {ui:batch.onExistsSkip} staan, of kies {ui:batch.onExistsOverwrite} of {ui:batch.onExistsNumber}.
5. Wil je de opnames daarna tóch kunnen bewerken in de editor? Vink {ui:batch.keep} aan (en kies eventueel een studie).
6. Klik rechtsonder op {ui:batch.start}. Je kunt intussen verder werken in de app; bovenaan het startscherm verschijnt een knop om terug te keren naar de batch.

::: beginner Wanneer kies ik Batch en wanneer de gewone wachtrij?
Gebruik {ui:batch.title} als je snel veel bestanden wilt omzetten naar tekst of ondertitels zonder ze in de app na te kijken. Wil je interviews nakijken, pseudonimiseren of coderen, sleep ze dan op het startscherm of in een studie en gebruik [[transcribe-queue|de gewone wachtrij]].
:::

::: tip Onderbreken en later verdergaan
Tijdens een batch kun je klikken op {ui:batch.stopAfter} of {ui:batch.stopNow}. Zolang {ui:batch.onExists} op {ui:batch.onExistsSkip} staat, slaat een volgende run over dezelfde map alles wat al klaar is automatisch over. Mislukte of gestopte bestanden herhaal je na afloop met één klik.
:::

::: expert Prioriteit, schijfruimte en details
- **Voorrang voor interviews:** interviews die je tussendoor in de bibliotheek laat transcriberen, gaan in de wachtrij vóór de batchbestanden.
- **Schijfruimte:** staat {ui:batch.keep} uit (de standaard bij elke nieuwe batch), dan verwijdert de app elk tijdelijk project direct nadat de uitvoer is weggeschreven. Er staat hooguit van twee bestanden tegelijk gedecodeerde audio op schijf. Met {ui:batch.keep} aan kost elke opname ongeveer 120 MB per uur.
- **Gelijke bestandsnamen:** staan er in één run twee bestanden met dezelfde naam (zoals `les1.mp4` en `les1.mkv`), dan krijgt de tweede uitvoer automatisch ` (2)` achter de naam.
- **Onvoltooide runs:** na een crash ruimt de app achtergebleven tijdelijke batchprojecten bij de volgende start vanzelf op.
- **Als wegschrijven mislukt** (een volle schijf, een map die weg is of alleen-lezen): het transcript gaat niet verloren. De opname blijft als interview in de bibliotheek staan, waar je haar opnieuw exporteert. Probeer je de mislukte bestanden aan het eind van de run opnieuw, dan schrijft de app haar vanuit dat interview weg: ze wordt niet nog eens uitgeschreven.
- **Pseudoniemen:** bewaar je de opnames in een studie ({ui:batch.keep} met {ui:batch.keepStudy}), dan krijgen de bestanden de [[privacy-pseudonyms|pseudoniemen]] van die studie, ook in de kop (titel, studie, interviewer). De bestandsnaam blijft die van de opname.
:::

Bij gelijke uitvoernamen krijgt elke opname vooraf een eigen volgnummer waar nodig. Gebruik bij hervatten dezelfde bestanden en uitvoermap. De app slaat een opname pas over als alle gekozen formaten aanwezig zijn.
