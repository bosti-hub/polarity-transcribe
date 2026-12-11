---
title: Analyse: matrix, samen voorkomen, queries
category: coding
order: 60
summary: Alle gecodeerde fragmenten van een studie bekijken, vergelijken in een matrix, patronen zoeken en exporteren als CSV.
keywords: analyse, fragmenten, matrix, samen voorkomen, co-occurrence, query, zoeken, overzicht, CSV, kenmerk, subcodes
related: coding-what-is, coding-codebook, studies-interview-details, coding-qdpx
---

In het tabblad {ui:library.tabAnalysis} brengt de app al het codeerwerk van je studie samen. Je leest fragmenten per code, vergelijkt interviews of groepen deelnemers, en zoekt combinaties van codes.

## De vijf weergaven

Open je studie in de zijbalk en klik op {ui:library.tabAnalysis}. Bovenaan kies je een weergave:

1. **{ui:coding.viewPassages}.** Alle gecodeerde fragmenten uit de studie, gegroepeerd per code. Filter op één code of {ui:coding.allCodes}; bij een hoofdcode kun je {ui:studyCoding.includeSubcodes} aanvinken. Klik op een fragment om dat interview op dat moment te openen.
2. **{ui:coding.viewMatrix}.** Hoe vaak elke code voorkomt, standaard {ui:studyCoding.perInterview} of gegroepeerd op een deelnemerskenmerk uit {ui:library.tabParticipants} ([[studies-interview-details]]). Klik op een getal om direct die fragmenten te lezen. Gegroepeerd op een kenmerk staat een groepsinterview in de kolom van elk van zijn deelnemers (een focusgroep met een vrouw en een man onder allebei), dus de kolommen kunnen samen meer zijn dan {ui:coding.total}, dat elk fragment één keer telt.
3. **{ui:studyCoding.together}.** Code tegenover code: hoe vaak overlappen twee codes op dezelfde passages? De diagonaal toont het totaal van de code zelf. Klik op een getal om die overlappende fragmenten te openen.
4. **{ui:studyCoding.query}.** Combineer voorwaarden: een code bij {ui:studyCoding.passagesWith} (eventueel {ui:studyCoding.includeSubcodes}), bij {ui:studyCoding.andCode} {ui:studyCoding.with} of {ui:studyCoding.without} een tweede code, filteren op {ui:studyCoding.participants} of een woord bij {ui:studyCoding.containing} (zoekt in fragment en memo).
5. **{ui:studyCoding.overview}.** Balkjes met het aantal fragmenten en in hoeveel interviews elke code voorkomt, optioneel opgesplitst met {ui:studyCoding.splitBy}. Klik op een balk voor de fragmenten.

::: warning Een telling is geen bewijs
Hoe vaak een code voorkomt zegt niets over het belang van een thema. Eén deelnemer kan zes keer hetzelfde noemen, terwijl een kerninzicht maar één keer valt. Klik daarom altijd door op de getallen en lees de fragmenten.
:::

::: beginner Handig om te beginnen
Lees eerst in {ui:coding.viewPassages} alle fragmenten van één code onder elkaar en noteer wat opvalt in de memo van die code ([[coding-codebook]]). Bekijk daarna {ui:studyCoding.overview} om breed gedragen thema's van eenmalige opmerkingen te onderscheiden.
:::

::: expert Exporteren, pseudoniemen en meerdere codeurs
- **Matrix:** {ui:coding.exportMatrix} (in {ui:coding.viewMatrix}) bewaart de matrix als {ui:coding.matrixXlsx}, {ui:coding.matrixDocx}, {ui:coding.matrixMd} of {ui:coding.matrixCsv}, met dezelfde totalen als op het scherm. In Excel en Word krijgen de cellen dezelfde kleur als in de app; CSV en Markdown kunnen geen kleuren bevatten.
- **CSV:** de fragmenten exporteer je via {ui:coding.exportRows} (in {ui:coding.viewPassages} en {ui:studyCoding.query}). In het Nederlands gebruikt CSV puntkomma's voor Excel. Tijden staan er als u:mm:ss (`0:25:10`), zodat Excel ze als tijd leest; met {ui:export.anonymize} aan zijn ook de codenamen gepseudonimiseerd.
- **Pseudonimiseren:** {ui:export.anonymize} staat bovenaan standaard aan zodra er regels zijn, ook voor de export. In de bestanden van de matrix zijn ook de codenamen en de groepen gepseudonimiseerd, met de regels van de studie en die van elk interview.
- **Meerdere codeurs:** kies bovenaan {ui:studyCoding.allCoders} of één codeur. Overlappende fragmenten van twee codeurs voor dezelfde code tellen samen maar één keer mee.
:::
