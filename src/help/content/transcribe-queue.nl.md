---
title: De wachtrij en de voortgang
category: transcribe
order: 30
summary: Meerdere interviews achter elkaar transcriberen, het voortgangsscherm, onderbreken en hervatten, en snelheidsinstellingen (GPU, CPU, snelle modus).
keywords: wachtrij, voortgang, alles transcriberen, onderbreken, hervatten, achtergrond, gpu, cpu, snelheid, snelle modus
related: start-model, transcribe-options, record-batch, ref-troubleshooting
---

Polarity Transcribe verwerkt één transcriptie tegelijk op de achtergrond. Je kunt intussen andere interviews openen, nakijken of klaarzetten, en meerdere opnames achter elkaar in de wachtrij zetten.

## Stappen

1. **Eén interview starten:** klik op {ui:setup.start} in {ui:setup.title}. Het voortgangsscherm toont het percentage, de geschatte resterende tijd, de fasen en onder {ui:progress.livePreview} de laatst herkende tekst. Loopt er nog een andere transcriptie, dan staat er {ui:progress.queuedTitle} en begint het interview vanzelf zodra die klaar is; met {ui:progress.stop} haal je het weer uit de wachtrij.
2. **Meerdere interviews tegelijk in de wachtrij zetten:** klik op het startscherm (of in een studie) op {ui:library.transcribeAll}. Alle klaargezette, onderbroken of mislukte interviews met een opname worden op volgorde van toevoegen achter elkaar verwerkt. Wachtende interviews krijgen het label {ui:library.queued}.
3. **Verder werken op de achtergrond:** klik op {ui:progress.toOverview} (of de terugknop) om het voortgangsscherm te verlaten. De transcriptie loopt gewoon door en je ziet de voortgangsbalk ook in de lijst.
4. **Onderbreken en hervatten:** klik op {ui:progress.stop} om na het lopende fragment netjes te stoppen — of sluit de app. Alle reeds herkende stukken blijven bewaard. Open het interview later opnieuw en klik op {ui:progress.resume} om door te gaan waar je gebleven was. Was je een interview **opnieuw** aan het transcriberen, dan houd je na het stoppen gewoon je bestaande transcript; dat wordt pas vervangen als de nieuwe transcriptie af is. Let op: onderbreek je het interview dat bezig is, dan gaan ook de wachtende interviews uit de wachtrij. Klik daarna op {ui:library.transcribeAll} om ze weer te starten.
5. **Snelheid bijstellen (optioneel):** open {ui:common.settings} > {ui:settings.transcription} voor {ui:settings.fastMode}, {ui:settings.useGpu} en {ui:settings.threads}.

::: beginner Kan ik mijn computer blijven gebruiken of de app sluiten?
Ja. De app houdt je computer wakker zolang er een transcriptie loopt, zodat je rustig iets anders kunt doen of een heel onderzoek 's nachts kunt laten draaien. Doe alleen het deksel van je laptop niet dicht, want dan gaat de computer alsnog slapen.

Moet je weg? Klik op {ui:progress.stop} of sluit de app. Niets wat al uitgeschreven is gaat verloren. Let op: na het opnieuw opstarten van de app begint een oude wachtrij niet vanzelf opnieuw — klik dan weer op {ui:library.transcribeAll} om de rest op te pakken.
:::

::: tip Laat een hele reeks 's nachts draaien
Sleep alle opnames van je studie in één keer in de app, sluit je laptop aan op stroom en klik op {ui:library.transcribeAll}. De app werkt de hele reeks een voor een af.
:::

::: expert Grafische kaart, processor en snelle modus
- **{ui:settings.useGpu}:** staat standaard aan wanneer er een snelle grafische kaart of chip beschikbaar is (Metal op Apple Silicon-Macs, Vulkan op Windows). Een losse grafische kaart is vele malen sneller dan de processor; op een moderne Mac gaat transcriberen ook merkbaar sneller via de grafische chip. Bij een onbekende ingebouwde chip of een oudere of eenvoudige grafische kaart meet de app bij de eerste transcriptie (eenmalig per app-versie, hooguit een minuut) of de chip of de processor sneller is, en kiest de snelste. Zet de schakelaar alleen uit bij grafische problemen.
- **{ui:settings.threads}:** standaard op {ui:settings.threadsAuto} (aantal fysieke processorkernen, tot maximaal 8).
- **{ui:settings.fastMode}:** ongeveer 30% sneller, met iets minder nauwkeurigheid en minder gevoeligheid voor aarzelingen.
- **Voorrang:** interviews uit je bibliotheek gaan in de wachtrij vóór wachtende batchbestanden; het bestand dat al bezig is, wordt eerst afgemaakt ([[record-batch]]).
- **Bij een fout:** mislukt een transcriptie, dan toont het scherm de foutmelding met knoppen voor {ui:progress.backToSetup} en {ui:common.retry}.
:::
