---
title: Methodetekst voor je verslag
category: studies
order: 40
summary: Een kant-en-klare methodeparagraaf over je transcriptiewerk maken, aanpassen en kopiëren voor je scriptie of artikel.
keywords: methodeparagraaf, methodesectie, verslag, scriptie, artikel, verantwoording, Whisper, kopiëren
related: studies-setup, check-progress, privacy-overview, export-study
---

Voor de methodesectie van je scriptie, verslag of artikel kan de app automatisch een **{ui:methods.title}** opstellen op basis van wat ze over je studie weet. Je kunt de tekst zelf aanpassen en met één klik kopiëren.

## Stappen

1. Wijs in de linkerzijbalk je studie aan en klik op {ui:home.more}.
2. Kies {ui:methods.title}.
3. Kies linksonder de gewenste taal: {ui:common.dutch} of {ui:common.english}.
4. Lees de tekst rustig na en pas hem in het tekstvak aan waar nodig.
5. Klik op {ui:methods.copy} en plak de tekst in je verslag.

## Wat staat er in de tekst?

De paragraaf wordt samengesteld uit de getranscribeerde interviews van de studie en vermeldt:

- Het aantal interviews (`n`) en de totale opnameduur.
- Dat de interviews letterlijk zijn getranscribeerd met Polarity Transcribe (inclusief het versienummer), open-sourcesoftware die volledig lokaal draait zonder gegevens naar externe diensten te sturen.
- Welk Whisper-spraakmodel (via `whisper.cpp`) is gebruikt — en als een deel of alle interviews als bestaand transcript zijn geïmporteerd, wordt dat apart vermeld.
- De transcriptiekeuzes: behoud van opvulwoorden, de stiltedrempel van de studie en korte luisterreacties in de beurt van de spreker.
- Hoe de sprekers zijn onderscheiden: per eigen microfoon, op basis van tijdsverschil tussen twee microfoons en/of stemkenmerken (WeSpeaker).
- Dat de transcripten aan de hand van de audio zijn nagekeken. Staan nog niet alle interviews op {ui:interview.review_checked} of verder, dan zet de app tussen haakjes hoeveel van de interviews in de app als gecontroleerd zijn gemarkeerd.
- Of er pseudonimiseringsregels zijn gebruikt, met een zin dat namen en herleidbare gegevens zijn vervangen door pseudoniemen en de sleutel apart is bewaard.

::: beginner Vergeet niet aan te vullen
De gegenereerde tekst beschrijft het transcriberen en pseudonimiseren — niet je analyse of codering. Vul zelf aan hoe je hebt gecodeerd, of je een taalmodel hebt geraadpleegd ([[coding-llm]]) en of een tweede codeur heeft meegecodeerd ([[coding-two-coders]]).
:::

::: expert Handig om te weten
- **Eigen aanpassingen:** je kunt direct in het vak typen. Let op: als je daarna linksonder van taal wisselt ({ui:common.dutch} / {ui:common.english}), wordt de tekst opnieuw gegenereerd in die taal en vervallen je bewerkingen.
- **Niet-letterlijke interviews:** heb je bij een interview de woordelijke modus uitgezet, pas die zin dan zelf even aan.
- **Ethische commissie:** zoek je een uitgebreide beschrijving van hoe de app met gegevens omgaat, bekijk dan ook [[privacy-overview]].
:::
