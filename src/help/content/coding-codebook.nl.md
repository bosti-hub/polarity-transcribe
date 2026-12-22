---
title: Het codeboek van een studie
category: coding
order: 30
summary: Alle codes van een studie op één plek beheren: namen, beschrijvingen, kleuren, subcodes en memo's.
keywords: codeboek, codes, logboek, verplaatsen, herindelen, werkwijze, audit trail, methodeverantwoording, samenvoegen, samenstellen, gezamenlijk codeboek, taalmodel, template analysis, merge, lumping, beschrijving, subcode, hoofdcode, kleur, memo, exporteren, word, docx, markdown, overzicht, resultaten schrijven, scriptie, artikel, verwijderen, alle codes verwijderen, opnieuw beginnen, studie
related: coding-what-is, coding-in-editor, coding-analysis, coding-qdpx
---

Alle interviews in een studie delen hetzelfde codeboek. In het tabblad {ui:library.tabCodes} van je studie beheer je dat codeboek op één overzichtelijke plek, zodat elke code in elk interview precies hetzelfde betekent.

## Stappen

Links staat het codeboek als boom: elke hoofdcode met zijn subcodes eronder, één regel per code, met rechts hoe vaak de code gebruikt is. Een oranje uitroepteken betekent dat de code nog geen beschrijving heeft. Rechts zie je de code die je aanklikt, om te bewerken.

1. Klik in de zijbalk op je studie en open het tabblad {ui:library.tabCodes}.
2. Typ onder de boom een naam in en klik op {ui:coding.add} voor een nieuwe hoofdcode. Een subcode maak je rechts, onderaan bij een hoofdcode.
3. Klik een code aan en vul rechts de **beschrijving** in (wanneer gebruik je deze code, en wanneer niet?) en desgewenst een **memo** met je gedachten tijdens het analyseren. Wijzigingen worden bewaard zodra je het veld verlaat.
4. Kies bij een hoofdcode een kleur; subcodes krijgen een tint van die kleur.
5. Kies bij {ui:coding.under} een hoofdcode om van een code een subcode te maken, of {ui:coding.mainCode} om er een hoofdcode van te maken. Een naam staat op elke plek maar één keer: een code hernoemen of verplaatsen naar waar al een code met die naam staat, weigert de app, zodat het antwoord van een taalmodel altijd één code betekent.
6. **Meer codes tegelijk.** Vink codes aan in de boom. Rechts kun je ze dan samen {ui:codebook.move} naar een andere hoofdcode, of samenvoegen met {ui:merge.open}. Kies welke code blijft (standaard de meest gebruikte) en geef haar eventueel een nieuwe naam. Samenvoegen kan ook in de editor: open een code in het paneel {ui:coding.title} en kies {ui:merge.with}. Zie hieronder wat er precies gebeurt.
7. Lange lijst? Zoek bovenaan de boom op naam, of toon alleen de codes {ui:codebook.undescribed} of {ui:codebook.unused}.
8. Klik op het prullenbakje ({ui:coding.remove}) en bevestig om een code te verwijderen. Hij verdwijnt uit de hele studie: zijn gecodeerde fragmenten en de wachtende voorstellen van het taalmodel ervoor verdwijnen uit elk interview. Vergist? Klik op {ui:merge.undo} in de melding die volgt.
9. Onder {ui:codebook.more} staan exporteren, importeren en {ui:studyCoding.clear}. Met dat laatste begin je het coderen van de hele studie opnieuw, bijvoorbeeld voordat je codeerwerk van iemand anders importeert. Je bevestigt twee keer, en kunt eerst het werk exporteren met {ui:studyCoding.clearExport}. Het codeboek, alle coderingen en de wachtende voorstellen van een taalmodel verdwijnen; transcripten, citaten en de logboeken blijven. Vergist? Klik meteen op {ui:merge.undo} in de melding die volgt; daarna kan het niet meer.

10. Schrijf je je resultaten, kies dan onder {ui:codebook.more} {ui:codebookExport.button}. Je krijgt een Word- of Markdown-bestand met eerst een overzicht van alle hoofdcodes met hun subcodes, en daarna per code de beschrijving, de memo en hoe vaak de code gebruikt is. Kies bij {ui:codebookExport.passages} of er {ui:codebookExport.none}, een paar voorbeelden (uit zoveel mogelijk verschillende deelnemers) of {ui:codebookExport.all} gecodeerde fragmenten bij komen. Het bestand is standaard gepseudonimiseerd. Met {ui:codebookExport.qdc} krijg je het codeboek zonder fragmenten voor ATLAS.ti, MAXQDA of NVivo ([[coding-qdpx]]).

## Codes samenvoegen

Na open of ruim coderen heb je vaak meer codes dan je nodig hebt: verschillende namen voor hetzelfde idee, of kleine codes die samen één thema vormen. Samenvoegen maakt er één code van.

- Alle fragmenten van de samengevoegde codes krijgen de code die blijft, in alle interviews van de studie; wachtende voorstellen van een taalmodel ook. Overlappen twee fragmenten van dezelfde codeur daarna, dan worden ze één fragment, zodat de tellingen in de matrix kloppen.
- Er gaat niets verloren: de beschrijvingen en memo's van de samengevoegde codes komen onder die van de code die blijft, met hun naam ervoor. In de memo komt een regel met wat er samengevoegd is en wanneer, voor je methodeverantwoording. Memo's bij fragmenten blijven.
- Subcodes van een samengevoegde hoofdcode komen onder de code die blijft (of onder haar hoofdcode, als die code zelf een subcode is). Heeft een subcode daar al dezelfde naam, dan krijgt de verhuisde de naam van haar oude hoofdcode erachter, zoals `Stress (Thuis)`; voeg ze daarna samen als ze hetzelfde betekenen.
- Vergist? Klik in de melding die volgt op {ui:merge.undo}. Die melding blijft tien seconden staan.

## Eén codeboek voor de hele studie

Codeer je de interviews na elkaar, dan bepaalt het eerste interview het codeboek: zijn thema's, en soms de houding in de namen ("Afkeuring partnergebruik" bij iemand die het juist prima vindt). Kom daarom na een paar interviews terug op je codes.

Heeft je studie twee of meer getranscribeerde interviews, dan staat bovenaan het codeboek de kaart **{ui:guide.title}**. Die ziet zelf hoe ver je bent, vinkt af wat klaar is en geeft bij de meeste stappen een knop. Je kunt de kaart inklappen, of verbergen als je anders werkt (terughalen kan onder {ui:codebook.more}). Standaard codeer je zelf, en dan zijn dit de stappen:

1. **{ui:guide.h1}.** Begin met twee of meer interviews die van elkaar verschillen. Dubbele codes zijn in deze fase prima.
2. **{ui:guide.h2}.** Voeg codes samen die hetzelfde betekenen (zie hierboven) en zet verwante codes onder een hoofdcode.
3. **{ui:guide.h3}.** Schrijf op wanneer de code geldt en wanneer niet. {ui:codebook.undescribed} in de boom toont wat nog ontbreekt.
4. **{ui:guide.h4}.** Codeer de andere interviews en loop daarna de eerste nog eens na op codes die er later bij kwamen. Met [[studies-search]] gaat dat snel.

**Met een taalmodel.** Staat {ui:modelUse.setting} aan voor deze studie ([[coding-llm]]), dan kun je met {ui:build.button} één codeboek voor alle interviews laten voorstellen. De kaart toont dan deze stappen:

1. **Eerst open coderen.** Codeer elk interview, of een gevarieerde selectie, met een taalmodel en kies daarbij {ui:model.codebookFresh} bij {ui:model.codebookUse} ([[coding-llm]]). De knop op de kaart opent het interview met die keuze al gemaakt. Elk interview laat dan zijn eigen thema's zien. Dubbele codes zijn in deze fase prima.
2. **Samenstellen.** Kies {ui:build.button} en klik op {ui:build.copy}. Het model krijgt geen transcripttekst: alleen de codes met hun beschrijving, hoe vaak elk interview ze gebruikt en per code hoogstens drie memo's bij fragmenten (redenen van het model, maar ook wat je er zelf bij schreef), gepseudonimiseerd. Het stelt een codeboek voor met neutrale namen en een beschrijving (wanneer wel, wanneer niet) bij elke code, en zegt per bestaande code waarin die opgaat. Plak het antwoord terug; de app gaat dan vanzelf naar {ui:build.step3}.

   **Controleren.** Bovenaan zie je in een paar regels of het antwoord compleet is: hoeveel codes en thema's, of elke bestaande code een plek heeft, of elke code een beschrijving heeft, en welke regels de app niet kon lezen. Heeft geen enkele code een beschrijving, dan past de app het pas toe als je dat bewust aanvinkt. Daaronder het nieuwe codeboek, met bij elke code uit welke codes hij ontstaat en hoe vaak die gebruikt zijn. Codes die het model niet plaatste en die wel gebruikt zijn, blijven zoals ze zijn; heet er een zoals een nieuwe code, dan gaat hij daarin op, en een subcode gaat mee met zijn hoofdcode (met de naam van de oude hoofdcode erachter als zijn naam daar al bestaat). Klik op {ui:build.apply}: de app voegt de codes samen en hernoemt ze in alle interviews, net als bij samenvoegen hierboven. Vergist? {ui:merge.undo} in de melding zet alles terug.
3. **Nalopen.** Lees de namen en beschrijvingen na en pas aan wat niet klopt. {ui:codebook.undescribed} in de boom toont wat nog een beschrijving nodig heeft. Plak je een antwoord dat al is toegepast nog eens in {ui:build.button}, dan herkent de app dat en neemt hij er alleen de beschrijvingen uit over.
4. **Opnieuw coderen met het codeboek.** Codeer daarna elk interview opnieuw met het nieuwe codeboek: kies {ui:model.codebookFixed} en {ui:model.modeAll}. Zo codeert het model het hele interview met de definitieve codes en beschrijvingen, zoals iemand die met de hand codeert alles opnieuw doorloopt als het codeboek vaststaat. De kaart toont per interview of dat gebeurd is. (Met {ui:model.modeOpen} vul je alleen aan wat nog open ligt; dan blijft de open codering staan en is stap 5 niet nodig.)

   Het codeboek ligt dan vast, en dat staat ook in de opdracht: het model bedenkt alleen een nieuwe code als een wezenlijk deel van het interview nergens bij past, hoogstens een of twee per deel, en twijfelt het tussen een bestaande code en een nieuwe, dan kiest het de bestaande met Twijfel: in de reden. Een paar nieuwe codes horen bij coderen; een code in iets proppen waar hij niet past is erger. Maar wie met de hand codeert, kijkt dan terug naar de interviews die al klaar waren. Daarom toont de kaart een code die erbij kwam nadat een interview met het codeboek gecodeerd was, en die een ander interview wel gebruikt. Per interview kies je:
   - **{ui:guide.s4Merge}** met een bestaande code. Lijkt de nieuwe code op een code die er al was, dan is dit meestal de beste keus: dat interview kon die code al krijgen.
   - **{ui:guide.s4Checked}**: je hebt het interview zelf op deze code nagelezen (met [[studies-search]] gaat dat snel).
   - **{ui:guide.s4Leave}**: je loopt het bewust niet na.

   Beide laatste komen in het logboek van het codeboek, voor je methodeverantwoording; {ui:merge.undo} in de melding haalt het weer weg.
5. **De eerdere codering vervangen.** Is de ronde met het codeboek af (alle delen ingelezen, alle voorstellen beslist), dan biedt de kaart per interview {ui:guide.s5Do} aan. De app laat eerst zien hoeveel coderingen van eerdere modelrondes (open coderen, aanvullen) weggaan en hoeveel van de ronde met het codeboek blijven. Wat je zelf codeerde, aanpaste of behield, blijft altijd staan, en het codeboek verandert niet. {ui:merge.undo} in de melding zet het terug. Daarna telt in de analyse alleen nog de codering met het definitieve codeboek, en staat in de interviewlijst {ui:codingStage.codebook} ([[check-progress]]). Heb je de ronde met het codeboek zelf ongedaan gemaakt, dan biedt de kaart het vervangen niet aan.

Modellen antwoorden niet altijd in precies de gevraagde vorm. De app leest ook een antwoord met eigen nummers voor de codes (N01, 1.1), een tabel (ook gekopieerd uit een chat), een lijst met ingesprongen subcodes, en toewijzingen als "C01 → naam" of met de oude naam ervoor.

De nummers C01… in een antwoord betekenen de codes zoals ze in het pakket stonden. Daarom heeft elk pakket een kenmerk (`Kenmerk: CB-7F3A2C`) dat het model bovenaan zijn antwoord herhaalt, en onthoudt de app welke code welk nummer had. Verplaats of verwijder je intussen een code, dan leest de app het antwoord toch met de nummering van zijn eigen pakket. Een antwoord dat bij een onbekend pakket hoort, nummers noemt die het pakket niet had, nummers heeft die niet bij de namen passen, of al eerder is toegepast, voert de app niet uit: anders komen coderingen onder een verkeerde code. Kopieer dan een nieuw pakket en vraag het model opnieuw.

Klik je een code aan, dan zie je rechts onder de naam in hoeveel fragmenten en hoeveel interviews die code gebruikt is (alle codeurs samen).

## Het logboek

Met {ui:codebookLog.button} zie je elke wijziging aan het codeboek, met datum en tijd: codes toegevoegd, hernoemd, verplaatst, samengevoegd of verwijderd, nieuwe beschrijvingen, een codeboek samengesteld met een taalmodel (met het pakket en het antwoord erbij), importeren, interviews nagelopen (of bewust niet) op een code die er later bij kwam, en ongedaan maken. Zo kun je in je methodeverantwoording laten zien hoe het codeboek ontstond. Met {ui:codebookLog.save} krijg je het als tekstbestand, gepseudonimiseerd zoals de export van het codeboek, tenzij je {ui:export.anonymize} uitzet. Het logboek begint bij je eerste code.

::: beginner Waarom een beschrijving belangrijk is
Een korte beschrijving voorkomt dat een code tijdens het lezen langzaam van betekenis verandert. Schrijf in één of twee zinnen op wanneer de code wél geldt en wanneer niet. Die beschrijving gaat ook automatisch mee als je hulp vraagt aan een taalmodel ([[coding-llm]]) en is onmisbaar als je met een tweede codeur werkt ([[coding-two-coders]]).
:::

::: expert Waar deze werkwijze vandaan komt
Eerst open coderen op een deel van de interviews, dan een codeboek samenstellen en dat op alle interviews toepassen en bijstellen: zo werken *template analysis* (King) en *codebook thematic analysis*. Het verschil met hier coderen na elkaar is dat het codeboek uit alle interviews tegelijk ontstaat. In de memo van elke code staat waaruit en wanneer hij is samengesteld, en met welk model, voor je methodeverantwoording.
:::

::: expert Regels en grenzen van het codeboek
- **Eén laag subcodes.** Een code kan een hoofdcode zijn of een subcode onder een hoofdcode. Een hoofdcode die zelf al subcodes heeft, kun je daarom niet onder een andere code hangen.
- **Een hoofdcode verwijderen.** Verwijder je een hoofdcode met subcodes, dan blijven de subcodes bestaan als zelfstandige hoofdcodes. Een subcode met de naam van een bestaande hoofdcode krijgt de naam van de verwijderde code erachter, zoals `Werk (Emoties)`. De coderingen van de verwijderde code zelf verdwijnen.
- **Eén naam per plek.** Twee hoofdcodes, of twee subcodes van dezelfde hoofdcode, kunnen niet dezelfde naam hebben: een nieuwe naam, een verplaatsing of de nieuwe naam bij samenvoegen die al bestaat, weigert de app. Dezelfde naam onder twee verschillende hoofdcodes mag wel (`Emoties / Werk` naast `Werk`). Een hoofdcode mag niet heten zoals een andere code met haar hoofdcode (`Werk / Stress` naast de subcode `Stress` van `Werk`): een taalmodel kan ze dan niet uit elkaar houden. Typ je `Werk / Stress` als nieuwe code, dan wordt het de subcode.
- **Ruimte genoeg.** Een studie kan tot 5000 codes bevatten. Onder {ui:codebook.more} kun je ook {ui:qdpxImport.button} of {ui:studyCoding.exportWork} kiezen ([[coding-qdpx]]).
- **Verwijderen in een studie.** Verwijder je een code uit het codeboek, dan verdwijnt die code voor de hele studie, ook bij alle al gecodeerde fragmenten en de wachtende voorstellen ervoor, in elk interview. {ui:merge.undo} in de melding zet ze terug.
:::

## Herstel bij een onderbreking

Bij het samenvoegen, herverdelen of verwijderen van codes controleert de app eerst de interviews. Ze bewaart tijdelijk het oude codeboek en de gegevens van de betrokken interviews op je computer. Als de app tijdens het opslaan stopt, zet ze deze gegevens bij de volgende start terug. Bij een volle schijf maak je eerst ruimte vrij. Laat het herstelbestand staan.

Gebruik {ui:merge.undo} in de melding om de bewerking terug te draaien. Zijn het codeboek of de coderingen inmiddels gewijzigd, dan beschermt de app het nieuwere werk en kan ze de eerdere bewerking niet meer terugdraaien.
