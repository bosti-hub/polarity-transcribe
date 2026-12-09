---
title: Codeerwerk uitwisselen (QDPX)
category: coding
order: 70
summary: Codeboeken en gecodeerde fragmenten uitwisselen met ATLAS.ti, MAXQDA, NVivo, QualCoder of een medecodeur via REFI-QDA (.qdpx).
keywords: QDPX, REFI-QDA, ATLAS.ti, MAXQDA, NVivo, QualCoder, uitwisselen, importeren, exporteren, subcodes, codeboek
related: coding-two-coders, coding-codebook, export-study, export-formats
---

REFI-QDA (`.qdpx`) is een open uitwisselingsformaat voor kwalitatief onderzoek. Je neemt er je codeboek en gecodeerde fragmenten mee naar ATLAS.ti, MAXQDA, NVivo of QualCoder, haalt werk uit die programma's terug, of wisselt codeerwerk uit met een tweede codeur.

## Stappen

### Exporteren

1. Open je studie en ga naar {ui:library.tabCodes}, {ui:library.tabAnalysis} of {ui:library.tabCoders}.
2. Laat {ui:export.anonymize} aan (standaard aan zodra je regels hebt) en klik op {ui:studyCoding.exportWork}.
   Dat kan ook voordat er iets gecodeerd is: dan gaan het codeboek en de interviews mee, zodat een medecodeur met hetzelfde codeboek kan beginnen.
3. Sla het `.qdpx`-bestand op. Je kunt `.qdpx` ook meenemen via {ui:studyExport.title} met {ui:studyExport.qdpx} aan ([[export-study]]).

### Importeren

1. Klik in je studie op {ui:qdpxImport.button} (of kies via {ui:home.new} onder {ui:library.bringIn} voor {ui:qdpxImport.entryShort}).
2. Klik op {ui:qdpxImport.choose} en open het `.qdpx`-bestand.
3. Staan er andere codeurs in, laat dan het vinkje aan om ze apart te houden voor {ui:library.tabCoders} ([[coding-two-coders]]).
4. Controleer bij welk interview elk document hoort (de app herkent bestaande interviews op naam of tekst, ook na pseudonimiseren of een leesversie). Kies anders {ui:qdpxImport.asNew} of {ui:qdpxImport.skip}.
5. Klik op {ui:qdpxImport.run}.

::: beginner Wat gaat er mee?
- **Export:** getranscribeerde interviews als platte tekst, het codeboek (namen, beschrijvingen, kleuren, subcodes, codememo's), gecodeerde fragmenten met memo's en codeurnamen, deelnemers met kenmerken, interviewgegevens, labels en notaties zoals `[lacht]`.
- **Import:** het codeboek (gelijke namen worden samengevoegd) en gecodeerde fragmenten op tekstdocumenten met memo en codeurnaam. Geëxporteerde notatiecodes zoals `[lacht]` worden overgeslagen.
:::

::: expert Subcodes, audio en grenzen
- **Subcodes:** deze app heeft één laag subcodes. Diepere lagen uit andere programma's (`A > B > C`) komen onder hoofdcode `A` als `B / C`.
- **Geen audio in QDPX:** wil je in MAXQDA, ATLAS.ti of NVivo gekoppelde audio houden, exporteer dan Word met tijdstempels ([[export-formats]]).
- **Overgeslagen:** niet-tekstbronnen (pdf, audio, video, afbeeldingen), losse `.qdc`-codeboeken en projectmemo's buiten fragmentbeschrijvingen worden niet geïmporteerd. Buiten een studie maakt importeren een nieuwe studie aan met interviews zonder opname.
:::
