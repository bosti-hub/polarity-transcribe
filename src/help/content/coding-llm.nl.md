---
title: Coderen met een taalmodel
category: coding
order: 40
summary: Een gepseudonimiseerd pakket maken voor een chatmodel naar keuze en voorstellen terug inlezen.
keywords: taalmodel, AI, LLM, gericht, ruim, aanvullen, open fragmenten, tweede ronde, Copilot, ChatGPT, Claude, Gemini, open coderen, voorstellen, pakket, pseudonimiseren, hoofdcodes, logboek, terugdraaien, laag
related: coding-in-editor, coding-codebook, coding-two-coders, privacy-pseudonyms
---

Je kunt een taalmodel zoals de Copilot van je universiteit, ChatGPT, Claude of Gemini laten meedenken bij het coderen. De app maakt een gepseudonimiseerd tekstpakket dat je zelf kopieert en plakt; het antwoord komt terug als voorstellen die je stuk voor stuk beoordeelt.

## Eerst aanzetten

Standaard codeer je zelf en staat het taalmodel uit. Overleg eerst met je promotor of begeleider: niet elke opleiding of methode laat AI bij het coderen toe. Mag het, zet dan {ui:modelUse.setting} aan in {ui:library.studySettings}, of kies {ui:modelUse.link} onder {ui:coding.moreTools} in het paneel {ui:coding.title} of onder {ui:codebook.more} in het tabblad {ui:library.tabCodes}. De keuze geldt voor de hele studie. Bij een interview zonder studie geldt ze alleen voor dat interview.

Zet je het weer uit, dan verdwijnen de knoppen. Wat al gecodeerd is, en voorstellen die nog wachten, blijven staan. Het logboek vind je dan onder {ui:coding.moreTools} ({ui:coding.modelLog}). In een studie uit een oudere versie staat het aan als je er al een taalmodel gebruikte.

## Stappen

1. Klik in het paneel {ui:coding.title} van de editor op {ui:coding.modelButton} (of kies {ui:coding.withModel} via {ui:home.more} bij het interview).
2. Kies in {ui:model.stepPackage} onder {ui:model.speakers} wie gecodeerd wordt (de interviewer staat standaard uit) en vul optioneel {ui:model.context} in.
3. Kies bij {ui:model.scope} voor {ui:model.scopeFocused}, {ui:model.scopeNormal} of {ui:model.scopeBroad} (zie hieronder). Wil je het model voor deze ronde iets extra meegeven, schrijf het dan bij {ui:model.extra}.
4. Kies bij {ui:model.split} voor {ui:model.parts} (standaard boven 20 minuten) of {ui:model.whole}. Is je codeboek nog leeg, dan staat {ui:model.groups} aan: het model deelt zijn codes dan in onder 3 tot 7 hoofdcodes.
5. Controleer {ui:model.pseudo}. Vindt de controle nog mogelijke namen, klik dan op {ui:model.checkNow} ([[privacy-pseudonyms]]). Vink daarna de bevestiging aan; met {ui:model.preview} zie je precies wat je deelt. Bij een volgend pakket staat het vinkje al aan, zolang de gepseudonimiseerde tekst niet veranderd is (en, als je met het codeboek codeert, het codeboek ook niet).
6. Kies bij {ui:model.how} voor {ui:model.paste} (klik op {ui:model.copy} per deel) of {ui:model.attach} ({ui:model.copyPrompt} en {ui:model.saveFiles}).
7. Plak deel 1 in een nieuwe chat en wacht op het antwoord; plak eventuele volgende delen in hetzelfde gesprek. Werk je deel voor deel, dan wordt elk deel waarvan je het antwoord hebt ingelezen groen, en staat het volgende deel klaar. Stelde het model in een eerder deel nieuwe codes voor waar je nog niet over besliste, dan staan die namen in de opdracht van de volgende delen, zodat het model ze opnieuw gebruikt, ook in een nieuw gesprek. Aanvaarde codes staan al in het codeboek. Met {ui:model.preview} kies je welk deel je bekijkt.
8. Plak de antwoorden in {ui:model.stepAnswer} onder elkaar, vul bij {ui:model.usedModel} in welk model je gebruikte en voeg ze toe. Elk deel heeft een kenmerk (`Kenmerk: PT-3F7A-1`) dat het model bovenaan zijn antwoord herhaalt. Plak je per ongeluk het antwoord van een ander interview, dan herkent de app dat aan het kenmerk en leest ze niets in. Hetzelfde geldt voor antwoorden op twee verschillende pakketten (zoals `PT-3F7A-…` en `PT-9B21-…`): die plak je één voor één, want elk pakket nummert zijn fragmenten op zijn eigen manier. Noemt het antwoord geen kenmerk, dan vink je eerst aan dat het bij dit interview hoort: de nummers F012… betekenen in elk interview iets anders. Een codenaam in het antwoord geldt alleen als bestaande code als hij precies zo heet (eventueel met iets tussen haakjes erachter); een naam die er alleen op lijkt, wordt een nieuwe code die je ziet voordat je hem aanvaardt.
9. Beoordeel elk voorstel in {ui:coding.title} met {ui:coding.accept} of {ui:coding.reject} (of {ui:coding.acceptAll} / {ui:coding.rejectAll}). Elk voorstel staat al in de kleur die de code houdt. Twijfelde het model of een code past, dan staat er {ui:coding.doubt} bij: kijk daar extra goed naar. Aanvaard je zo'n voorstel, dan staat de twijfel in de memo.

Het pakket vraagt het model bewust om een vaste aanpak: bij een leeg codeboek inductief (dicht bij wat de deelnemer zegt, zonder verder te interpreteren), met een codeboek deductief (een code alleen als het fragment bij de beschrijving past). Schrijf dus goede beschrijvingen bij je codes: het model krijgt ze mee.

## Hoe ruim coderen

- **{ui:model.scopeFocused}:** alleen wat direct over je onderzoeksvraag gaat. Past bij gericht coderen (*focused coding*), als je al weet waar je naar zoekt.
- **{ui:model.scopeNormal}:** je onderzoeksvraag, ruim opgevat, en de duidelijke ervaringen, gevoelens en opvattingen van de deelnemer. Zo werkt de meeste thematische analyse.
- **{ui:model.scopeBroad}:** zoveel mogelijk, zoals regel-voor-regel coderen (*initial coding*) in een verkennende fase. Je krijgt meer codes, die je daarna samenvoegt.

Het niveau geldt voor alle interviews van een studie, zodat de aantallen in de matrix vergelijkbaar blijven; de app waarschuwt als de vorige ronde in een interview een ander niveau had. Op elk niveau mag het model een code over een reeks fragmenten geven (`F033-F036`) als een idee doorloopt. Bij open coderen en aanvullen krijgt een fragment hoogstens twee codes. Codeer je het hele interview met het codeboek, dan mag een fragment van elk thema de code krijgen die past (hoogstens drie), begint het model een nieuwe regel zodra er een ander onderwerp bij komt, en loopt het voordat het antwoordt elke code van het codeboek nog één keer langs. Zo blijft een tweede thema in een lange passage niet liggen. Het niveau en een eventuele extra aanwijzing staan bij elk pakket in het logboek, voor je methodeverantwoording.

## Open coderen terwijl er al een codeboek is

Heeft je studie al codes, dan codeert het model standaard met dat codeboek ({ui:model.codebookFixed}). Wil je dat elk interview eerst zijn eigen thema's laat zien, kies dan bij {ui:model.codebookUse} voor {ui:model.codebookFresh}: het model codeert open, alsof er nog geen codeboek is. Namen die al in het codeboek staan, worden die codes; de rest wordt nieuw. Stel daarna met {ui:build.button} één codeboek voor de hele studie samen ([[coding-codebook]]). De keuze geldt voor de hele studie en staat bij het pakket in het logboek.

## Aanvullen wat nog open ligt

Is een interview al gecodeerd, dan kun je bij {ui:model.mode} kiezen voor {ui:model.modeOpen}. Het model krijgt dan het hele interview als context, met achter elk fragment dat al een code heeft welke codes dat zijn, en codeert alleen de fragmenten van de deelnemer die nog geen code hebben. Antwoorden over fragmenten die al een code hadden, slaat de app over. Handig als je codeboek na dit interview is gegroeid, of als je ruimer wilt coderen dan de eerste keer. Wachtende voorstellen tellen als gecodeerd: beslis daar eerst over. Werk je in delen, dan hoef je een deel zonder open fragmenten niet te sturen; de app slaat het over.

## Grenzen

- **Het model codeert hele fragmenten.** Een voorstel staat altijd op een heel fragment: een beurt, of een tot drie zinnen uit een lange beurt. Gaat maar een deel van een fragment over de code, dan krijgt toch het hele fragment de code. In ATLAS.ti of MAXQDA kies je bij elke codering zelf welke woorden erbij horen. Dat kan hier ook, maar alleen als je zelf codeert: selecteer de woorden die je wilt, geef ze de code en haal de codering van het model weg ([[coding-in-editor]]). Het model noemt bewust alleen fragmentnummers en citeert geen tekst: zo kan het geen citaat verzinnen of een code op de verkeerde woorden zetten.
- **Het model ziet alleen het pakket.** Het kent je codeboek met de beschrijvingen en dit ene interview, niet je andere interviews. Gebruikt het een code in een interview niet terwijl je die wel verwacht, lees dan zelf na en scherp zo nodig de beschrijving van de code aan ([[coding-codebook]]).
- **Het model is een tweede mening.** Hetzelfde pakket geeft niet twee keer precies hetzelfde antwoord, en modellen verschillen onderling. Jij beslist over elk voorstel.

## Lagen

Wat je aanvaardt, komt in een eigen laag: één per ronde (pakket), zoals lagen in een tekenprogramma. Een ronde loopt tot elk deel beantwoord is: kopieer je het pakket nog eens terwijl je op een antwoord wacht, dan blijft het dezelfde ronde. Maak je daarna weer een pakket, ook met dezelfde keuzes, dan is dat een nieuwe ronde met een nieuw kenmerk. Onder {ui:coding.moreTools} > {ui:coding.layerTitle} in het paneel staan die lagen, met je {ui:coding.layerOwn} onderaan. Elke laag is compleet op zichzelf: geeft het model een fragment dezelfde code als een eerdere ronde, dan komt die code ook in de nieuwe laag. Haal je de oudere laag weg, dan blijft het fragment dus gecodeerd. Alleen wat je zelf al zo codeerde, slaat de app over. Codeerde je zelf al een deel van een fragment met die code voordat je het antwoord inlas, dan slaat de app dat fragment over en blijft je eigen codering zoals ze is. Doe je dat terwijl het voorstel nog wacht, dan maakt aanvaarden er één fragment van over allebei; dat fragment is van jezelf en staat niet in de laag.

- Met het oogje verberg je een laag of toon je hem weer. Verberg je de taalmodel-laag, dan zie je alleen je eigen codering; verberg je je eigen codering, dan zie je alleen wat het taalmodel deed. Verbergen haalt niets weg en geldt alleen zolang het interview open is.
- Pas je een codering aan (bijvoorbeeld een memo), of klik je op {ui:coding.keepCoding}, dan gaat ze naar je eigen codering. Het sterretje blijft staan als herinnering dat ze van een taalmodel kwam.
- {ui:coding.layerKeep} zet alle coderingen van een ronde in één keer over naar je eigen codering. Daarna kun je ze niet meer als laag verwijderen.
- {ui:coding.layerUndo} haalt de coderingen van die ronde weg die nog in de laag staan, en ook de voorstellen van die ronde die nog wachten. De nieuwe codes die de ronde maakte verdwijnen ook, als niets ze nog gebruikt: geen andere laag, geen eigen codering en, in een studie, geen ander interview. Codes die je zelf maakte blijven altijd staan, net als codes met een beschrijving of memo (zoals de codes van een samengesteld codeboek).

## Kleuren

Elke hoofdcode krijgt een eigen kleurfamilie, zo ver mogelijk van de families die al in gebruik zijn; pas als alle tien op zijn, komen ze terug. Een subcode blijft in de familie van zijn hoofdcode, maar iets anders van tint en lichter of donkerder, zodat je subcodes ook in de tekst uit elkaar houdt. Verander je de kleur van een hoofdcode, dan gaan zijn subcodes mee.

## Het logboek

In {ui:model.stepLog} staat wat je met een taalmodel deelde en wat ervan terugkwam: elk pakket dat je kopieerde of bewaarde, elk antwoord dat je inlas (met het model dat je opgaf), en wat je aanvaardde, verwierp, behield of terugdraaide. Verwijder je in een studie alle codes, dan staat dat in rood in het logboek van elk interview dat er een heeft, met hoeveel coderingen daar verdwenen. Klik op {ui:model.logShow} om de tekst zelf te zien, of op {ui:model.logSave} voor een tekstbestand voor je begeleider of je methodeverantwoording. Het logboek hoort bij het interview: het gaat mee als je de studie of het interview als ZIP deelt met wie met je samenwerkt, en verlaat je computer verder alleen als je het zelf als tekstbestand bewaart.

::: beginner Hoe weet de app welk fragment het model bedoelt?
De app knipt het transcript in genummerde fragmenten (`F001`, `F002`, …) van een beurt, of van een tot drie zinnen uit een lange beurt. Zo komt een code op de zinnen waar hij over gaat en niet op een heel blok. Geeft het model dezelfde code aan fragmenten die op elkaar volgen, dan maakt de app er één passage van, ook als de interviewer er kort tussendoor iets zegt ("mm-hmm", "Welke?"). Loopt een idee over meer fragmenten door, dan geeft het model een reeks (`F033-F036`); de fragmenten van de interviewer daarin slaat de app stil over. Het model noemt alleen die nummers en citeert nooit tekst, zodat het geen citaten kan verzinnen: de app zoekt de juiste tekst en tijd er zelf bij. Is je codeboek leeg, dan stelt het model zelf codes voor (*open coderen*).
:::

::: privacy De app verstuurt zelf niets
Polarity Transcribe maakt geen verbinding met een taalmodel. Pseudonimiseringsregels worden altijd toegepast (ook op sprekernamen en je onderzoekscontext) en je bevestigt eerst dat niets meer herleidbaar is. Gebruik alleen een chatdienst die je instelling toestaat; ook een gepseudonimiseerd transcript blijft een persoonsgegeven onder de AVG.
:::

::: expert Delen van 15 minuten, tweede codeur en betrouwbaarheid
- **Delen van 15 minuten:** sommige Copilot-versies lezen bij lange teksten vooral het begin. In delen werkt het betrouwbaarder; de app meldt welke delen beantwoord zijn en of `EINDE` ontbreekt.
- **Tweede codeur:** in een studie met codeboek kun je bij {ui:model.readAs} kiezen voor inlezen als tweede codeur in plaats van {ui:model.readAsProposals}, om te vergelijken in {ui:library.tabCoders} ([[coding-two-coders]]). Nieuwe codenamen worden dan overgeslagen.
- **Geen eindresultaat:** in tests codeerde een klein model half zoveel als een groot model, en waren twee goede modellen het maar voor ongeveer twee derde eens. Gebruik het als tweede mening.
:::
