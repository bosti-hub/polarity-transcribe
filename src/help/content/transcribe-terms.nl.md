---
title: Namen, termen en je woordenlijst
category: transcribe
order: 20
summary: De spraakherkenner helpen met eigen namen, plaatsen en vakjargon — per interview, per studie en in Mijn woordenlijst.
keywords: namen, termen, woordenlijst, glossary, jargon, spelling, afkortingen, aan woordenlijst, prompt
related: transcribe-options, studies-setup, check-editor, privacy-pseudonyms
---

Spraakherkenning vergist zich het vaakst bij eigennamen, organisaties, afkortingen en vaktaal. Door die woorden vooraf mee te geven, worden ze merkbaar beter gespeld.

## Stappen

Je kunt termen op drie niveaus invullen, gescheiden door komma's, puntkomma's of nieuwe regels:

1. **Per interview:** vul {ui:setup.glossary} in bij stap 2 ({ui:setup.options}) van {ui:setup.title}. Gebruik dit voor namen en termen die alleen in dit gesprek voorkomen.
2. **Per studie:** open {ui:library.studySettings} en vul daar {ui:setup.glossary} in. Die lijst gaat automatisch mee naar elk interview in de studie.
3. **Voor al je transcripties:** open {ui:common.settings} > {ui:settings.transcription} en vul {ui:settings.wordList} in — bijvoorbeeld je opleiding, begeleider of vaste termen uit je vakgebied.
4. **Direct vanuit de editor toevoegen:** heb je een naam of vakterm in het transcript verbeterd? Selecteer het woord (of een korte term) en klik op {ui:editor.addTerm} naast {ui:editor.saidBy}. De app zet het woord direct bij de studie (of in {ui:settings.wordList} als het interview niet in een studie zit), zodat volgende interviews het beter herkennen.

::: beginner Welke woorden hebben zin?
Zet er vooral **eigennamen, afkortingen en jargon** in die het spraakmodel anders verkeerd zou spellen — bijvoorbeeld `Wmo`, `casemanager`, `ATLAS.ti` of de naam van een zorginstelling. Gewone alledaagse woorden hoef je niet op te noemen. Houd je lijsten kort en gericht, zodat de belangrijkste termen altijd passen.
:::

::: tip Voeg lastige woorden meteen tijdens het nakijken toe
Zie je tijdens het controleren van je eerste interview een vakterm of plaatsnaam die de app verkeerd hoorde? Verbeter hem één keer, selecteer hem en klik op {ui:editor.addTerm}. Bij de volgende interviews in je studie hoeft de app niet opnieuw te raden.
:::

::: expert Prioriteit en de promptlimiet
- **Volgorde en ruimte:** Whisper leest per fragment hooguit 224 prompt-tokens en laat het begin van een te lange prompt stilzwijgend weg. Daarom houdt de app een budget van ongeveer **330 tekens** aan voor termen (zodat er genoeg ruimte overblijft voor de voorgaande zin en het woordelijk voorbeeld).
- **Specifiek gaat voor:** de app vult dat budget op volgorde van specifiek naar algemeen: eerst de termen van het interview, dan die van de studie, en als laatste {ui:settings.wordList}. Past een lange term niet meer, dan wordt die overgeslagen; een kortere term erna kan nog wel meekomen.
- **Selectie in de editor:** de knop {ui:editor.addTerm} verschijnt bij een selectie van maximaal 4 woorden (tot 40 tekens) met een hoofdletter, een cijfer of minstens 6 tekens. Staat het paneel {ui:coding.title} open, dan zie je bij een selectie alleen {ui:coding.pick}. Open een ander paneel, zoals {ui:editor.speakers}, om {ui:editor.addTerm} te zien.
- **Pseudonimiseren en batch:** termen uit de namenlijst worden ook meegenomen bij {ui:check.title} ([[privacy-pseudonyms]]). In {ui:batch.title} kun je een eigen {ui:batch.glossary} voor de hele batch invullen.
:::
