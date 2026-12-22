---
title: Onzekere woorden controleren
category: check
order: 30
summary: Spring langs geel gemarkeerde twijfelwoorden, bevestig of verbeter ze en markeer onverstaanbare stukken.
keywords: twijfelwoorden, onzekere woorden, geel, F8, bevestigen, onverstaanbaar, gevoeligheid, betrouwbaarheid
related: check-playback, check-annotations, check-progress, ref-settings
---

Woorden waar de spraakherkenning niet zeker van was, krijgen een gele markering. Zo zie je in één oogopslag waar fouten het waarschijnlijkst zijn.

## Stappen

1. Druk op {F8} of klik op {ui:editor.nextDoubt} in de werkbalk (met {Shift+F8} of {ui:editor.prevDoubt} ga je terug). De editor selecteert het woord en speelt de opname vanaf ruim een seconde ervoor af, zodat je de context hoort.
2. Klopt het woord? Druk op {Mod+Enter} of klik op {ui:editor.confirmWord}. De gele markering verdwijnt en je springt meteen door naar het volgende twijfelwoord.
3. Klopt het woord niet? Pas het aan (of verwijder het met {Backspace} en typ het juiste woord). Zodra je een woord bewerkt, verdwijnt de gele markering vanzelf; maak je de bewerking ongedaan met {Mod+Z}, dan komt ze terug.
4. Wil je even lezen zonder gele markeringen, klik dan op {ui:editor.showDoubts} in de werkbalk.

## Gevoeligheid en onverstaanbare stukken

- **Gevoeligheid aanpassen.** Vind je dat er te veel of juist te weinig woorden geel worden, open dan {ui:common.settings} en schuif onder {ui:settings.transcription} de regelaar {ui:settings.doubtThreshold} richting {ui:settings.doubtLow} of {ui:settings.doubtHigh}. De verandering zie je meteen in de editor.
- **Onverstaanbare stukken.** Kun je een stuk ook na langzaam en herhaald luisteren niet verstaan, selecteer dan de verkeerde woorden binnen één beurt en voeg `[onverstaanbaar]` in (uit de werkbalk of het paneel {ui:editor.tags}). De app vervangt de selectie en zet automatisch de tijd in de opname erbij, zoals `[onverstaanbaar 12:31]`.

::: beginner Zijn alle fouten geel gemarkeerd?
Nee. De gele markering helpt je om de zwakste plekken snel te vinden, maar spraakherkenning kan ook zelfverzekerd een verkeerd woord kiezen, vooral bij namen of vakjargon. Kijk een interview voor onderzoek daarom altijd helemaal na tegen de opname.
:::

::: expert Details en spaarzame stukken
- De drempel voor {ui:settings.doubtThreshold} staat standaard op 0,5 en is instelbaar van 0,2 tot 0,8 in stappen van 0,05.
- Als er tijdens het exporteren nog twijfelwoorden over zijn, waarschuwt het exportvenster hoeveel het er zijn; je kunt wel gewoon exporteren.
- Herkent de app op een stuk van de opname opvallend weinig woorden voor de hoeveelheid spraak, dan toont ze bovenaan de editor (en blijvend in {ui:editor.info}) klikbare tijdstempels om dat stuk snel na te luisteren.
:::

::: tip Namen meteen aan je woordenlijst toevoegen
Selecteer je een naam of vakterm die je net hebt verbeterd, dan verschijnt er onder de selectie een knop {ui:editor.addTerm} (niet als het paneel {ui:coding.title} open staat). Daarmee onthoudt de app de spelling voor volgende interviews.
:::
