---
title: Gecontroleerd tot hier en status
category: check
order: 70
summary: Houd bij tot waar je een transcript hebt nagekeken en beheer de voortgangsstatus van je interviews.
keywords: gecontroleerd tot hier, voortgang, status, te controleren, gecontroleerd, geanonimiseerd, afgerond, filters
related: check-editor, check-doubts, studies-interview-details, export-study
---

Een lang interview kijk je vaak niet in één keer na. Met de markering {ui:editor.scReviewed} en de voortgangsstatus zie je precies waar je gebleven bent, in het transcript zelf én in het overzicht.

## Stappen

1. Zet de cursor in de laatste beurt die je hebt nagekeken (of pauzeer de opname op dat punt).
2. Druk op {Mod+Shift+Enter} of klik op het percentageknopje voor {ui:editor.scReviewed} in de werkbalk.
3. Alle beurten tot en met die beurt krijgen een groene lijn langs de tekst en een vinkje achter de tijd. Het knopje toont het percentage van het interview dat je hebt gehad.
4. Bereik je de laatste beurt en staat het interview nog op {ui:interview.review_todo}, dan verschijnt een melding met de knop {ui:editor.markChecked} om de status direct op {ui:interview.review_checked} te zetten.

## Status en filters in het overzicht

In het zijpaneel {ui:interview.title} kies je onder {ui:interview.review} de fase van het interview:

- **{ui:interview.review_todo}** — net getranscribeerd, nog na te kijken.
- **{ui:interview.review_checked}** — nageluisterd en gecorrigeerd.
- **{ui:interview.review_anonymised}** — namen en herkenbare gegevens zijn gepseudonimiseerd.
- **{ui:interview.review_done}** — helemaal klaar voor of na analyse.

Naast de status kan een tweede, omlijnd label staan. Dat zet de app zelf, uit de codering van het interview; je kunt het niet kiezen. Wijs ernaar voor uitleg.

- **{ui:codingStage.open}** — een taalmodel heeft open gecodeerd; een ronde met het codeboek over het hele interview is er nog niet.
- **{ui:codingStage.finishing}** — die ronde is er, maar er staan nog delen of voorstellen open, of de eerdere modelcodering staat er nog (stap 5 op de codeboekkaart, [[coding-codebook]]).
- **{ui:codingStage.codebook}** — het hele interview is gecodeerd met het codeboek en van eerdere modelrondes staat er niets meer.
- **{ui:codingStage.coded}** — met de hand gecodeerd, of door een taalmodel aangevuld. Of dat af is, kan de app niet weten: zet het interview dan op {ui:interview.review_done}.

Staan er meer dan drie interviews in het overzicht of in een studie, dan verschijnt bovenaan automatisch een filterbalk. Je filtert daar op status (of kiest {ui:library.filterAll}), op {ui:library.tags} en met het vak {ui:home.search}. Vindt het filter niets, dan zie je met {ui:library.clearFilters} weer alles.

::: beginner Verschil tussen de twee markeringen
{ui:editor.scReviewed} is een boekenlegger *binnen* één interview, zodat je de volgende dag meteen ziet waar je moet verderlezen. {ui:interview.review} is de status van het *hele* interview in de bibliotheek en in je studie.
:::

::: expert Wat de status verder doet
- In {ui:studyExport.title} kun je {ui:studyExport.onlyChecked} aanzetten. Dan worden alleen interviews geëxporteerd met status {ui:interview.review_checked}, {ui:interview.review_anonymised} of {ui:interview.review_done}.
- De gegenereerde methodeparagraaf telt automatisch hoeveel interviews voorbij {ui:interview.review_todo} zijn.
- Staat [[transcribe-voices]] aan voor de studie, dan leert de app de stem van de interviewer zodra je een interview op {ui:interview.review_checked} zet.
:::

::: tip Voortgang verplaatsen
Je kunt {ui:editor.scReviewed} altijd verplaatsen door op een eerdere of latere beurt opnieuw op {Mod+Shift+Enter} te drukken.
:::
