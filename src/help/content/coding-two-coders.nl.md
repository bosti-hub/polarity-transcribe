---
title: Twee codeurs en Cohens kappa
category: coding
order: 50
summary: Onafhankelijk coderen met twee codeurs, overeenstemming en Cohens kappa berekenen, verschillen bijleggen en samenvoegen.
keywords: twee codeurs, interbeoordelaarsbetrouwbaarheid, Cohens kappa, overeenstemming, positieve overeenstemming, vergelijken, samenvoegen, derde mening, qdpx
related: coding-in-editor, coding-qdpx, coding-llm, coding-analysis
---

Als twee onderzoekers dezelfde interviews apart coderen, zie je of jullie het codeboek op dezelfde manier gebruiken. In het tabblad {ui:library.tabCoders} van je studie vergelijk je elkaars werk, leg je verschillen bij en voeg je samen tot één codering.

## Stappen

1. Vul allebei je naam in bij {ui:settings.coderName} in {ui:common.settings} (of bij de eerste keer coderen).
2. Codeer dezelfde interviews apart op je eigen computer, met hetzelfde codeboek.
3. De ene codeur klikt op {ui:studyCoding.exportWork} (bovenaan {ui:library.tabAnalysis} of {ui:library.tabCoders}, of in {ui:library.tabCodes} onder {ui:codebook.more}) en stuurt het `.qdpx`-bestand via een toegestaan kanaal.
4. De ander opent {ui:library.tabCoders}, klikt op {ui:qdpxImport.button}, kiest het bestand en laat het vinkje aan om de codeurs apart te houden.
5. Kies bovenaan {ui:library.tabCoders} de twee codeurs. Je ziet de overeenstemming per code en in totaal, plus de verschillen.
6. Klik op een verschil om het fragment in de editor te bekijken en kies {ui:studyCoding.keep} (beiden krijgen de code op dat fragment) of {ui:studyCoding.drop} (de code verdwijnt daar).
7. Klaar? Klik op {ui:studyCoding.mergeButton}, pas eventueel {ui:studyCoding.mergeName} aan en klik op {ui:studyCoding.mergeRun}.

::: beginner Wat betekenen de drie cijfers?
- **{ui:studyCoding.agreement}:** het aandeel fragmenten met dezelfde keuze (wel of niet gecodeerd).
- **{ui:studyCoding.kappa}** corrigeert voor toeval. Er is geen vaste voldoende. Bekijk ook de aantallen en de positieve overeenstemming. Bij 100 fragmenten en 5 keuzes van alleen A en 5 van alleen B is de overeenstemming 90%. Bij 45 keer allebei en 45 keer geen van beiden is kappa 0,80. Bij 5 keer allebei en 85 keer geen van beiden is kappa ongeveer 0,44.
- **{ui:studyCoding.positive}:** hoe vaak een fragment dat de één codeerde ook door de ander is gecodeerd. Bij zeldzame codes geeft dit een eerlijker beeld dan gewone overeenstemming.
:::

::: expert Fragmenten, taalmodel en samenvoegen
- **Per fragment** vergelijkt de app alleen interviews die beiden codeerden en daarin sprekers die minstens één van beiden codeerde. Een beurt van meer dan 40 woorden kan worden gesplitst aan een zinseinde vanaf 25 woorden, bij een komma, dubbele punt of puntkomma vanaf 40, of na 60 woorden. Een rest van minder dan 10 woorden blijft erbij.
- **Tijdsoverlap** telt als die minstens 30% van de fragmentduur of 50% van de coderingsduur beslaat. Twee codeurs kunnen dus verschillende woorden binnen hetzelfde fragment kiezen en toch overeenstemmen.
- **Met een taalmodel:** de volgende twee mogelijkheden zijn er alleen als {ui:modelUse.setting} aanstaat voor de studie ([[coding-llm]]).
- **Derde mening:** klik op {ui:studyCoding.askModel} om hoogstens 150 verschillen als gepseudonimiseerd pakket aan een taalmodel voor te leggen. Je krijgt per verschil een JA/NEE-oordeel met korte reden; jullie beslissen. Het pakket heeft een kenmerk; zijn de verschillen veranderd voordat je het antwoord plakt, dan leest de app het met de volgorde van het pakket, en een oordeel over een andere code dan het verschil met dat nummer slaat ze over.
- **Taalmodel als tweede codeur:** lees in {ui:coding.withModel} het antwoord in als codeur om hier te vergelijken.
- **Samenvoegen:** overlappende fragmenten met dezelfde code worden één fragment (memo's worden gecombineerd). De app vergelijkt twee codeurs tegelijk.
- **Een ronde van een taalmodel:** een fragment dat samengaat met dat van de ander, gaat uit de laag van het taalmodel, en de kopie die {ui:studyCoding.keep} de ander geeft, staat nooit in een laag. Maak je die ronde later ongedaan, dan verdwijnt het werk van de ander dus niet ([[coding-llm]]).
:::
