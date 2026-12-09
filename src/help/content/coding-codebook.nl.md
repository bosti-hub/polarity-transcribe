---
title: Het codeboek van een studie
category: coding
order: 30
summary: Alle codes van een studie op één plek beheren: namen, beschrijvingen, kleuren, subcodes en memo's.
keywords: codeboek, codes, samenvoegen, merge, lumping, beschrijving, subcode, hoofdcode, kleur, memo, exporteren, word, docx, markdown, overzicht, resultaten schrijven, scriptie, artikel, verwijderen, alle codes verwijderen, opnieuw beginnen, studie
related: coding-what-is, coding-in-editor, coding-analysis, coding-qdpx
---

Alle interviews in een studie delen hetzelfde codeboek. In het tabblad {ui:library.tabCodes} van je studie beheer je dat codeboek op één overzichtelijke plek, zodat elke code in elk interview precies hetzelfde betekent.

## Stappen

1. Klik in de zijbalk op je studie en open het tabblad {ui:library.tabCodes}.
2. Typ onderaan een naam in en klik op {ui:coding.add} om een nieuwe code te maken.
3. Vul per code de **beschrijving** in (wanneer gebruik je deze code?) en desgewenst een **memo** met je gedachten tijdens het analyseren. Wijzigingen worden automatisch bewaard zodra je het veld verlaat.
4. Kies een kleur uit de tien kleurstippen om codes in het transcript uit elkaar te houden.
5. Maak van een code een subcode door bij de keuzelijst onder de kleurstippen een hoofdcode te kiezen in plaats van {ui:coding.mainCode}.
6. Klik op het prullenbakje ({ui:coding.remove}) en bevestig om een code te verwijderen.
7. Codes samenvoegen: vink twee of meer codes aan en klik onderaan op {ui:merge.open}. Kies welke code blijft (standaard de meest gebruikte) en geef haar eventueel een nieuwe naam. In de editor kan het ook: open een code in het paneel {ui:coding.title} en kies {ui:merge.with}. Zie hieronder wat er precies gebeurt.
8. Wil je het coderen van de hele studie opnieuw beginnen, bijvoorbeeld voordat je codeerwerk van iemand anders importeert? Kies bovenaan {ui:studyCoding.clear}. Je bevestigt twee keer, en kunt eerst het werk exporteren met {ui:studyCoding.clearExport}. Het codeboek, alle coderingen en de wachtende voorstellen van een taalmodel verdwijnen; transcripten, citaten en het logboek van het taalmodel blijven.

9. Schrijf je je resultaten, kies dan bovenaan {ui:codebookExport.button}. Je krijgt een Word- of Markdown-bestand met eerst een overzicht van alle hoofdcodes met hun subcodes, en daarna per code de beschrijving, de memo en hoe vaak de code gebruikt is. Kies bij {ui:codebookExport.passages} of er {ui:codebookExport.none}, een paar voorbeelden (uit zoveel mogelijk verschillende deelnemers) of {ui:codebookExport.all} gecodeerde fragmenten bij komen. Het bestand is standaard gepseudonimiseerd. Met {ui:codebookExport.qdc} krijg je het codeboek zonder fragmenten voor ATLAS.ti, MAXQDA of NVivo ([[coding-qdpx]]).

## Codes samenvoegen

Na open of ruim coderen heb je vaak meer codes dan je nodig hebt: verschillende namen voor hetzelfde idee, of kleine codes die samen één thema vormen. Samenvoegen maakt er één code van.

- Alle fragmenten van de samengevoegde codes krijgen de code die blijft, in alle interviews van de studie; wachtende voorstellen van een taalmodel ook. Overlappen twee fragmenten van dezelfde codeur daarna, dan worden ze één fragment, zodat de tellingen in de matrix kloppen.
- Er gaat niets verloren: de beschrijvingen en memo's van de samengevoegde codes komen onder die van de code die blijft, met hun naam ervoor. In de memo komt een regel met wat er samengevoegd is en wanneer, voor je methodeverantwoording. Memo's bij fragmenten blijven.
- Subcodes van een samengevoegde hoofdcode komen onder de code die blijft (of onder haar hoofdcode, als die code zelf een subcode is).
- Vergist? Klik in de melding die volgt op {ui:merge.undo}. Die melding blijft tien seconden staan.

Onder elke codenaam zie je meteen in hoeveel fragmenten en hoeveel interviews die code gebruikt is (alle codeurs samen).

::: beginner Waarom een beschrijving belangrijk is
Een korte beschrijving voorkomt dat een code tijdens het lezen langzaam van betekenis verandert. Schrijf in één of twee zinnen op wanneer de code wél geldt en wanneer niet. Die beschrijving gaat ook automatisch mee als je hulp vraagt aan een taalmodel ([[coding-llm]]) en is onmisbaar als je met een tweede codeur werkt ([[coding-two-coders]]).
:::

::: expert Regels en grenzen van het codeboek
- **Eén laag subcodes.** Een code kan een hoofdcode zijn of een subcode onder een hoofdcode. Een hoofdcode die zelf al subcodes heeft, kun je daarom niet onder een andere code hangen.
- **Een hoofdcode verwijderen.** Verwijder je een hoofdcode met subcodes, dan blijven de subcodes bestaan als zelfstandige hoofdcodes. De coderingen van de verwijderde code zelf verdwijnen.
- **Ruimte genoeg.** Een studie kan tot 500 codes bevatten. In het codeboek kun je bovenaan ook direct {ui:qdpxImport.button} of {ui:studyCoding.exportWork} kiezen ([[coding-qdpx]]).
- **Verwijderen in een studie.** Verwijder je een code uit het codeboek, dan verdwijnt die code voor de hele studie, ook bij alle al gecodeerde fragmenten.
:::
