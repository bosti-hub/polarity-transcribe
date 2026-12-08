---
title: Zoeken in een studie
category: studies
order: 30
summary: Alle transcripten van een studie tegelijk doorzoeken en direct naar het juiste moment in de editor springen.
keywords: zoeken, studie, zoekresultaten, context, hele woorden, transcript, moment, springen
related: check-find-replace, coding-analysis, studies-setup
---

Met het tabblad {ui:library.tabSearch} doorzoek je alle getranscribeerde interviews van een studie tegelijk. Je ziet elke treffer in zijn context en opent het interview met één klik op precies dat moment.

## Stappen

1. Klik in de zijbalk op je studie en open het tabblad {ui:library.tabSearch}.
2. Typ minstens twee tekens in het zoekvak. De zoekopdracht is niet hoofdlettergevoelig.
3. Vink eventueel {ui:editor.wholeWord} aan als je alleen hele woorden wilt vinden (zodat `zorg` bijvoorbeeld geen `zorgvuldig` oplevert).
4. Bekijk de treffers: per resultaat zie je de deelnemercode, de interviewnaam, de spreker, de tijd en het gevonden woord met een stukje tekst ervoor en erna.
5. Klik op een resultaat. De editor opent dat interview en springt meteen naar de gevonden plek en het bijbehorende moment in de opname.

::: beginner Verschil met zoeken in de editor en in Analyse
- **{ui:library.tabSearch} (studie):** doorzoekt de tekst van alle getranscribeerde interviews in de studie tegelijk, maar vervangt niets.
- **Zoeken en vervangen in de editor ({Mod+F}):** zoekt én vervangt binnen het geopende interview ([[check-find-replace]]).
- **{ui:studyCoding.query} in {ui:library.tabAnalysis}:** zoekt op combinaties van codes, deelnemerskenmerken en woorden binnen gecodeerde fragmenten of memo's ([[coding-analysis]]).
:::

::: expert Details en grenzen
- **Alleen getranscribeerde interviews:** interviews die nog op voorbereiden of transcriberen staan worden niet doorzocht. Onder het zoekvak zie je hoeveel interviews worden meegenomen.
- **Maximaal 500 resultaten:** bij een heel veelvoorkomend woord stopt de lijst bij 500 treffers (`500+`). Verfijn dan je zoekterm of zet {ui:editor.wholeWord} aan.
- **Oorspronkelijke tekst:** de zoekfunctie zoekt in de tekst zoals die in het transcript staat (niet in de pseudoniemen die pas bij export of in de weergave worden ingevuld).
:::
