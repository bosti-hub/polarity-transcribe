---
title: Codeerwerk uitwisselen (QDPX)
category: coding
order: 70
summary: Codeboeken en gecodeerde fragmenten uitwisselen met ATLAS.ti, MAXQDA, NVivo, QualCoder of een medecodeur via REFI-QDA (.qdpx).
keywords: QDPX, QDC, REFI-QDA, ATLAS.ti, MAXQDA, NVivo, QualCoder, uitwisselen, importeren, exporteren, subcodes, codeboek, import project, import codebook
related: coding-two-coders, coding-codebook, export-study, export-formats
---

REFI-QDA (`.qdpx`) is een open uitwisselingsformaat voor kwalitatief onderzoek. Je neemt er je codeboek en gecodeerde fragmenten mee naar ATLAS.ti, MAXQDA, NVivo of QualCoder, haalt werk uit die programma's terug, of wisselt codeerwerk uit met een tweede codeur.

## Stappen

### Exporteren

1. Open je studie en ga naar {ui:library.tabCodes}, {ui:library.tabAnalysis} of {ui:library.tabCoders}.
2. Klik op {ui:studyCoding.exportWork} (in {ui:library.tabCodes} onder {ui:codebook.more}). Laat in {ui:library.tabAnalysis} en {ui:library.tabCoders} {ui:export.anonymize} aan (standaard aan zodra je regels hebt); vanuit {ui:library.tabCodes} is het bestand dan altijd gepseudonimiseerd.
   Dat kan ook voordat er iets gecodeerd is: dan gaan het codeboek en de interviews mee, zodat een medecodeur met hetzelfde codeboek kan beginnen.
3. Sla het `.qdpx`-bestand op. Je kunt `.qdpx` ook meenemen via {ui:studyExport.title} met {ui:studyExport.qdpx} aan ([[export-study]]).
4. Alleen het codeboek nodig? Kies in {ui:library.tabCodes} onder {ui:codebook.more} {ui:codebookExport.button} en dan {ui:codebookExport.qdc}. Dat bestand bevat de codes, subcodes, beschrijvingen en memo's, zonder interviews.

### In ATLAS.ti, MAXQDA of NVivo openen

- **Een `.qdpx`** wordt daar een **nieuw project**. In ATLAS.ti kies je op het startscherm **Import Project** (of, met een project open, **File → New → Import Project**). Binnen een open project biedt ATLAS.ti onder Import & Export alleen codeboeken aan.
- **Een `.qdc`** lees je in een project dat al open is, in ATLAS.ti via **Import & Export → Import Codebook**. Zo kun je in ATLAS.ti met je codeboek verder coderen.
- In MAXQDA en NVivo staan beide bij het importeren; de precieze plek verschilt per versie.
- ATLAS.ti kent geen documentvariabelen: van deelnemer, datum en interviewer maakt het **documentgroepen** zoals `Deelnemer::P01`. Daarmee kun je in ATLAS.ti filteren, bijvoorbeeld op alle interviews van één interviewer.

### Importeren

1. Klik in je studie op {ui:qdpxImport.button} (bovenaan {ui:library.tabAnalysis} of {ui:library.tabCoders}, of in {ui:library.tabCodes} onder {ui:codebook.more}), of kies via {ui:home.new} onder {ui:library.bringIn} voor {ui:qdpxImport.entryShort}.
2. Klik op {ui:qdpxImport.choose} en open het `.qdpx`-bestand. Met een `.qdc` haal je alleen een codeboek binnen, bijvoorbeeld van je begeleider of een medestudent: de codes komen in je studie en je bent meteen klaar.
3. Staan er andere codeurs in, laat dan het vinkje aan om ze apart te houden voor {ui:library.tabCoders} ([[coding-two-coders]]).
4. Controleer bij welk interview elk document hoort (de app herkent bestaande interviews op naam of tekst, ook na pseudonimiseren of een leesversie). Kies anders {ui:qdpxImport.asNew} of {ui:qdpxImport.skip}.
5. Klik op {ui:qdpxImport.run}. De app slaat passages over als minder dan de helft van de woorden terugkomt of als de gevonden woorden te ver uiteen liggen. Ook bij één woord is een overeenkomst nodig. Bekijk het aantal overgeslagen passages en controleer de plaatsing bij gewijzigde teksten.

::: beginner Wat gaat er mee?
- **Export:** getranscribeerde interviews als platte tekst, het codeboek (namen, beschrijvingen, kleuren, subcodes, codememo's), gecodeerde fragmenten met memo's en codeurnamen, deelnemers met kenmerken, interviewgegevens (deelnemer, datum, interviewer, notities), labels en de notities van de studie. Notaties zoals `[lacht]` staan in de tekst, maar worden geen codes.
- **Import:** het codeboek en gecodeerde fragmenten op tekstdocumenten met memo en codeurnaam. Een code die deze app exporteerde, herkent ze aan zijn eigen id, ook als de naam gepseudonimiseerd of sindsdien veranderd is; andere codes aan hun naam (gelijke namen worden samengevoegd). Een nieuwe code houdt de id uit het bestand, zodat de volgende uitwisseling hem ook herkent. Notatiecodes zoals `[lacht]` uit een export van een oudere versie van deze app worden overgeslagen.
:::

::: expert Subcodes, audio en grenzen
- **Subcodes:** deze app heeft één laag subcodes. Diepere lagen uit andere programma's (`A > B > C`) komen onder hoofdcode `A` als `B / C`.
- **Geen audio in QDPX:** wil je in MAXQDA, ATLAS.ti of NVivo gekoppelde audio houden, exporteer dan Word met tijdstempels ([[export-formats]]).
- **Overgeslagen:** niet-tekstbronnen (pdf, audio, video, afbeeldingen) en projectmemo's buiten fragmentbeschrijvingen worden niet geïmporteerd. Buiten een studie maakt importeren een nieuwe studie aan met interviews zonder opname (bij een `.qdc` alleen het codeboek).
:::
