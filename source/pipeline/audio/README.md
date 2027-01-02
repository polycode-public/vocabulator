# The sound of the lists

One program speaks the Dutch of a list, listens to it with a speech recogniser, and writes one MP3 for the list. A person decides about the voice and hears it before it goes to learners. Nobody who speaks Dutch has heard these files yet.

## The voice

The choice is **pim**, a voice of the Netherlands for [Piper](https://huggingface.co/rhasspy/piper-voices). It runs without a graphics card, and its model is pinned by a commit and a SHA-256 in `voices.json`.

Three voices of the Netherlands passed. May we store the sound and give it to the public for free, in a non-commercial app? Yes for all three, as far as their cards say. Each was read on 2 January 2027.

| Voice | Licence of the model | Recordings that it learned from | Sentences understood at the first try |
|---|---|---|---|
| **pim** | MIT: "license: mit", on [the page of the voices](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/README.md) | CC0: "License: CC0", on [its card](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/nl/nl_NL/pim/medium/MODEL_CARD) | 92 of 93 |
| ronnie | The same | CC0, on [its card](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/nl/nl_NL/ronnie/medium/MODEL_CARD) | about 84 of 93 |
| alex | The same | CC0, on [its card](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/nl/nl_NL/alex/medium/MODEL_CARD) | about 71 of 93. It speaks a third faster |

All three started from the voice rdh, which is Flemish and CC0 too: "Finetuned from the rdh base model (medium quality; nl_BE, one Flemish speaker, CC0)". CC0 asks for nothing, and MIT asks for its notice with the model. We give nobody the model.

The recordings have pages of their own. The coordinator of this work read them on 2 January 2027. [OHF-Voice/voice-datasets](https://github.com/OHF-Voice/voice-datasets): "These datasets are licensed under CC0 (public domain)", and it asks to be named, so `LICENSES.md` names it. [r-dh/dutch-vl-tts](https://github.com/r-dh/dutch-vl-tts) is under CC0-1.0.

Two others were read and left out: [mls](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/nl/nl_NL/mls/medium/MODEL_CARD) learned from 52 readers of [audiobooks](http://openslr.org/94/) under CC BY 4.0, and [facebook/mms-tts-nld](https://huggingface.co/facebook/mms-tts-nld) is under CC BY-NC 4.0, which is stricter than we need.

The programs are piper-tts 1.9.3 (GPL-3.0) and faster-whisper 1.2.1 (MIT). They run on our machine and go to nobody.

## Make the sound of a list

You need [uv](https://docs.astral.sh/uv/). The first run downloads 1.7 GB.

```bash
node pipeline/audio/make.mjs hello family
```

It writes:

| File | What it is |
|---|---|
| `pipeline/downloads/audio/nl-NL-<list>.mp3` | The sound. Git ignores it |
| `manifest.json` | One entry for each file, in the form of `large/manifest.json` |
| `heard.json` | What was understood, and each part that was not |

## Put it on the site

1. Make the release `audio-1` of this repository with the MP3 files as its assets.
2. Copy the entries of `manifest.json` into `large/manifest.json`.

The build then puts the sound in the catalogue, and the deploy puts the files on the site. Until step 2 the app has no sound and works as before. The build stops when a sound says other texts than its list.

## How it speaks and listens

- **Figures.** `spoken.mjs` writes them as words: 14:30 is "half drie", € 2,50 is "twee euro vijftig", and 06 is "nul zes".
- **Words that the voice says wrong.** `forVoice` gives it another spelling: "T-shirt" is "tiesjurt", "buschauffeur" is "bus sjofeur", and "wonen" is "woonen".
- **Words.** The voice speaks one syllable badly alone. So it says "Het woord is: ik.", and the program cuts at the pause.
- **The check.** Whisper large v3 turbo writes each part down. Figures and words are one, and so are two spellings of a name. A few words sound the same and have two spellings ("een thee" and "een T"), and nobody can hear the t of "stopt deze". Another Dutch word is a fault. A part that fails is spoken again, five times at most, with another speed or a calmer voice. A word or a sentence that is never understood stays out of the file, and the app then uses a voice of the device. A list passes when at most one of its sentences is not understood.
- **The file.** MP3 with 32 kbit/s in one channel, about 200 kB for a list. Safari 16.4, Firefox 113 and Chrome 113 play it. A tag in front has the place of each part, and a part that is cut out plays alone.

## What was understood

106 of the 106 lists have their sound, 27.1 MB together. 1,779 of 1,792 sentences (99.3%) and 2,075 of 2,085 words are understood. `heard.json` has the numbers of each list, as the machine that made it heard them.

A word or a sentence that is left out has no recording, and the app uses a voice of the device. A sentence of a passage is in, because the passage plays as one.

| List | Part | Text | Heard | In the file? |
|---|---|---|---|---|
| numbers | w.young | jong | Het woord is Jom. | Left out |
| clothes | w.blouse | de bloes | Het woord is de blues. | Left out |
| city | w.village | het dorp | Het woord is het toorp. | Left out |
| holiday | p3 | Na twaalf uur schijnt de zon en gaan we naar het strand. | Na het 12 uur schijnt de zon en gaan we naar het strand. | In |
| compare | s5 | Onze slaapkamer is smal, dus we willen het kleinste bed. | Onze slaapkamer is mal, dus we willen het kleinste bed. | Left out |
| childhood | w.experience | beleven | Het woord is, we leven. | Left out |
| kitchen | s10 | Eerst bak ik de kip, daarna doe ik de kruiden erover. | Eerst pak ik de kip, daarna doe ik de kruiden erover. | Left out |
| newhome | p7 | Met vriendelijke groet, Chidi Smit | Met vriendelijke groet, C.D. Smith. | In |
| chat | w.oh-well | och | Het woord is oog. | Left out |
| chat | s8 | Ik versta Tom niet goed aan de telefoon. | Ik versta het dom niet goed aan de telefoon. | Left out |
| goodnews | w.gosh | jee | Het woord is je. | Left out |
| dutchfood | w.hunger | de honger | Het woord is, de hommer. | Left out |
| knights | w.shield | het schild | Het woord is, het scheelt. | Left out |
| treasure | s8 | De koning beloonde Roy met duizend goudstukken. | De koning beloonde rooi met 1000 goudstukken. | Left out |
| ship | s2 | Het schip voer ’s nachts stil over zee. | Het schip voers nacht stil over zee. | Left out |
| hallway | w.plate-noun | het bord | Het woord is het boord. | Left out |
| hallway | p8 | Het is van ijzer en het ligt in de gang, omdat het buiten regent. | Het is van ijzer en het licht in de gang, omdat het buiten regent. | In |
| sadnews | p1 | Beste mevrouw Visser, Gisteren hoorde ik het droevige bericht dat uw man is gestorven. | Beste mevrouw Visser, gisteren hoorde ik het toevige bericht dat uw man is gestorven. | In |
| monastery | p2 | Elke dag kookte ze soep voor de bedelaars. | Elke dag kookten ze soep voor de bedelaars. | In |
| carriage | p3 | Terwijl de koetsier een lied zong, maakte het paard een lelijke val. | Terwijl de koetsier een lietsom maakte het paard een lelijke val. | In |
| dream | s4 | Een gouden straal verlichtte de donkere kamer. | Een gouden straal verlichte de donkere kamer. | Left out |
| marsh | w.peer | turen | Het woord is duren. | Left out |
| vampire | s10 | De ridder sprong naar voren en onthoofdde het monster. | De ridders sprongen naar voren en onthoofden het monster. | Left out |

One list takes two to three minutes on a machine with 4 processors, when several lists go in one call: 12 lists took 36 minutes. One list in a call of its own takes up to four minutes, because the recogniser starts again each time.
