# Onderzoek: een codeereditor en een koppeling met Copilot van de KU Leuven (december 2026)

**Stand 8 december 2026:** de kopieer-en-plakroute (sectie 4, stap 4) is gebouwd, samen met een
lichte codeerkern (codeboek, coderen, fragmenten per code, matrix, codes in de QDPX-export); zie
ROADMAP.md, sectie 13. Wat hieronder staat, is de verkenning die daaraan voorafging.

Verkenning, nog geen besluit. Uitgevoerd door een onderzoeksagent op 8 december 2026; de bronnen
staan onderaan. **[V]** = gelezen op een officiële pagina, **[Z]** = uit een zoekresultaat (pagina
niet volledig gelezen), **[A]** = eigen inschatting, niet geverifieerd.

## 1. Conclusie

**Codeereditor.** Haalbaar als een lichte codeermodus met een goede uitweg naar QDA-software.
Dat botst met de huidige roadmapzin "Deliberately not: coding schemes and analysis" (ROADMAP.md,
sectie 6); die moet dan bewust worden herschreven. Schatting: ongeveer 8 tot 10 ontwikkelweken.
KU Leuven-studenten hebben via ICTS al een NVivo-campuslicentie [Z]. De meerwaarde zit daarom
vooral in de werkwijze in één app (audio, pseudonimisering, deelnemerskenmerken), niet in
functies.

**Copilot.** Een rechtstreekse koppeling is voor studenten niet mogelijk, en voor personeel alleen
met medewerking van ICTS. De Copilot-API's van Microsoft vragen een betaalde Microsoft 365
Copilot-licentie per gebruiker [V], en studenten hebben alleen Copilot Chat.

Zonder ICTS kan alleen een eenvoudige route:
1. de app maakt een gepseudonimiseerd pakket met codeboek en prompt;
2. de student plakt of uploadt dat zelf in Copilot Chat;
3. de app leest de voorgestelde codes terug in.

## 2. Codeereditor

**Al aanwezig in de code [V, repo]:**
- `Study` (crates/core/src/study.rs) heeft tags, deelnemerskenmerken en pseudoniemen.
- `ProjectExtras.quotes` (src/lib/types.ts) bewaart citaten met een tijdsanker in seconden audio, de spreker, een kopie van de tekst en een notitie.
- In de editor (src/editor/schema.ts) draagt elk woord een `timing`-mark.
- `buildQdpx` (src/export/qdpx.ts) schrijft al een CodeBook, `PlainTextSelection` met tekstposities, Sets en Cases met variabelen.

**Wat studenten nodig hebben [A]:**
- Reflexieve thematische analyse (Braun & Clarke): codes, daarna thema's in twee of drie niveaus, en memo's. Codefrequenties en inter-codeurbetrouwbaarheid passen hier weinig.
- Grounded theory: open, axiaal en selectief coderen, met memo's centraal.
- Framework method: een matrix casus × thema.

Voor een masterproef met 5 tot 20 interviews en één codeur komt dat neer op:
- een codeboek met hoofd- en subcodes;
- fragmenten coderen;
- alle fragmenten per code terugzien;
- memo's;
- export naar Word en Excel.

**Minimale functieset:**
1. Een codeboek met hoofd- en subcodes, beschrijving en kleur; hernoemen, samenvoegen en verwijderen.
2. Een selectie coderen met een sneltoets of codekiezer, met markering in de editor.
3. Fragmenten per code over de hele studie, met deelnemerscode, tijd en een klik naar de audio. Dit breidt `StudyTools.tsx` uit.
4. Memo's bij een code, een interview en een fragment.
5. Een matrix van code × interview en code × deelnemerskenmerk, als CSV of XLSX.
6. Gecodeerde fragmenten per code exporteren naar Word of Excel, met hergebruik van `quotes.ts` en `docx.ts`.
7. REFI-QDA: export van codeboek, codes en memo's; import van een codeboek (.qdc) en van een eigen .qdpx.

**Weglaten:**
- inter-codeurvergelijking en kappa;
- netwerkweergaven en woordwolken;
- automatisch coderen;
- teamwerk;
- AI in de eerste versie.

**Inpassing:**
- **Codeboek** in `Study`: `codes: Vec<Code {id, name, parentId, description, color, memo}>`.
- **Gecodeerde fragmenten** in `ProjectExtras`, zoals `quotes`: `{id, codeId, s, e, speaker, textSnapshot, memo}`.
- **Bewerkingen overleven:** veranker de fragmenten op audiotijd, niet op tekstpositie, en teken ze met een decoratie-plugin. Zelf getypte tekst heeft geen woordtijden; dat is het zwakke punt dat getest moet worden.
- **QDPX-export:** vertaal tijd naar tekstpositie via de woordtijden. Geneste `<Code>`s, memo's als `<Note>`.
- **QDPX-import:** het codeboek is eenvoudig. Codes terugzetten lukt alleen bij een ongewijzigde tekst.

**Werk [A]:**

| Onderdeel | Weken |
|---|---|
| Datamodel en opslag | 1 |
| Coderen in de editor | 2 |
| Codeboekbeheer | 1,5 |
| Terugzoeken, matrix en export | 1,5 |
| QDPX heen en terug, getest in drie programma's | 2 |
| Vertaling, hulp en afwerking | 1 |
| **Totaal** | **ongeveer 8 tot 10** |

Extra: inter-codeurvergelijking 2 tot 3 weken; suggesties van een lokaal taalmodel 3 tot 4 weken.

**Risico's:**
- schijnobjectiviteit, zoals codefrequenties als bewijs;
- de reeks "nog één MAXQDA-functie" (leg vooraf vast wat niet komt);
- het principe in de roadmap;
- compatibiliteit met QDPX die bij elke release getest moet worden.

**Andere programma's:**
- **Taguette** [Z]: markeren en taggen, geen audio, exporteert alleen het codeboek.
- **QualCoder** [V]: open source (LGPLv3). Codeert tekst, beeld en audio, heeft hiërarchische codes, codeurvergelijking en AI-functies. Het doet dus al meer dan deze minimale set.
- **Polarity** zou verschillen door de werkwijze in één app en in het Nederlands, niet door functies.

**Licenties aan de KU Leuven:**
- NVivo staat op de ICTS-pagina's [Z].
- MAXQDA en ATLAS.ti stonden niet in de softwarecatalogus [V]. Dat bewijst niet dat ze er niet zijn.

## 3. Copilot aan de KU Leuven

**Wat het is [V]:** geen eigen product van de KU Leuven. Volgens ICTS (bijgewerkt 12 januari 2026) zijn er drie versies:

| Versie | Voor wie | Gegevensbescherming | Bijzonderheden |
|---|---|---|---|
| Gratis Copilot | iedereen | geen | |
| Copilot Chat met KU Leuven-account (copilot.cloud.microsoft) | gratis voor personeel en studenten | Enterprise Data Protection: geen bewaring na de sessie, geen training | prompts tot 2.000 tekens, bijlagen tot 1 MB (nog te controleren) |
| Microsoft 365 Copilot | per persoon, € 20 per maand | | in Word en Excel; alleen hier Copilot Studio |

**Regels [V, deels Z]:**
- Er zijn drie vertrouwelijkheidsniveaus. Persoonsgegevens zijn minstens vertrouwelijk.
- Voor vertrouwelijke gegevens mag alleen Copilot met KU Leuven-account worden gebruikt.
- Strikt vertrouwelijke persoonsgegevens, zoals gezondheidsgegevens, moeten eerst gepseudonimiseerd worden.
- Pagina's spreken elkaar deels tegen over welke versie voor welk niveau mag.
- Faculteiten verschillen:
  - Geneeskunde: toestemming van de promotor nodig.
  - PPW: een privacycheck.
  - FEB: een transparantieverklaring bij de masterproef.
- Regels specifiek voor interviewtranscripten zijn niet gevonden.
- Een aanbod voor Azure OpenAI of API-toegang is niet gevonden.

**Integratieopties:**

| Optie | Zonder ICTS? | Haalbaarheid | Privacy |
|---|---|---|---|
| Copilot Chat- of Retrieval-API (Microsoft Graph) | Nee: vraagt een betaalde licentie per gebruiker en toestemming van de beheerder | Laag | De gegevens gaan rechtstreeks vanuit de app weg |
| Copilot Studio of agents | Nee: alleen in de betaalde versie | Zeer laag | De app is er niet bij betrokken |
| Azure OpenAI via de universiteit | Nee: geen aanbod gevonden | Laag | Afhankelijk van de overeenkomst |
| Inloggen met KU Leuven-account | Waarschijnlijk niet met ruime rechten | Middel, maar zonder licentie geen Copilot | Geen winst |
| **Pakket exporteren, in Copilot Chat plakken, suggesties terug importeren** | **Ja** | **Hoog (1 tot 2 weken)** | De app maakt geen verbinding; de gebruiker beslist zelf |
| Lokaal model (llama.cpp, 4 tot 8 miljard parameters) | Ja | Middel (3 tot 4 weken) | Past volledig; de kwaliteit in het Nederlands is beperkt [A] |

**Privacy [A]:**
- Gepseudonimiseerde transcripten blijven persoonsgegevens (AVG art. 4(5)).
- Het toestemmingsformulier en het ethisch dossier moeten de AI-verwerking vermelden.
- De app moet bij elke export die de computer kan verlaten laten zien wat erin zit, en standaard pseudonimiseren.

## 4. Aanbeveling

1. **Eerst valideren (1 week, geen code).**
   - Vraag 3 tot 5 studenten en begeleiders om een reactie.
   - Vraag de ICTS Service Desk:
     - of Copilot Chat met gepseudonimiseerde interviews in een masterproef mag;
     - of er een API-aanbod is;
     - of er een lijst van goedgekeurde tools voor onderzoek is.
2. **Codeerkern (4 tot 5 weken):** codeboek, coderen, terugzoeken, memo's en export. Herschrijf het roadmapprincipe bewust.
3. **REFI-QDA heen en terug, en de matrix (3 tot 4 weken):** testen in NVivo, MAXQDA en ATLAS.ti.
4. **Exportpakket voor Copilot Chat (1 tot 2 weken).** Suggesties komen terug als voorstel dat de gebruiker bevestigt.
5. **Een lokaal model alleen als er vraag naar is.** Een rechtstreekse koppeling met de Copilot-API niet bouwen.

## 5. Test: één codeerprompt, drie modellen (8 december 2026)

Vraag: werkt de kopieer-en-plakroute met één duidelijke prompt in elk taalmodel?

**Opzet:**
- 15 minuten van een echt interview (3.090 woorden), opgedeeld in 81 genummerde fragmenten (F01 tot F81); 43 daarvan zijn van de deelnemer.
- Een codeboek van 7 codes en een prompt van 1.479 tekens (zie bijlage A).
- Het transcript ging als bijlage mee.
- Drie modellen:
  - Qwen 3.5 9B lokaal via Ollama, als voorbeeld van een klein of gratis model;
  - Claude Haiku als kleiner commercieel model;
  - Claude Sonnet als groot model.
- Copilot, ChatGPT en Gemini zijn niet getest: daar hadden we geen toegang toe, en echte interviewgegevens gaan niet naar buiten.
- Elk antwoord is gecontroleerd met een tolerant script.

**Resultaat:**

| | Qwen 9B (lokaal) | Haiku | Sonnet |
|---|---|---|---|
| Regels gelezen / onleesbaar | 23 / 0 | 48 / 0 | 65 / 0 |
| Verzonnen fragmentnummers | 0 | 0 | 0 |
| Interviewervragen gecodeerd | 0 | 0 | 0 |
| Codes buiten het codeboek | 0 | 0 | 0 (3 keer NIEUW, zoals gevraagd) |
| Codeblok en EINDE | nee, nee | ja, ja | ja, ja |
| Reden langer dan 12 woorden | 18 van 23 | 1 | 0 |
| Gecodeerde deelnemersfragmenten | 23 van 43 | 35 van 43 | 38 van 43 |
| Meer dan één code per fragment | nooit | vaak | vaak |

**Overeenstemming tussen de modellen:**
- Haiku en Sonnet kozen grotendeels dezelfde fragmenten (89%), maar gaven maar voor 64% dezelfde codes.
- Met het kleine model waren beide cijfers ongeveer 60% en 33%.

**Conclusies:**
- **Het terugleesformaat is robuust.** Het kleine model negeerde de opmaakregels, en toch waren alle regels leesbaar. De voorwaarde is dat de app tolerant leest en niet op het codeblok rekent.
- **Nummers in plaats van citaten werken.** Geen enkel model verzon een fragmentnummer, dus de app haalt de tekst zelf op en kan geen verkeerd citaat overnemen.
- **De kwaliteit hangt sterk af van het model.** Een klein of gratis model codeert ongeveer de helft van de fragmenten en geeft één code per fragment. Een groot model codeert fijner en stelt nieuwe codes voor.
- **Overeenstemming over codes is matig, ook tussen twee goede modellen.** Dat is interpretatie, geen fout: de suggesties zijn gesprekstof voor de student, geen resultaat. Dat past bij reflexieve thematische analyse.

**Lengte en limieten:**
- Microsoft schrijft dat Copilot zich bij lange documenten soms op het begin richt, en raadt aan ze op te splitsen [V: support.microsoft.com, "Keep it short and sweet"].
- Het getal van 2.000 tekens voor een prompt komt uit oudere berichten [Z].
- Voor bestanden bij een werkaccount circuleren 150 MB en 512 MB [Z], maar Microsoft publiceert geen vaste grens.

**Ontwerpregels die hieruit volgen:**
1. De app maakt delen van ongeveer 15 minuten, zoals in deze test, en houdt bij welk deel al een antwoord heeft.
2. De prompt blijft onder 2.000 tekens. Is het codeboek te groot, dan gaat het mee in de bijlage.
3. Het antwoord bestaat uit fragmentnummers en codes, nooit uit citaten.
4. De app leest tolerant en markeert wat niet klopt:
   - onbekende nummers;
   - interviewerfragmenten;
   - codes buiten het codeboek;
   - delen zonder antwoord.
5. Alles komt binnen als voorstel. De student aanvaardt of verwerpt elk voorstel, en NIEUW-codes worden pas codes na bevestiging.

**Nog te doen:** de prompt in Copilot Chat met KU Leuven-account uitproberen, met een fictief transcript.

### Bijlage A: de geteste prompt

```
Je helpt bij een kwalitatieve analyse (thematische analyse) voor een masterproef. In de bijlage staat een gepseudonimiseerd interviewtranscript. Elk fragment begint met een nummer, zoals F12.

Taak: ken codes uit het codeboek hieronder toe aan de uitspraken van de deelnemer (P03). Codeer geen vragen van de interviewer.

Codeboek:
TAAK – Taken afgeschoven: werk of verantwoordelijkheid van anderen komt bij de deelnemer terecht.
PROC – Procedures: anderen volgen afspraken of procedures niet.
GRENS – Grenzen: de deelnemer zegt wat wel of niet haar taak is, weigert of escaleert.
EMO – Emotionele last: boosheid, machteloosheid, stress, piekeren, spanning in het lichaam.
COLL – Collega's: of collega's voor de deelnemer opkomen; haar oordeel over collega's.
PLEZIER – Werkplezier: plezier in of motivatie voor het werk, en wat dat aantast.
OMGAAN – Omgaan met: wat de deelnemer doet of overweegt om met de situatie om te gaan.

Regels:
1. Gebruik alleen fragmentnummers die in de bijlage staan. Citeer of herschrijf geen tekst uit het transcript.
2. Een fragment mag meer dan één code krijgen: schrijf dan één regel per code.
3. Sla fragmenten zonder passende code over.
4. Past iets belangrijks bij geen enkele code, gebruik dan NIEUW:codenaam met een eigen voorstel voor de naam (hoogstens 3 keer).
5. Antwoord met één codeblok en niets anders. Elke regel heeft precies deze vorm:
F12 | EMO | reden in hoogstens 12 woorden
6. Sluit af met de regel: EINDE
```

De bijlage begint met de regel "Transcript interview P03 (gepseudonimiseerd). Fragmenten F01 tot en met F81.", gevolgd door één regel per fragment: `F12 [12:44] P03: tekst`.

## Bronnen

- ICTS Copilot: https://admin.kuleuven.be/icts/english/gen-ai/copilot
- Learning Lab Copilot: https://www.kuleuven.be/onderwijs/learninglab/ondersteuning/tools-multimedia/toledopedia/Copilot
- GenAI-principes: https://www.kuleuven.be/english/genai/principles
- GenAI-richtlijnen: https://www.kuleuven.be/english/genai/general-guidelines
- Studentenrichtlijnen [Z]: https://www.kuleuven.be/onderwijs/student/onderwijstools/studentenrichtlijnen-rond-toegelaten-gebruik
- ICTS-software en licenties [Z]: https://admin.kuleuven.be/icts/services/software/ en https://admin.kuleuven.be/icts/services/software/licenties
- Copilot-API's van Microsoft: https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/copilot-apis-overview
- Toestemming in Entra [Z]: https://learn.microsoft.com/entra/identity/enterprise-apps/user-admin-consent-overview
- Microsoft, lengte van documenten voor Copilot: https://support.microsoft.com/en-au/topic/keep-it-short-and-sweet-a-guide-on-the-length-of-documents-that-you-provide-to-copilot-66de2ffd-deb2-4f0c-8984-098316104389
- QualCoder: https://github.com/ccbogel/QualCoder
- Taguette: https://www.taguette.org/
