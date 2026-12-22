---
title: Twee microfoons of telefoons
category: record
order: 30
summary: Twee opnames of een stereo-opname met één spreker per kanaal combineren voor een veel betrouwbaardere sprekerherkenning.
keywords: twee microfoons, twee telefoons, split stereo, uitlijnen, synchroniseren, overlap, overspraak, opstelling
related: record-import, record-online, transcribe-options, check-speakers
---

Als elke spreker dicht bij een eigen microfoon zit (bijvoorbeeld twee telefoons op tafel of een set draadloze dasspeldmicrofoons), weet de app veel zekerder wie wat zegt dan bij één opname.

## Stappen

1. **Voeg beide opnames toe aan één interview.**
   - **Twee losse bestanden:** sleep beide bestanden tegelijk op het startscherm en kies {ui:library.twoFilesSame}. Of open eerst één opname en klik in {ui:setup.title} op {ui:setup.addSecond}.
   - **Eén gesplitst stereobestand** (links spreker 1, rechts spreker 2): importeer dat ene bestand. Onder {ui:setup.stereoTitle} ziet de app meestal vanzelf of het {ui:setup.stereoAsTwo} of {ui:setup.stereoAsOne} (zoals een safety track) is; je kunt dat handmatig omzetten.
2. **Controleer de uitlijning.** Bij twee losse bestanden lijnt de app ze onder {ui:setup.trimTitle} automatisch op elkaar uit. Met {ui:setup.linkTracks} aan verschuiven begin en einde voor beide opnames samen. Met {ui:setup.mute} luister je per spoor mee.
3. **Lukt automatisch uitlijnen niet?** Dan meldt de app dat en zet je begin en einde per opname met de hand gelijk.
4. Klik op {ui:setup.toOptions} en start de transcriptie.

::: beginner Moeten beide telefoons tegelijk op opnemen?
Nee. Je mag de ene telefoon rustig een halve minuut eerder aanzetten dan de andere. De app zoekt het exacte tijdsverschil vanzelf op en compenseert tijdens het transcriberen ook kleine snelheidsverschillen tussen de klokken van beide apparaten.

**Zo leg je ze goed neer:**
- Leg elke telefoon ongeveer 20 tot 50 cm voor een eigen spreker, of bevestig een dasspeldmicrofoon op de kraag.
- Kies een rustige ruimte zonder galm of rinkelende kopjes.
- Doe eerst een korte testopname van tien seconden.
:::

::: tip Zet telefoons op vliegtuigstand
Zo voorkom je dat een binnenkomend telefoontje of melding de opname onderbreekt of een harde piep op het spoor zet.
:::

::: expert Overspraak, overlap en grenzen
- **Elke spreker bij eigen microfoon:** de app filtert woorden weg die een microfoon alleen van de ander opving (tot op één woord) en markeert tegelijk spreken als `[door elkaar]`.
- **Beide microfoons horen iedereen even hard** (bijvoorbeeld twee telefoons dicht bij elkaar op tafel): de app onderscheidt sprekers dan op basis van waar het geluid het eerst aankomt, en meldt dat in de editor.
- **Eenzijdig stuk:** wat alleen op de eerste opname staat, wordt aan spreker 1 toegewezen. Wat alleen op de tweede opname staat (de eerste begon later of stopte eerder), wordt niet getranscribeerd: open dan de langste opname als eerste en voeg de andere toe met {ui:setup.addSecond}. De app waarschuwt als de tweede opname minstens een minuut langer is.
- **Controle in de editor:** in het paneel {ui:editor.info} zie je het synchronisatieverschil, de klokafwijking (ppm) en het scheidingsverschil in dB. Bij het afspelen kies je per spoor of {ui:editor.listenBoth}.
:::
