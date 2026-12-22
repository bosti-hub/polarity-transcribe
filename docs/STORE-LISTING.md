# Microsoft Store listing

What to paste into Partner Center (Apps and games → Polarity Transcribe) for a submission, so it
does not have to be written again for every version. The package comes from
`scripts/pack-msix.mjs` (see "Microsoft Store" in [STATUS.md](STATUS.md)). Keep the texts true to
the app and to [PRIVACY.md](PRIVACY.md); the limits in brackets are Partner Center's.

- Store ID: 9NLP1J76H5GW. Identity: `src-tauri/windows/msix/AppxManifest.xml`.
- Listing languages: Dutch (nl-NL) and English (en-US), the same as the app's.

## Pricing and availability

- Price: free. No in-app purchases.
- Markets: all.
- Discoverability: public. (For a first try that only testers see, "make this product available
  but not discoverable" and share the Store link.)

## Properties

- Category: Productivity. (Education fits too; only one can be chosen.)
- Privacy policy URL: https://github.com/bosti-hub/polarity-transcribe/blob/main/docs/PRIVACY.md
- Website: https://github.com/bosti-hub/polarity-transcribe
- Support contact: https://github.com/bosti-hub/polarity-transcribe/issues
- Product declarations: none of the boxes apply (no in-app purchases, no ads, not for children
  specifically). "This product has been tested to meet accessibility guidelines": leave unticked
  until that has been checked.
- System requirements:
  - Minimum memory 8 GB; recommended 16 GB.
  - Minimum processor: "x64 with AVX2 (Intel or AMD, 2013 or newer)".
  - Hardware: Microphone (recommended, only for recording interviews), Keyboard, Mouse.

## Age ratings (IARC questionnaire)

Category "Productivity / utility" (not a game, not a web browser). Every question about violence,
fear, sex, language, drugs, gambling and so on: no. Users interact or exchange content: no
(sharing a study is a file the user sends themselves). Shares location: no. Digital purchases: no.
Unrestricted internet access: no. The expected result is 3+ / PEGI 3 / Everyone.

## Submission options

**Restricted capability `runFullTrust`** (asked for every desktop app packaged this way):

> Polarity Transcribe is a desktop application (Tauri / WebView2) that transcribes recorded
> research interviews on the user's own computer. It needs full trust to run its bundled FFmpeg
> and speech-recognition engine, to use the GPU through DirectML and Vulkan, to record the
> microphone and the computer's sound (WASAPI loopback) for online interviews, and to open the
> audio files and write the exports the user chooses. No audio or text leaves the computer.

**Restricted capability `unvirtualizedResources`** (file system write virtualisation off):

> The app keeps the user's research data (interview recordings, transcripts and studies) in
> %LOCALAPPDATA%\nl.polarity.transcribe. With write virtualisation on, Windows would delete that
> folder when the app is uninstalled, and with it recordings of which the app holds the only
> copy. Turning it off keeps the user's data when the app is removed or reinstalled, and lets
> users who move from the app's own installer to the Store version keep their studies.

**Notes for certification:**

> No account or sign-in is needed. The first screen offers "Practise": it adds an example study (a
> generated interview with transcript, codes and quotes) so every screen can be tried without your
> own recording. To transcribe a new recording the app first downloads the
> speech-recognition model (about 0.9 GB from huggingface.co) and the small speaker-separation
> model (about 27 MB from github.com), started by the user in the app; after that everything works
> offline. Recording an interview (online or in-room) asks for microphone permission. The app has
> no own updater in the Store build.

## Store listing: English (en-US)

**Product name:** Polarity Transcribe

**Short description** [1,000]:

> Turn recorded research interviews into careful verbatim transcripts, entirely on your own
> computer. Free and open source, for students and researchers.

**Description** [10,000]:

> Polarity Transcribe turns recorded interviews into verbatim transcripts on your own computer.
> No recording, transcript or name ever leaves your device: there is no account, no cloud and no
> telemetry. That makes it a safe choice for research with personal or sensitive data, and easy
> to explain to an ethics committee.
>
> Made for students and researchers who interview people in Dutch, English or one of 28 other
> languages, and who need a transcript they can check, correct, pseudonymise and analyse.
>
> TRANSCRIBE
> • Import audio or video (mp3, m4a, wav, mp4, mov and more), or record an online interview
> (Teams, Zoom, Meet) on two tracks: your microphone and the computer's sound. No meeting bot
> joins the call.
> • Verbatim by default, with fillers, measured pauses and short reactions such as
> [Interviewer: hm-hm]; or a clean reading text.
> • Tells the speakers apart: from a microphone per speaker, from two phones on the table, or from
> their voices, up to eight people in a focus group.
> • Give it names and terms, and it spells them right more often. Uses your graphics card when it can.
>
> CHECK AND CORRECT
> • Click a word to hear it; the text follows playback. Loop, slow down and a voice-clarity
> filter for hard passages, and support for a foot pedal.
> • Words the recogniser was unsure of are highlighted, so you check what matters.
> • Pseudonymise names and places across a whole study, with a key kept apart.
>
> ANALYSE
> • Group interviews in a study with participants, attributes and tags, and search all
> transcripts at once.
> • You code yourself by default. If you want help from a language model (AI), you switch it on per
> study: you copy a pseudonymised text to a service of your choice yourself and decide on every
> proposal. The app never connects to one.
> • Code passages with your own codebook, save quotes, and export quotes as audio fragments in a
> disguised voice.
> • Export to Word, PDF, text, subtitles, CSV and REFI-QDA (ATLAS.ti, MAXQDA, NVivo), and import
> projects back.
>
> PRIVACY
> The only internet connection is the one-time download of the speech-recognition model, which
> you start yourself. After that the app works without a network. A full data-handling statement
> you can hand to a supervisor or ethics committee is linked below.
>
> Try it first with Practise on the first screen: a generated interview with transcript, codes and
> quotes.
>
> Requires a 64-bit processor with AVX2 (Intel or AMD from 2013 onward) and 8 GB of memory. The
> interface is in English and Dutch.

**What's new in this version** [1,500]:

> Version 1.0.1, the first release in the Microsoft Store. Includes an example study to try every feature, recording
> of online interviews on two tracks, coding with your own codebook, and quotes exported as audio
> in a disguised voice.

**Product features** [20 × 200]:

1. Verbatim transcripts of interviews in 30 languages, made entirely on your own computer
2. Nothing leaves your device: no account, no cloud, no telemetry
3. Speakers told apart by microphone, by position or by voice, up to 8 in a focus group
4. Record Teams, Zoom or Meet calls on two tracks, without a meeting bot
5. Click a word to hear it; loop, slow down and a voice-clarity filter
6. Pseudonymise names and places across a whole study
7. Studies with participants, attributes, tags and search across all transcripts
8. Code passages with your own codebook and collect quotes
9. Export to Word, PDF, CSV, subtitles and REFI-QDA (ATLAS.ti, MAXQDA, NVivo)
10. Example study included, so you can try everything before your first interview

**Search terms** [7 × 30 characters]: transcription; interview transcription; speech to text;
qualitative research; offline transcription; verbatim; dictation

**Copyright and trademark info** [200]: © 2026 Polarity Transcribe contributors. MIT License.

**Developed by:** OnPolarity.com

**Additional license terms:** "Free and open source under the MIT License:
https://github.com/bosti-hub/polarity-transcribe/blob/main/LICENSE. Third-party components and
their licences: https://github.com/bosti-hub/polarity-transcribe/blob/main/THIRD-PARTY-NOTICES.md"

## Store listing: Dutch (nl-NL)

**Productnaam:** Polarity Transcribe

**Korte beschrijving** [1.000]:

> Schrijf opgenomen onderzoeksinterviews zorgvuldig en letterlijk uit, helemaal op je eigen
> computer. Gratis en open source, voor studenten en onderzoekers.

**Beschrijving** [10.000]:

> Polarity Transcribe maakt van opgenomen interviews een letterlijk transcript, op je eigen
> computer. Geen opname, transcript of naam verlaat ooit je apparaat: er is geen account, geen
> cloud en geen telemetrie. Daarmee is het een veilige keuze voor onderzoek met persoonlijke of
> gevoelige gegevens, en makkelijk uit te leggen aan een ethische commissie.
>
> Gemaakt voor studenten en onderzoekers die mensen interviewen in het Nederlands, Engels of een
> van 28 andere talen, en die een transcript nodig hebben dat ze kunnen nakijken, verbeteren,
> pseudonimiseren en analyseren.
>
> TRANSCRIBEREN
> • Importeer audio of video (mp3, m4a, wav, mp4, mov en meer), of neem een online interview op
> (Teams, Zoom, Meet) op twee sporen: je microfoon en het geluid van de computer. Er komt geen
> meeting-bot in het gesprek.
> • Standaard letterlijk, met stopwoordjes, gemeten pauzes en korte reacties zoals
> [Interviewer: hm-hm]; of een opgeschoonde leestekst.
> • Houdt de sprekers uit elkaar: met een microfoon per spreker, met twee telefoons op tafel, of
> op stem, tot acht mensen in een focusgroep.
> • Geef namen en termen op, dan worden ze vaker goed gespeld. Gebruikt je videokaart als dat kan.
>
> NAKIJKEN EN VERBETEREN
> • Klik op een woord om het te horen; de tekst loopt mee met het afspelen. Herhalen, vertragen
> en een filter voor slecht verstaanbare stukken, en ondersteuning voor een voetpedaal.
> • Woorden waarover de herkenning twijfelde zijn gemarkeerd, zodat je nakijkt wat ertoe doet.
> • Pseudonimiseer namen en plaatsen in een hele studie, met een sleutel die apart blijft.
>
> ANALYSEREN
> • Bundel interviews in een studie met deelnemers, kenmerken en labels, en doorzoek alle
> transcripten tegelijk.
> • Standaard codeer je zelf. Wil je hulp van een taalmodel (AI), dan zet je dat per studie aan: je
> kopieert zelf een gepseudonimiseerde tekst naar een dienst naar keuze en beslist over elk
> voorstel. De app maakt er nooit verbinding mee.
> • Codeer passages met je eigen codeboek, bewaar citaten, en exporteer citaten als audiofragment
> in een vervormde stem.
> • Exporteer naar Word, PDF, tekst, ondertitels, CSV en REFI-QDA (ATLAS.ti, MAXQDA, NVivo), en
> importeer projecten weer terug.
>
> PRIVACY
> De enige internetverbinding is het eenmalig downloaden van het spraakherkenningsmodel, wat je
> zelf start. Daarna werkt de app zonder netwerk. Een volledige verantwoording van de
> gegevensverwerking, voor je begeleider of ethische commissie, staat in de link hieronder.
>
> Probeer het eerst met Oefenen op het eerste scherm: een gegenereerd (Engelstalig) interview met
> transcript, codes en citaten.
>
> Vereist een 64-bit processor met AVX2 (Intel of AMD vanaf 2013) en 8 GB geheugen. De interface
> is in het Nederlands en Engels.

**Nieuw in deze versie** [1.500]:

> Versie 1.0.1, de eerste in de Microsoft Store. Met een voorbeeldstudie om alles uit te proberen, online
> interviews opnemen op twee sporen, coderen met je eigen codeboek, en citaten als audio met een
> vervormde stem.

**Productkenmerken** [20 × 200]:

1. Letterlijke transcripten van interviews in 30 talen, helemaal op je eigen computer gemaakt
2. Niets verlaat je apparaat: geen account, geen cloud, geen telemetrie
3. Sprekers uit elkaar gehouden op microfoon, positie of stem, tot 8 in een focusgroep
4. Teams-, Zoom- of Meet-gesprekken opnemen op twee sporen, zonder meeting-bot
5. Klik op een woord om het te horen; herhalen, vertragen en een verstaanbaarheidsfilter
6. Namen en plaatsen pseudonimiseren in een hele studie
7. Studies met deelnemers, kenmerken, labels en zoeken in alle transcripten
8. Passages coderen met je eigen codeboek en citaten verzamelen
9. Exporteren naar Word, PDF, CSV, ondertitels en REFI-QDA (ATLAS.ti, MAXQDA, NVivo)
10. Voorbeeldstudie inbegrepen, zodat je alles kunt proberen vóór je eerste interview

**Zoektermen** [7 × 30 tekens]: transcriberen; interview uitwerken; spraak naar tekst;
kwalitatief onderzoek; transcriptie; letterlijk uitschrijven; dicteren

**Copyright en handelsmerk** [200]: © 2026 Polarity Transcribe contributors. MIT-licentie.

**Ontwikkeld door:** OnPolarity.com

**Aanvullende licentievoorwaarden:** "Gratis en open source onder de MIT-licentie:
https://github.com/bosti-hub/polarity-transcribe/blob/main/LICENSE. Onderdelen van derden en hun
licenties: https://github.com/bosti-hub/polarity-transcribe/blob/main/THIRD-PARTY-NOTICES.md"

## Screenshots

At least one, up to ten per language; PNG, 1366 × 768 or larger, each with an optional caption
[200]. Ready in [store/screenshots](store/screenshots) at 1920 × 1080, in this order (`en-…`
for the English listing, `nl-…` for the Dutch one):

| File | Screen | Caption (en) | Bijschrift (nl) |
|------|--------|--------------|-----------------|
| `01-editor` | Editor: transcript, speakers, coded passages, player | Check the transcript while you listen: click any word to hear it | Kijk het transcript na terwijl je luistert: klik op een woord om het te horen |
| `02-analysis` | Study, Analysis tab: passages per code | See every coded passage of a study together, per code | Zie alle gecodeerde passages van een studie bij elkaar, per code |
| `03-codes` | Editor with the codebook panel | Code passages with your own codebook | Codeer passages met je eigen codeboek |
| `04-quotes` | Quotes export: Word, audio fragments, disguised voices | Export quotes to Word, or as audio in a disguised voice | Exporteer citaten naar Word, of als audio in een vervormde stem |
| `05-record` | Recording an online interview | Record online interviews on two tracks, without a meeting bot | Neem online interviews op twee sporen op, zonder meeting-bot |
| `06-welcome` | First start | No cloud, no account: everything stays on your computer | Geen cloud, geen account: alles blijft op je computer |
| `07-batch` | Batch transcription | Turn a whole folder of recordings into text or subtitles, also inside the video | Zet een hele map met opnames om naar tekst of ondertitels, ook in de video zelf |

Last made on 23 December 2026 for 1.0.1; the README shows the English ones. To make them again
after a redesign: `node scripts/screenshots.mjs`. It builds the browser preview with the example
study in it, opens that in a separate, empty Chrome at 1920 × 1080 and clicks to each screen in
both languages; no data of your own is used.
