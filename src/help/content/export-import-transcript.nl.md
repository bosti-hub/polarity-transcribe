---
title: Een eigen transcript importeren of koppelen
category: export
order: 40
summary: Breng een zelf getypt transcript (.docx, .txt, .md) of een REFI-QDA-project (.qdpx) binnen en koppel desgewenst de opname.
keywords: transcript importeren, word, docx, txt, md, synchroniseren, sync, opname koppelen, qdpx, refi-qda, maxqda, atlas.ti, nvivo
related: coding-qdpx, coding-two-coders, record-new, export-formats
---

Heb je een interview al zelf uitgetypt, in Word verbeterd of elders gecodeerd? Je haalt het binnen om het in de app te bewerken, pseudonimiseren of coderen — met of zonder opname.

## Stappen: een transcript importeren

1. Klik op {ui:home.new} (of {ui:library.newInterview}) en kies onder {ui:library.bringIn} voor {ui:transcriptImport.entry}.
2. Klik op {ui:transcriptImport.choose} en selecteer een `.docx`-, `.txt`- of `.md`-bestand. De app toont direct de herkende beurten en sprekers.
3. Controleer naam en taal en kies {ui:transcriptImport.withoutAudio} of {ui:transcriptImport.withAudio} (en selecteer dan met {ui:transcriptImport.chooseAudio} de opname).
4. Klik op {ui:transcriptImport.run} (of {ui:transcriptImport.runSync} om door te gaan naar het voorbereidingsscherm).

## Later een opname koppelen

Een transcript zonder opname kun je later alsnog koppelen. Open het in de editor, klik bovenin op {ui:transcriptImport.linkAudio}, kies de opname en start de transcriptie. Je tekst, sprekers, codes, citaten en voortgangsmarkering blijven staan; alleen de woordtijden komen uit de opname.

## Een REFI-QDA-project (.qdpx) importeren

1. Kies onder {ui:library.bringIn} voor {ui:qdpxImport.entryShort} (of klik in een studie op {ui:qdpxImport.button} onder {ui:library.tabCodes} of {ui:library.tabCoders}).
2. Kies met {ui:qdpxImport.choose} een `.qdpx`-bestand uit ATLAS.ti, MAXQDA, NVivo, QualCoder of deze app.
3. Controleer per tekstdocument de koppeling aan een bestaand interview, of kies {ui:qdpxImport.asNew} of {ui:qdpxImport.skip}. Geef bij andere codeurs aan of je ze apart wilt bewaren (zie [[coding-two-coders]]) en klik op {ui:qdpxImport.run}.

::: beginner Hoe moet mijn transcript eruitzien?
Zet de spreker met een dubbele punt vooraan elke beurt (`I: ...`, `R02: ...`). Ook tijdcodes (`Interviewer [00:01:23]: ...`), f4/MAXQDA-tijden (`#00:01:23-4#`), vetgedrukte Markdown-labels en Word-tabellen met tijd, spreker en tekst worden herkend. Regels boven de eerste beurt gaan naar {ui:interview.notes}. Bij wijzigingen bijhouden in Word wordt verwijderde tekst overgeslagen.
:::

::: expert Synchronisatie en grenzen van .qdpx-import
- **Synchroniseren:** de app transcribeert eerst de opname (dat duurt even lang als normaal) en koppelt daarna jouw woorden aan de woordtijden. Niet herkende woorden krijgen een tijd tussen hun buren; lange ontbrekende stukken (vanaf 30 s en 40 woorden) worden gemeld maar niet aangevuld. Opnieuw transcriberen koppelt opnieuw aan je huidige tekst.
- **REFI-QDA (`.qdpx`):** alleen tekstdocumenten worden ingelezen (pdf, audio, video en beeld niet). Codes met dezelfde naam worden samengevoegd; geëxporteerde annotatiecodes zoals `[lacht]` worden overgeslagen. Het teruglezen van `.qdpx` is getest met bestanden uit deze app, nog niet met de hand met NVivo, ATLAS.ti of MAXQDA (zie [[coding-qdpx]]).
:::
