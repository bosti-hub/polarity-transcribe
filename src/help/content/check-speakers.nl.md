---
title: Sprekers en beurten
category: check
order: 40
summary: Sprekers hernoemen, een beurt splitsen, samenvoegen of aan een andere spreker geven.
keywords: sprekers, beurten, hernoemen, splitsen, samenvoegen, gezegd door, interviewer, deelnemer, rollen
related: check-editor, record-focus-group, transcribe-voices, studies-setup
---

In de editor kun je namen van sprekers aanpassen en beurten rechtzetten die bij de verkeerde spreker zijn terechtgekomen.

## Stappen

1. Open rechts het paneel {ui:editor.speakers}.
2. Klik op een sprekernaam, typ de nieuwe naam (bijvoorbeeld `Interviewer` of `R01`) en druk op {Enter}. De naam verandert meteen bij elke beurt én in korte reacties tussen haken in de tekst.
3. Mist er een spreker, klik dan op {ui:editor.newSpeaker}.
4. Klik links van een alinea op de sprekernaam om die hele beurt aan een andere spreker toe te wijzen.

## Beurten splitsen, samenvoegen en toewijzen

- **Splitsen.** Zet de cursor waar de andere spreker begint en druk op {Enter}. De alinea splitst in twee beurten; klik daarna op de sprekernaam van de nieuwe beurt om de spreker te kiezen.
- **Samenvoegen.** Zet de cursor helemaal aan het begin van een beurt en druk op {Backspace}. De tekst voegt samen met de beurt erboven.
- **Een stukje toewijzen met {ui:editor.saidBy}.** Selecteer één of meer woorden in een beurt van iemand anders. Onder de selectie verschijnt {ui:editor.saidBy} (niet als het paneel {ui:coding.title} open staat: daar staat dan {ui:coding.pick}). Kies de juiste spreker:
  - **Eén zin** blijft in de alinea staan als korte reactie tussen haken, bijvoorbeeld `[Interviewer: ja, klopt]`. Notaties, stiltes en andere reacties in de selectie blijven ook staan, direct erachter; opvulklanken zoals `[uhm]` erin vallen weg.
  - **Meer dan één zin** wordt automatisch uit de alinea geknipt tot een eigen beurt.
  - **De hele alinea** geselecteerd? Dan verandert de spreker van de hele beurt.

::: beginner Hoe namen automatisch worden ingevuld in een studie
Hoort een interview met twee sprekers bij een studie, dan vult de app de sprekernamen al na het transcriberen in als duidelijk is wie de vragen stelt: die krijgt de {ui:study.interviewerLabel} uit {ui:library.studySettings} (standaard `Interviewer`), en de ander krijgt de deelnemercode van het interview (zoals `R01`). Is het niet duidelijk, dan blijven het `Spreker 1` en `Spreker 2` en vul je de namen zelf in. Controleer bij het nakijken altijd even of de rollen goed om staan.
:::

::: expert Details en stemherkenning
- De editor ondersteunt tot acht sprekerkleuren, wat aansluit op focusgroepen tot acht sprekers.
- Staat de experimentele functie [[transcribe-voices]] aan voor de studie, dan kan het paneel {ui:editor.speakers} aangeven welke spreker op de interviewer lijkt, of je vragen om dat met één klik te bevestigen.
- Een korte reactie zoals `[R01: ja]` blijft gekoppeld aan het juiste tijdstip in de opname en verandert mee als je de spreker later hernoemt.
:::

::: tip Korte beurten bij één microfoon
Bij een opname met één microfoon belanden heel korte reacties ("ja", "nee", "hm") het snelst bij de verkeerde spreker. Met {ui:editor.saidBy} zet je ze zonder knippen en plakken op de juiste naam.
:::
