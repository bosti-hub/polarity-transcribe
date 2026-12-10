---
title: Een AI-assistent laten helpen
category: assistant
order: 10
summary: Geef de handleiding mee aan Claude, ChatGPT, Copilot of Gemini, zodat die je door de app loodst en meedenkt als iets niet lukt.
keywords: AI-assistent, assistent, chatbot, Claude, ChatGPT, Copilot, Gemini, Gem, project, handleiding, hulp, probleem, vraag, markdown, CLAUDE.md
related: ref-troubleshooting, coding-llm, privacy-pseudonyms
---

Een AI-assistent zoals Claude, ChatGPT, Copilot of Gemini kan je stap voor stap door de app loodsen, of meedenken als iets niet lukt. Uit zichzelf kent hij Polarity Transcribe niet, en dan gaat hij gokken naar knoppen die er niet zijn. Geef hem daarom eerst de handleiding: de app bewaart haar als één bestand, met dezelfde tekst als hier in Help.

{{guide}}

## Stappen

1. Klik hierboven (of op de beginpagina van Help) op {ui:help.saveGuide} en kies waar het bestand komt. Het is een Markdown-bestand (`.md`) in de taal van de app, met bovenaan je versie van de app en een korte instructie voor de assistent.
2. Geef het bestand aan je assistent:
   - **Claude:** maak een project en zet het bestand bij de kennis van het project. Elk gesprek in dat project kent dan de handleiding.
   - **ChatGPT:** maak een project en voeg het bestand eraan toe.
   - **Gemini:** maak een Gem en voeg het bestand toe als kennis.
   - **Copilot:** voeg het bestand toe aan je eerste bericht.
3. Stel je vraag, bijvoorbeeld *Hoe codeer ik mijn tweede interview met het codeboek?* of *De app zegt dat het antwoord bij een ander interview hoort. Wat nu?*

Kan je dienst geen projecten maken, voeg het bestand dan toe aan het eerste bericht van een nieuw gesprek. Plak de tekst liever niet: hij is te lang voor de meeste invoervakken.

## Wat de assistent wel en niet weet

- Hij kent wat in deze handleiding staat, voor jouw versie van de app. Bewaar het bestand opnieuw na een update.
- Hij ziet je scherm, je interviews en je instellingen niet. Vertel wat je ziet, of neem een melding letterlijk over.
- Het bestand vraagt hem niets te verzinnen: staat iets niet in de handleiding, dan hoort hij dat te zeggen. Klopt zijn uitleg niet met wat je ziet, kijk dan in Help in de app.

## Coderen doe je in een ander gesprek

Plak een pakket uit {ui:model.title} niet in het project met de handleiding, maar in een nieuw gesprek daarbuiten ([[coding-llm]]). Anders leest het model de handleiding mee, en die kan zijn codering kleuren. Het bestand vraagt de assistent ook om dat aan te raden.

::: privacy Wat je deelt
Het bestand bevat alleen de tekst van deze handleiding, de versie van de app en of je Windows of macOS gebruikt: geen interviews, namen, projecten of instellingen. Vraagt de assistent om een stuk transcript om een probleem te begrijpen, deel dan alleen een kort stuk dat je eerst hebt gepseudonimiseerd ([[privacy-pseudonyms]]), en gebruik alleen een chatdienst die je instelling toestaat.
:::

::: expert Een assistent die in een map werkt
Werk je met een assistent die bestanden uit een map leest, zoals Claude Code of Antigravity, zet het bestand dan in die map en vraag hem het te lezen.
:::
