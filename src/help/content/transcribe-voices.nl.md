---
title: Interviewer herkennen aan de stem (experimenteel)
category: transcribe
order: 40
summary: De app per studie de stem van de interviewer laten onthouden — hoe je het aanzet, gebruikt, privacy-eisen en hoe je stemafdrukken wist.
keywords: stemherkenning, stemafdruk, interviewer, biometrisch, experimenteel, avg, privacy, vergeten
related: studies-setup, check-speakers, privacy-overview, check-progress
---

Met {ui:study.voice.title} kan de app per studie onthouden hoe de stem van de interviewer klinkt, zodat zij bij andere interviews in **dezelfde studie** zelf de naam van de interviewer invult. Deze proeffunctie staat standaard uit.

## Stappen

1. Open {ui:library.studySettings} van je studie en scrol naar {ui:study.voice.title}.
2. Zet de schakelaar aan. (Deze schakelaar en de knoppen eronder werken direct, los van {ui:common.save}.)
3. **Laat de app de stem leren:** zet een nagekeken interview op {ui:interview.review_checked} ([[check-progress]]). Zorg dat de interviewer daarin de naam draagt die bij {ui:study.interviewerLabel} staat (of de naam van de interviewer). Heb je al nagekeken interviews, klik dan op {ui:study.voice.learn}.
4. **Laat de app de interviewer herkennen:** bij nieuwe interviews in de studie kijkt de app na het transcriberen automatisch wie de interviewer is. Voor bestaande niet-nagekeken interviews klik je op {ui:study.voice.apply}.
5. **Controleer twijfelgevallen:** bij een duidelijke match zet de app de naam vanzelf. Twijfelt ze, dan vraagt het paneel {ui:editor.speakers} in de editor of de gevonden spreker klopt.
6. **Uitzetten of wissen:** verwijder één stemafdruk via {ui:study.voice.forget}, wis alles met {ui:study.voice.forgetAll}, of zet de schakelaar {ui:study.voice.title} uit — dan worden alle stemafdrukken van die studie meteen gewist.

::: beginner Waarom is dit handig naast de normale sprekerherkenning?
In een studie met twee sprekers raadt de app normaal wie de interviewer is aan de hand van wie de meeste vragen stelt. Meestal klopt dat, maar soms stelt een deelnemer veel vragen terug. Door de stem van de interviewer te onthouden, zet de app de juiste naam ook in die gesprekken veel zekerder goed.
:::

::: privacy Biometrisch gegeven (AVG artikel 9)
Een stemafdruk bestaat uit 256 getallen (geen audio; spraak is er niet uit terug te spelen), maar omdat die een persoon herkent is het onder de AVG (artikel 9) een **biometrisch persoonsgegeven**.
- Gebruik dit alleen met **uitdrukkelijke toestemming** van de interviewer en vermeld het waar nodig in je datamanagementplan of ethische aanvraag.
- De app maakt **alleen** afdrukken van de interviewer, nooit van deelnemers.
- Afdrukken staan lokaal in één bestand per studie in `voices`, worden niet over studies vergeleken, nooit verstuurd en gaan **niet** mee bij delen als ZIP.
- Ze worden gewist zodra je de functie uitzet, een interview verwijdert of uit de studie haalt, of de studie verwijdert.
:::

::: expert Voorwaarden en drempelwaarden
- **Benodigdheden:** het lokale stemmodel (27 MB) en gedecodeerde audio (niet beschikbaar bij ZIP-interviews zonder opname).
- **Leren:** minstens 20 s zuivere spraak van de interviewer met een onderlinge overeenkomst van minstens 0,80. Maximaal de 30 nieuwste afdrukken per studie worden bewaard.
- **Herkennen:** automatisch benoemen vanaf score 0,60, minstens 30 s spraak en een voorsprong van 0,15 op andere sprekers; is de score minstens 0,45 maar is niet aan alle drie voldaan, dan vraagt de editor om bevestiging. Bij twee sprekers krijgt de ander direct de deelnemercode.
:::
