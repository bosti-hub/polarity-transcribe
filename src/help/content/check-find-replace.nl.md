---
title: Zoeken en vervangen
category: check
order: 60
summary: Woorden zoeken en vervangen in een transcript, hele woorden kiezen en spellingcontrole aanzetten.
keywords: zoeken, vervangen, Ctrl+F, Cmd+F, hele woorden, spellingcontrole, spelfouten
related: check-editor, privacy-pseudonyms, studies-search, ref-settings
---

Met zoeken en vervangen herstel je een terugkerende spelfout of verkeerd verstane term in één keer in het geopende transcript.

## Stappen

1. Druk op {Mod+F} of {Mod+H}, of klik op {ui:editor.find} rechts in de werkbalk.
2. Typ het woord dat je zoekt. De zoekbalk toont meteen hoeveel treffers er zijn.
3. Spring naar de volgende of vorige treffer met {Enter} en {Shift+Enter} (of met {ui:editor.nextHit} en {ui:editor.prevHit}).
4. Vink zo nodig {ui:editor.wholeWord} aan als je wilt voorkomen dat een kort woord ook midden in langere woorden wordt gevonden.
5. Typ in {ui:editor.replaceWith} de nieuwe tekst en klik op {ui:editor.replaceOne} (of druk op {Enter} in dat vak) om één treffer aan te passen, of klik op {ui:editor.applyAll} om elke treffer in dit interview in één keer te vervangen.
6. Druk op {Esc} om de zoekbalk te sluiten.

## Spellingcontrole en zoeken in een studie

- **Spellingcontrole.** In {ui:common.settings} onder {ui:settings.editorSection} kun je {ui:settings.spellcheck} aanzetten (standaard uit). De editor onderstreept dan onbekende woorden in de taal van het interview; met een rechtermuisklik krijg je suggesties van je besturingssysteem.
- **Zoeken in een hele studie.** De zoekbalk in de editor zoekt en vervangt alleen in het huidige interview. Wil je een woord terugvinden in alle interviews van een studie, gebruik dan het tabblad {ui:library.tabSearch} in de studie (zie [[studies-search]]). In dat overzicht kun je zoeken en naar elk fragment springen, maar niet voor de hele studie tegelijk vervangen.

::: beginner Niet gebruiken om te pseudonimiseren
Gebruik zoeken en vervangen voor fouten in de tekst, niet om namen door pseudoniemen te vervangen. Voor namen gebruik je beter het paneel {ui:editor.anonymize} (zie [[privacy-pseudonyms]]): dan blijft het origineel bewaard om na te luisteren en worden namen ook in titels, sprekernamen en notities meegenomen.
:::

::: expert Details over timing en ongedaan maken
- Een vervanging behoudt de koppeling met de opname van het vervangen woord, zodat klikken op het woord gewoon blijft werken.
- Zoeken is niet hoofdlettergevoelig.
- {ui:editor.applyAll} telt als één stap: met {Mod+Z} of de knop {ui:common.undo} in de melding zet je alle vervangingen in één keer terug.
:::

::: tip Leeg laten om te verwijderen
Laat je {ui:editor.replaceWith} leeg, dan verwijdert {ui:editor.replaceOne} of {ui:editor.applyAll} de gevonden tekst.
:::
