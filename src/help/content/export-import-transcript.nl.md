---
title: Een eigen transcript importeren of koppelen
category: export
order: 40
summary: Breng een zelf getypt transcript (.docx, .txt, .md) of een REFI-QDA-project (.qdpx) binnen en koppel desgewenst de opname.
keywords: transcript importeren, gecorrigeerde versie, terugzetten, word, docx, txt, md, synchroniseren, sync, opname koppelen, qdpx, refi-qda, maxqda, atlas.ti, nvivo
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

## Een in Word gecorrigeerde versie terugzetten

Heb je een interview uit de app naar Word geëxporteerd en daar verbeterd? Dan lees je die versie terug in hetzelfde interview, bijvoorbeeld voordat je gaat coderen.

1. Open het interview in de editor, klik rechtsboven op {ui:home.more} en kies {ui:corrected.menu}.
2. Kies het verbeterde bestand (`.docx`, `.txt` of `.md`). De app toont hoeveel beurten hij las en hoeveel van de woorden hij in de huidige tekst terugvond.
3. Klik op {ui:corrected.run}.

De verbeterde tekst is daarna leidend: de woorden krijgen de tijden van de opname, dus meeluisteren blijft werken. De kop van de export (titel, datum, sprekers) wordt overgeslagen, net als beurtnummers en tijdcodes, ook in een export zonder sprekersnamen. Heb je het begin of eind weggeknipt, dan verdwijnt dat deel uit de tekst; de opname blijft heel. Sprekers worden herkend op naam, en anders op wie die woorden zei. Een regel die begint met de naam van een van de sprekers van het interview en een dubbele punt, is een beurt van die spreker, ook als die maar één keer iets zegt of een lange naam heeft. Regels vóór de eerste beurt worden niet ingelezen; de app laat zien welke. Exporteerde je met pseudoniemen, dan worden plaatshouders als `[naam 1]` weer de echte namen in je eigen versie. Een plaatshouder die voor meer dan één naam of gegeven staat (zoals `[datum]` voor elke datum), zoekt de app op dezelfde plek in de huidige tekst op; staat daar niet met zekerheid welke het was, dan blijft de plaatshouder staan en meldt de app hem, zodat je hem zelf vervangt.

De vorige tekst wordt bewaard. Klik op {ui:corrected.undo} in de melding, of later in hetzelfde menu op {ui:corrected.undoMenu}. Coderingen en citaten blijven op hun tijd staan; coderingen op een stuk dat je wegknipte, worden gemeld.

## Een REFI-QDA-project (.qdpx) importeren

1. Kies onder {ui:library.bringIn} voor {ui:qdpxImport.entryShort} (of klik in een studie op {ui:qdpxImport.button}, bovenaan {ui:library.tabCoders} of in {ui:library.tabCodes} onder {ui:codebook.more}).
2. Kies met {ui:qdpxImport.choose} een `.qdpx`-bestand uit ATLAS.ti, MAXQDA, NVivo, QualCoder of deze app.
3. Controleer per tekstdocument de koppeling aan een bestaand interview, of kies {ui:qdpxImport.asNew} of {ui:qdpxImport.skip}. Geef bij andere codeurs aan of je ze apart wilt bewaren (zie [[coding-two-coders]]) en klik op {ui:qdpxImport.run}.

::: beginner Hoe moet mijn transcript eruitzien?
Zet de spreker met een dubbele punt vooraan elke beurt (`I: ...`, `R02: ...`). Ook tijdcodes (`Interviewer [00:01:23]: ...` of `Interviewer: [00:01:23] ...`), f4/MAXQDA-tijden (`#00:01:23-4#`), vetgedrukte Markdown-labels en Word-tabellen met tijd, spreker en tekst worden herkend. Regels boven de eerste beurt gaan naar {ui:interview.notes}. Bij wijzigingen bijhouden in Word wordt verwijderde tekst overgeslagen en telt verplaatste tekst één keer, op de nieuwe plek.
:::

::: expert Synchronisatie en grenzen van .qdpx-import
- **Synchroniseren:** de app transcribeert eerst de opname (dat duurt even lang als normaal) en koppelt daarna jouw woorden aan de woordtijden. Niet herkende woorden krijgen een tijd tussen hun buren; lange ontbrekende stukken (vanaf 30 s en 40 woorden) worden gemeld maar niet aangevuld. Opnieuw transcriberen koppelt opnieuw aan je huidige tekst. Tot het koppelen bewaart de app je getypte tekst apart, zodat de transcriptie hem niet overschrijft; daarna staat hij alleen nog in het transcript, ook als je het interview deelt. Een fragment dat je later schrapt of een naam die je vervangt, blijft dus nergens achter.
- **REFI-QDA (`.qdpx`):** alleen tekstdocumenten worden ingelezen (pdf, audio, video en beeld niet). Codes met dezelfde naam worden samengevoegd; geëxporteerde annotatiecodes zoals `[lacht]` worden overgeslagen. Het teruglezen van `.qdpx` is getest met bestanden uit deze app, nog niet met de hand met NVivo, ATLAS.ti of MAXQDA (zie [[coding-qdpx]]).
:::
