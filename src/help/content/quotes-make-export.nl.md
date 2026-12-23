---
title: Citaten maken en exporteren
category: quotes
order: 10
summary: Passages uit interviews bewaren met spreker en tijd, bundelen per studie en exporteren als tekst of audiofragment.
keywords: citaten, quotes, Mod+U, exporteren, audiofragmenten, stem vervormen, onherkenbaar, TV-stem, neutrale stem, fluisterstem, wegpiepen
related: check-editor, privacy-pseudonyms, privacy-overview, export-study
---

Tijdens het nakijken kun je sterke passages direct vastleggen als citaat. De app bewaart de spreker en het tijdstip mee, zodat je citaten later makkelijk terugluistert en exporteert voor je verslag of presentatie.

## Stappen

1. Selecteer in de editor de tekst die je wilt bewaren (de app breidt een halve selectie zelf uit tot hele woorden).
2. Druk op {Mod+U}, klik op {ui:quotes.add} in de werkbalk, of open rechts het paneel {ui:quotes.title} en klik daar op {ui:quotes.add}.
3. Voeg in het paneel {ui:quotes.title} bij elk citaat desgewenst een {ui:quotes.note} of thema toe. Klik op de spreker en tijd onder een citaat om het fragment terug te luisteren.
4. Om te exporteren klik je in het paneel {ui:quotes.title} op de exportknop (of open je {ui:editor.export} en kies je het tabblad voor citaten). Voor alle citaten van een hele studie tegelijk open je in de studie het tabblad {ui:library.tabQuotes} of kies je {ui:studyExport.title}.
5. Kies het tekstformaat ({ui:export.docx}, {ui:export.csv}, {ui:export.txt} of {ui:export.md}), stel eventueel {ui:quoteExport.numbered} en audio-opties in, en klik op {ui:quoteExport.export}.

## Audiofragmenten en de stem vervormen

Zet je {ui:quoteExport.audio} aan, dan knipt de app per citaat een los geluidsbestand (`MP3`, `M4A (AAC)` of `WAV`) met hetzelfde nummer (`C01`, `C02`, …) in één nieuwe map naast je tekstbestand.

- **{ui:quoteExport.margin}.** Kies 0, 0,5, 1 of 2 seconden extra geluid voor en na het citaat.
- **{ui:quoteExport.voice}.** Kies een van de vier stemmen en klik op {ui:quoteExport.listen} om je eerste citaat zo te horen:
  - {ui:quoteExport.voiceOriginal}: de opname zoals hij is.
  - {ui:quoteExport.voiceTv}: de opname zelf, hoger of lager gemaakt, zoals op televisie. Verreweg het best te verstaan. Met {ui:quoteExport.tvAuto} gaat een lage stem omhoog en een hoge omlaag; je kunt ook zelf {ui:quoteExport.tvLow} of {ui:quoteExport.tvHigh} kiezen. Wie er moeite voor doet, kan de stem terugdraaien.
  - {ui:quoteExport.voiceNeutral}: één verzonnen stem voor iedereen. De echte toonhoogte en intonatie zitten niet in het bestand en zijn niet terug te halen. Alleen bruikbaar bij heldere opnames, dicht op de microfoon.
  - {ui:quoteExport.voiceWhisper}: een fluisterstem, opgebouwd uit ruis. Net zo onomkeerbaar en het minst herkenbaar, maar ook alleen voor heldere opnames.
- **Pseudoniemen.** Heb je pseudonimiseringsregels, dan staan {ui:quoteExport.pseudonymiseText} en {ui:quoteExport.bleep} standaard aan; de tweede zet een korte piep over elke naam op je lijst. Een naam die je zelf hebt getypt over verkeerd verstane woorden, of waar niets werd herkend, heeft geen eigen tijd: de piep dekt dan het gat tot de woorden eromheen.

::: beginner Citaten versus codes
Citaten zijn bedoeld om snel mooie voorbeeldzinnen voor je verslag of presentatie te verzamelen. Wil je systematisch thema's toekennen en analyseren over meerdere interviews, gebruik dan liever het paneel {ui:coding.title} (zie [[coding-in-editor]]).
:::

::: expert Details van de citaatexport
- **Zo werken de stemmen.** De tv-stem is de opname zelf, verschoven. Voor de neutrale stem en de fluisterstem haalt de app spraak uit elkaar in toonhoogte, klank en adem en bouwt daarmee een nieuwe stem. Daarbij gaat de toonhoogte niet mee, wordt uit de klank gehaald wat met de toonhoogte meebeweegt, en krijgt elke spreker dezelfde gemiddelde klankkleur en een andere mondvorm. Alleen bij heel hoge stemmen, zoals van kinderen, is van de melodie nog een zweem te raden. Hoe hard iemand praat blijft wel hoorbaar. Hoorden twee microfoons hetzelfde gesprek, dan zet de app ze voor elk citaat eerst precies gelijk; dat maakt ook de originele stem duidelijker. Gelijkmatige ruis wordt zachter, maar andere geluiden en stemmen op de achtergrond blijven hoorbaar. Elk fragment krijgt eigen, willekeurige verschuivingen, die nergens worden bewaard. Praten er een lage en een hoge stem in één fragment, dan blijven ze van elkaar te onderscheiden.
- Als je {ui:quoteExport.audio} inschakelt, staat {ui:quoteExport.numbered} altijd aan zodat elk geluidsbestand exact overeenkomt met het nummer in de tekstlijst.
- Bij een citaat uit een geïmporteerd transcript zonder opname wordt geen geluidsbestand gemaakt.
- In een studie worden citaten gesorteerd op deelnemer, interviewdatum en tijd; elk citaat krijgt de code mee van de deelnemer die het zei: de code van de spreker als sprekers naar hun code heten, anders die van de enige deelnemer van het interview. Een citaat van de interviewer krijgt het label van de interviewer, en in een groepsgesprek waarin de sprekers niet naar hun code heten de codes van alle deelnemers. Buiten een studie krijgt het de sprekernaam mee.
:::

::: privacy Luister audiofragmenten altijd zelf na
Zelfs met {ui:quoteExport.voiceNeutral} of {ui:quoteExport.voiceWhisper} en {ui:quoteExport.bleep} blijven uitgesproken details die niet op je pseudoniemenlijst staan gewoon hoorbaar. "Niet terug te draaien" is ook niet hetzelfde als "niet te herkennen": wie de spreker kent, kan die herkennen aan woordkeuze, accent en tempo. Ook software die stemmen vergelijkt en een andere opname van de spreker heeft, kan een match vinden, bij de neutrale stem vaak en bij de fluisterstem minder. Moet je de spreker zo goed mogelijk beschermen, kies dan {ui:quoteExport.voiceWhisper}, of deel alleen de tekst. Luister elk fragment na voordat je het deelt, en deel alleen audio als je ethische toestemming dat toelaat.
:::
