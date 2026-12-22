---
title: De editor in vogelvlucht
category: check
order: 10
summary: Waar alles staat in de transcript-editor: tekst, werkbalk, zijpanelen, afspeelbalk en automatisch opslaan.
keywords: editor, scherm, overzicht, werkbalk, zijpaneel, opslaan, ongedaan maken, hernoemen
related: check-playback, check-doubts, check-speakers, ref-shortcuts
---

In de editor kijk je het transcript na naast de opname. Elk herkend woord is gekoppeld aan het moment waarop het is uitgesproken, zodat je direct kunt meeluisteren en verbeteren.

## Opbouw van het scherm

1. **Bovenbalk.** Links zie je de naam van het interview. Klik op de naam om hem aan te passen ({ui:editor.rename}). Daaronder staat de opslagstatus ({ui:editor.autoSaved}). Rechts vind je {ui:help.title}, {ui:common.settings}, het menu {ui:home.more} (met onder meer {ui:editor.retranscribe}, {ui:corrected.menu} en {ui:share.export}) en {ui:editor.export}.
2. **Werkbalk.** Links staan je eerste negen notaties om in te voegen of in de tekst te slepen. Rechts zitten knoppen voor {ui:editor.clickPlays}, twijfelwoorden, gecontroleerd tot hier, {ui:common.undo}, {ui:common.redo}, {ui:quotes.add} en {ui:editor.find}.
3. **Transcript.** In het midden staan de sprekersbeurten met links de sprekernaam en de begintijd. Klik op een woord of op de tijd om vanaf daar te luisteren.
4. **Zijpaneel.** Rechts schakel je tussen zeven tabbladen: {ui:editor.speakers}, {ui:editor.tags}, {ui:editor.anonymize}, {ui:quotes.title}, {ui:coding.title}, {ui:interview.title} en {ui:editor.info}.
5. **Afspeelbalk.** Onderaan bedien je het geluid met afspelen, terug- en vooruitspoelen, de tijdbalk, snelheid, herhalen en stemhelderheid. (De waveform om bij te snijden staat in het voorbereidingsscherm, niet in de editor.)

## Opslaan en ongedaan maken

De app bewaart wijzigingen automatisch. Bij {ui:editor.saveFailed} blijft de editor open. Controleer de vrije ruimte en probeer opnieuw met {Mod+S}. Kan de app het bestand met je codes, citaten en pseudoniemen (`extras.json`) niet lezen, dan blijft dat bestand bewaard. Zet een goede kopie terug en kies {ui:common.retry}, of kies {ui:unreadable.without}: je transcript opent dan met lege codes, citaten en pseudoniemen.

Met {Mod+Z} (of {ui:common.undo}) maak je tot 300 stappen ongedaan; met {Mod+Shift+Z} (of {ui:common.redo}) zet je ze weer terug.

::: beginner Tekst selecteren zonder iets kwijt te raken
Als je een stuk tekst selecteert om het opnieuw te beluisteren, een citaat te bewaren of een code te geven, overschrijven gewone lettertoetsen je selectie niet per ongeluk. De spatiebalk speelt dan af of pauzeert. Alleen {Backspace}, Delete, knippen of plakken wijzigen geselecteerde tekst.
:::

::: expert Details van het paneel Info
In {ui:editor.info} zie je de duur, het aantal woorden, het aantal overgebleven twijfelwoorden en een overzicht van sneltoetsen. Als de app tijdens het transcriberen automatisch van taal is gewisseld, spaarzame stukken spraak heeft gevonden of twee microfoons heeft gesynchroniseerd, lees je de meldingen en kwaliteitscijfers daar terug.
:::

::: tip Zonder opname werken
Heeft een geïmporteerd transcript nog geen opname, dan verdwijnt de afspeelbalk en zie je bovenaan een knop om de opname later alsnog te koppelen. Je tekst, citaten en codes blijven daarbij behouden.
:::
