# Onderzoek: een codeereditor en een koppeling met Copilot van de KU Leuven (december 2026)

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

## Bronnen

- ICTS Copilot: https://admin.kuleuven.be/icts/english/gen-ai/copilot
- Learning Lab Copilot: https://www.kuleuven.be/onderwijs/learninglab/ondersteuning/tools-multimedia/toledopedia/Copilot
- GenAI-principes: https://www.kuleuven.be/english/genai/principles
- GenAI-richtlijnen: https://www.kuleuven.be/english/genai/general-guidelines
- Studentenrichtlijnen [Z]: https://www.kuleuven.be/onderwijs/student/onderwijstools/studentenrichtlijnen-rond-toegelaten-gebruik
- ICTS-software en licenties [Z]: https://admin.kuleuven.be/icts/services/software/ en https://admin.kuleuven.be/icts/services/software/licenties
- Copilot-API's van Microsoft: https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/copilot-apis-overview
- Toestemming in Entra [Z]: https://learn.microsoft.com/entra/identity/enterprise-apps/user-admin-consent-overview
- QualCoder: https://github.com/ccbogel/QualCoder
- Taguette: https://www.taguette.org/
