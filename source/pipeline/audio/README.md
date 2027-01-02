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

**One thing was not read.** The cards name github.com/OHF-Voice/voice-datasets and github.com/r-dh/dutch-vl-tts as the places of the recordings. The machine that did this work has no access to them, so the word CC0 comes from the cards alone. A person should open both pages once.

Two others were read and left out: [mls](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/nl/nl_NL/mls/medium/MODEL_CARD) learned from 52 readers of [audiobooks](http://openslr.org/94/) under CC BY 4.0, and [facebook/mms-tts-nld](https://huggingface.co/facebook/mms-tts-nld) is under CC BY-NC 4.0, which is stricter than we need.

The programs are piper-tts 1.9.3 (GPL-3.0) and faster-whisper 1.2.1 (MIT). They run on our machine and go to nobody. `docs-out/con10a/` has five samples of each voice.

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
- **Words.** The voice speaks one syllable badly alone. So it says "Het woord is: ik.", and the program cuts at the pause.
- **The check.** Whisper large v3 turbo writes each part down. Figures and words are one, and so are two spellings of a name. Another Dutch word is a fault. A part that fails is spoken again, five times at most, with another speed or a calmer voice.
- **The file.** MP3 with 32 kbit/s in one channel, about 200 kB for a list. Safari 16.4, Firefox 113 and Chrome 113 play it. A tag in front has the place of each part, and a part that is cut out plays alone.

## The lists 7 to 12

| List | Sentences understood | Words understood |
|---|---|---|
| hello | 15 of 15 | 21 of 21 |
| family | 16 of 16 | 20 of 20 |
| cafe | 14 of 15 | 20 of 20 |
| numbers | 15 of 15 | 23 of 24 |
| week | 16 of 16 | 24 of 24 |
| clock | 16 of 16 | 20 of 20 |
| All | 92 of 93 (99%) | 128 of 129 |

Two parts need an ear: "Voor mij een thee, alsjeblieft." in cafe, heard as "een T", which sounds the same, and the word "jong" in numbers, heard as "jom".
