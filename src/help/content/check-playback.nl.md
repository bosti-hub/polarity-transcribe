---
title: Afspelen en sneltoetsen
category: check
order: 20
summary: Luister mee terwijl je typt met klik-om-te-spelen, snelheid, herhalen, terugspringen en een voetschakelaar.
keywords: afspelen, pauzeren, snelheid, herhalen, lus, terugspoelen, voetschakelaar, sneltoetsen, stemhelderheid
related: check-editor, check-doubts, ref-shortcuts, ref-settings
---

Tijdens het nakijken kun je het geluid bedienen zonder je handen van het toetsenbord te halen. Het woord dat klinkt licht op en het transcript scrolt automatisch mee.

## Stappen

1. Klik op een woord (of op de tijd links van een beurt) om vanaf dat moment te luisteren. Wil je liever klikken zonder dat het geluid start, zet dan {ui:editor.clickPlays} in de werkbalk uit. Staat het afspelen stil, dan zet een klik de afspeelpositie wel op dat woord, zodat Afspelen daar begint; tijdens het afspelen springt het geluid niet mee.
2. Druk op {Esc} of {Mod+Space} om af te spelen of te pauzeren. De afspeeltoets van je toetsenbord of koptelefoon werkt ook.
3. Spoel met {Alt+←} en {Alt+→} drie seconden terug of vooruit. De knoppen {ui:editor.back5} en {ui:editor.forward5} in de afspeelbalk springen vijf seconden.
4. Pas de {ui:editor.speed} aan met {Alt+↓} en {Alt+↑} (stappen van 0,1, tussen 0,5× en 2×) of via het keuzemenu onderaan. Op een Mac verplaatsen deze twee toetsen de cursor zolang die in de tekst staat, zoals daar gebruikelijk; buiten de tekst, bijvoorbeeld nadat je op een knop in de afspeelbalk klikte, zetten ze de snelheid.
5. Selecteer een lastig stukje tekst en druk op {Mod+L} (of klik op {ui:editor.loop}) om het in een lus te herhalen. Klik nog een keer of klik buiten de selectie om de lus te stoppen.

## Terugspringen en voetschakelaar

In {ui:common.settings} onder {ui:settings.editorSection} pas je het afspelen aan je werkwijze aan:

- **{ui:settings.rewind}.** Standaard springt de opname 1,5 seconde terug als je na een pauze hervat, zodat je de laatste woorden opnieuw hoort. Je kiest tussen {ui:settings.rewindOff}, 1, 1,5, 2, 3 of 5 seconden.
- **Eigen toetsen of voetschakelaar.** Stel onder {ui:settings.keyPlayPause}, {ui:settings.keyBack} en {ui:settings.keyForward} een functietoets, een toetscombinatie met Ctrl of Alt, of de pedalen van een USB-voetschakelaar in. De standaardtoetsen blijven daarnaast altijd werken.

::: beginner Handig bij lastig verstaanbare stukken
Onderaan rechts staat {ui:editor.clarity}. Die knop filtert laag gebrom weg en versterkt het spraakgebied, zonder het oorspronkelijke geluidsbestand te wijzigen. Bij opnames waarop de app overspraak dempt of het volume gelijktrekt (zoals online interviews met luidsprekers of een zachte USB-microfoon) zie je daar drie standen: {ui:editor.audioOriginal} (onbewerkt), {ui:editor.audioFiltered} (standaard) en {ui:editor.audioClarity} (gefilterd met extra spraakversterking). Werk je met twee microfoons of een opgenomen online interview, dan kies je daarnaast bij {ui:editor.listen} tussen {ui:editor.listenBoth}, spoor 1 of spoor 2.
:::

::: expert Details over meescrollen en toetsen
- Zodra je zelf scrolt of in de tekst klikt, wacht het automatisch meescrollen vier seconden zodat de pagina niet onder je cursor wegspringt.
- Versleep je de tijdbalk onderaan of spoel je vijf seconden terug of vooruit, dan scrolt de tekst mee naar die plek, ook als het geluid gepauzeerd is.
- Gewone typetoetsen (letters, cijfers, spatie zonder Ctrl/Alt) kun je niet instellen als afspeeltoets, zodat je normaal kunt blijven typen.
- Alle sneltoetsen van de editor staan bij elkaar in [[ref-shortcuts]].
:::

::: tip Snel even luisteren met geselecteerde tekst
Heb je een woord of zin geselecteerd, dan start of pauzeert de gewone spatiebalk het geluid zonder de selectie te wissen.
:::
