---
title: Focusgroepen
category: record
order: 50
summary: Een groepsgesprek van vier tot acht sprekers voorbereiden, hoe de app stemmen scheidt en waar de grenzen liggen.
keywords: focusgroep, groepsgesprek, groep, meerdere sprekers, gespreksleider, moderator, 8 sprekers, stemherkenning
related: record-import, transcribe-options, check-speakers, studies-interview-details
---

Op één opname kan Polarity Transcribe tot acht sprekers uit elkaar houden. Zo bereid je een focusgroep voor.

## Stappen

1. Importeer de opname van de focusgroep als {ui:library.kindConversation}.
2. Kies in {ui:setup.title} onder {ui:setup.speakers} voor {ui:setup.group}.
3. Kies in de keuzelijst ernaast het totale aantal sprekers (4 tot en met 8). **Tel de gespreksleider mee.**
4. Snijd eventueel het binnenkomen en napraten weg onder {ui:setup.trimTitle} en klik op {ui:setup.toOptions}.
5. Werk je in een studie, dan kun je onder {ui:interview.title} met {ui:interview.addParticipantHint} meerdere deelnemers aan hetzelfde interview koppelen.
6. Start de transcriptie met {ui:setup.start} en controleer daarna in de editor de sprekerlabels via het paneel {ui:editor.speakers} ([[check-speakers]]).

::: beginner Waarom moet ik het aantal sprekers zelf invullen?
De app telt niet automatisch hoeveel mensen er aan tafel zitten, omdat één persoon soms op verschillende manieren klinkt (bijvoorbeeld zacht en enthousiast) en dan als twee personen geteld zou worden. Jij weet hoeveel mensen aanwezig waren.

Zet de recorder bij het opnemen het liefst midden op tafel op een zachte ondergrond (zoals een schrift) om tafelbonken te dempen, en vraag deelnemers om zo min mogelijk door elkaar te praten.
:::

::: warning Controleer sprekers altijd extra goed
Bij een focusgroep op één opname worden sprekers alleen aan hun stemgeluid herkend. Stemmen die op elkaar lijken kunnen onder één label belanden, en korte reacties ("ja", "precies") komen het snelst bij de verkeerde spreker terecht. Loop de sprekers tijdens het nakijken daarom stap voor stap na.
:::

::: expert Hoe het werkt en wat de grenzen zijn
- **Stemclustering:** de app gebruikt het lokale stemmodel (WeSpeaker, 27 MB) om fragmenten in het opgegeven aantal sprekers (4 tot 8) te verdelen. De editor heeft acht aparte sprekerkleuren.
- **Geen richtingsherkenning:** bij een stereorecorder wordt de geluidsrichting alleen gebruikt bij twee of drie sprekers, niet bij een groep.
- **Geen automatische rolbenaming:** het automatisch toewijzen van interviewer en deelnemercode in een studie werkt alleen bij gesprekken met twee sprekers.
- **Online focusgroepen:** bij {ui:record.entry} delen alle mensen aan de andere kant van de lijn één spoor en worden zij nog niet automatisch per stem gesplitst.
- **Praktijkstatus:** focusgroepen zijn nog beperkt getest op echte opnames; reken op wat extra correctiewerk bij de sprekers.
:::
