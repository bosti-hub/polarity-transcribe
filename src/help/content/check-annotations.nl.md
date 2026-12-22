---
title: Notaties
category: check
order: 50
summary: Gedrags- en klanknotaties zoals [lacht] of [onverstaanbaar] invoegen, slepen, snel kiezen en aanpassen.
keywords: notaties, labels, tags, lacht, zucht, stilte, onverstaanbaar, slepen, sneltoetsen, taal
related: check-editor, check-doubts, record-languages, export-formats
---

Met notaties tussen vierkante haken leg je vast wat er naast de woorden gebeurt, zoals `[lacht]`, `[zucht]`, `[emotioneel]`, `[stilte]` of `[onverstaanbaar]`.

## Stappen

1. Zet de cursor in de tekst op de plek waar de notatie hoort.
2. Voeg de notatie op één van deze manieren in:
   - Klik op een notatie links in de werkbalk (daar staan de eerste negen) of in het zijpaneel {ui:editor.tags}.
   - Sleep een notatie vanuit de werkbalk of {ui:editor.tags} precies naar de plek in de tekst waar je hem wilt hebben.
   - Druk op {Mod+1} tot {Mod+9} (of {F1} tot {F6}) voor de eerste negen (of zes) notaties in je lijst.
3. Je kunt ook zelf een notatie typen tussen vierkante haken, zoals `[klopt op tafel]`. De editor herkent en markeert die automatisch als notatie.

## De lijst aanpassen en taal van notaties

- **Eigen notatie toevoegen.** Open het zijpaneel {ui:editor.tags}, typ onderaan een woord of korte beschrijving (haakjes zet de app er zelf omheen) en klik op {ui:editor.addTag} of druk op {Enter}.
- **Verwijderen en terugzetten.** Klik naast een notatie op {ui:common.remove} om hem uit de lijst te halen. Heb je standaardnotaties verwijderd, dan verschijnt onderaan {ui:editor.restoreTags}.
- **Taal van notaties.** Standaard volgen de notatieknoppen de taal van de app-interface (`[lacht]`, `[zucht]`, `[emotioneel]`, `[stilte]`, `[onverstaanbaar]` in het Nederlands; `[laughs]`, `[sighs]`, `[emotional]`, `[silence]`, `[inaudible]` in het Engels), ongeacht de spreektaal van het interview. Pas je de lijst zelf aan, dan bewaart de app jouw eigen keuzes.

::: beginner Waarom notaties tussen haken staan
In kwalitatief onderzoek kan een zucht, lach of lange stilte de betekenis van een uitspraak veranderen. Doordat notaties tussen vierkante haken staan, blijven ze duidelijk gescheiden van de gesproken woorden.
:::

::: expert Bijzondere regels voor [onverstaanbaar] en hoorcolleges
- Alle gewone notaties worden *achter* een eventuele selectie gezet, zodat je tekst niet per ongeluk verdwijnt. Alleen `[onverstaanbaar]` (of `[inaudible]`) vervangt de geselecteerde tekst en voegt automatisch de tijd in de opname toe, bijvoorbeeld `[onverstaanbaar 12:31]`. Dat gaat alleen binnen één beurt: een selectie over een sprekerwissel heen weigert de app, omdat de beurten dan zouden samenvoegen.
- Een woord tussen haken dat herkend of geïmporteerd is, of dat met zoeken en vervangen in de plaats van een woord kwam (zoals `[naam 1]`), blijft een woord met zijn plek in de opname. Haken die je zelf typt worden een notatie. In een geïmporteerd transcript geldt dat ook voor bekende notaties zoals `[lacht]` en voor omschrijvingen van meer dan twee woorden.
- Bij een hoorcollege of een niet-woordelijk transcript staan de standaardnotaties eerst verborgen; met {ui:editor.restoreTags} zet je ze zo nodig terug.
- Eigen notaties en verborgen standaardlabels worden per studie bewaard (en voor losse interviews buiten een studie per interview).
:::

::: tip Schone leesversie bij exporteren
Wil je later een vloeiende tekst voor een rapport of deelnemer zonder opvulwoorden en stiltes, kies dan bij het exporteren voor {ui:export.clean}.
:::
