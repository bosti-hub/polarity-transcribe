---
title: Andere talen
category: record
order: 60
summary: Interviews transcriberen in 30 talen, wat minder betrouwbaar betekent, de taal van labels en de automatische taalcontrole.
keywords: talen, andere taal, buitenlands, duits, frans, spaans, minder betrouwbaar, taalcontrole, labels
related: transcribe-options, transcribe-terms, studies-setup, check-annotations
---

Polarity Transcribe kan opnames uitschrijven in **30 talen**. De taal van een interview staat los van de taal van de app ({ui:common.dutch} of {ui:common.english}).

## Stappen

1. Open in {ui:setup.title} stap 2 ({ui:setup.options}), of open {ui:library.studySettings} om de standaardtaal van een hele studie in te stellen.
2. Kies bij {ui:setup.language} voor {ui:common.dutch}, {ui:common.english} of een taal uit het menu {ui:common.otherLanguage}.
3. De app onthoudt de laatst gekozen interviewtaal voor je volgende losse opname.

## Welke talen worden ondersteund?

- **Hoogste nauwkeurigheid (19 talen):** Nederlands, Engels, Duits, Frans, Spaans, Italiaans, Portugees, Pools, Turks, Roemeens, Oekraïens, Russisch, Tsjechisch, Zweeds, Deens, Noors, Fins, Catalaans en Indonesisch.
- **Gemarkeerd als {ui:common.lessReliable} (11 talen):** Bulgaars, Grieks, Hongaars, Slowaaks, Kroatisch, Sloveens, Litouws, Lets, Ests, Vietnamees en Hindi.

::: beginner Wat merk je bij een andere taal?
Je kunt de app gewoon in het Nederlands gebruiken terwijl je een Frans of Spaans interview transcribeert. De eigen labels van de app — zoals `[stilte 3.5s]`, `[onverstaanbaar]` en standaardnamen zoals `Spreker 1` — blijven dan in de taal van de app (Nederlands of Engels).

Nederlands en Engels zijn het best afgesteld: daar herkent de app ook stopwoorden en korte reacties van de luisteraar het best. Voor Duits, Frans, Spaans en Italiaans zijn eveneens stopwoorden en veelvoorkomende korte reacties ingebouwd. Bij de overige talen blijven alleen algemene aarzelingen (`uhm`, `hm`) behouden.
:::

::: warning Wat betekent minder betrouwbaar?
Talen met de aanduiding {ui:common.lessReliable} werken wel, maar het spraakmodel maakt er merkbaar meer fouten in dan in het Nederlands of Engels. Reken op aanzienlijk meer nakijkwerk naast de audio.
:::

::: expert Automatische taalcontrole en ontbrekende talen
- **Automatische taalcontrole:** bij de start van elke nieuwe transcriptie luistert de app naar de eerste spraakfragmenten en vergelijkt ze met alle 30 talen. Stond het interview per ongeluk op een andere taal ingesteld dan wat er wordt gesproken, dan schakelt de app zelf over en meldt ze dat in het paneel {ui:editor.info} van de editor. De taal van de labels blijft daarbij ongewijzigd.
- **Waarom ontbreken sommige talen?** De app ondersteunt voorlopig alleen talen die van links naar rechts worden geschreven met spaties tussen woorden. Talen zonder spaties (zoals Chinees, Japans en Thais) en rechts-naar-linkstalen (zoals Arabisch, Hebreeuws, Perzisch en Urdu) zitten er nog niet in.
- **Spellingcontrole:** de optionele spellingcontrole in de editor gebruikt de woordenboeken die op je besturingssysteem geïnstalleerd zijn.
:::
