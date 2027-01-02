# Large files

These files are too large for git. `manifest.json` names each one, and the deploy puts it on the site.

## The manifest

| Field | What it is |
|---|---|
| `name` | The name, with its folder. On the site it gets ten digits of the hash: `large/speech/ort-wasm-simd-threaded.4b884c203b.wasm.gz` |
| `type` | The content type. It is the one of `source/publish/types.mjs` |
| `size`, `sha256` | Of the file as its author made it |
| `licence` | The SPDX name |
| `from` | The https address, with a version in it: a commit, a package version, a tag or a release of this repository |
| `gzip` | Only for a file that the site holds packed: about how many bytes a device takes |

`files.mjs` checks the manifest and gives the name on the site (`siteName`). `download.js` takes a file, goes on after a cut, unpacks it and checks the hash. It runs in the browser and in the deploy.

To add a file, add its entry. For the audio of the lists, make a GitHub release of this repository with the files as its assets, and give the address of each asset. To change a file, change its entry: the new one gets a new name, and the old one stays on the site.

CloudFront packs no file over 10 MB. The runtime and the model are packed here, so a device takes 53 MB in place of 94 MB.

## The speech model for Dutch

Read at its source on 2 January 2027: [onnx-community](https://huggingface.co/onnx-community), [ggerganov/whisper.cpp](https://huggingface.co/ggerganov/whisper.cpp), [Transformers.js 4.4.0](https://www.npmjs.com/package/@huggingface/transformers), [ONNX Runtime Web 1.31.1](https://www.npmjs.com/package/onnxruntime-web).

The choice is **Whisper base with more Dutch in 8 bits, with Transformers.js on ONNX Runtime Web, in WebAssembly with one thread**. The model is [GerwinVanGiessen/whisper-base-nl-1](https://huggingface.co/GerwinVanGiessen/whisper-base-nl-1), which is Whisper base trained on the Dutch of Common Voice 17.0.

Each model heard the 40 shortest Dutch sentences, of 2 to 3 seconds, from [MInDS-14](https://huggingface.co/datasets/PolyAI/minds14) (CC BY 4.0). They are recordings of a telephone, so a good microphone gives a better result. The machine has 4 processors and no graphics card. A telephone is slower.

| Model, 8 bits | To download, packed | Seconds for a sentence | More memory, at most | Words wrong | Sentences whole |
|---|---|---|---|---|---|
| Whisper tiny | 32 MB | 1.5 | 626 MB | 111% | 0 of 40 |
| Whisper base | 55 MB | 2.9 | 653 MB | 40% | 7 of 40 |
| **Whisper base with more Dutch** | **53 MB** | **3.5** | **787 MB** | **28%** | **13 of 40** |
| Whisper small | 169 MB | 9.4 | 1,130 MB | 28% | 12 of 40 |

Words wrong can be over 100%, because tiny repeats words that nobody said. The sizes have the runtime in them. The chosen model ran on another day than the rest. On that day Whisper base took 3.4 seconds and 705 MB, so the two are as fast as each other.

The chosen files, with `try.mjs`, under the policy of the site:

| Engine | Ready in | Seconds for a sentence | More memory, at most | Words wrong | Sentences whole |
|---|---|---|---|---|---|
| Chromium 161 | 2.0 s | 3.5 | 787 MB | 28% | 13 of 40 |
| Firefox 162 | 2.1 s | 3.7 | 710 MB | 28% | 13 of 40 |
| WebKit 27.2 | 2.3 s | 3.4 | 738 MB | 28% | 13 of 40 |

What it heard:

| Said | Heard |
|---|---|
| Ik wil een rekening betalen | Ik wil een rekening betalen. |
| Ik heb een vraag over een nieuwe lening | Ik heb een vraag over een nieuwe lening. |
| Ik wil mijn adres wijzigen | Ik wil mijn alleres wijzigen. |
| blokkeer mijn kaart | Bloqueer me kaart. |
| Ik wil mijn saldo zien | Ik wil mijzelf dozen. |

**This model is not good enough to mark a spoken answer as wrong.** It gets 3 words in 10 wrong, also when a native speaker talks. Use it to show what it heard, and let the learner decide.

### Where the model comes from

Read at its source on 2 January 2027:

- The card of [the model](https://huggingface.co/GerwinVanGiessen/whisper-base-nl-1) says Apache-2.0. It names Whisper base of OpenAI, Apache-2.0 too, and the data Common Voice 17.0. The card is short: it says nothing about how the data was chosen.
- The [terms of Common Voice](https://commonvoice.mozilla.org/en/terms) put the recordings under CC0. Mozilla asks that nobody gives the recordings themselves to others. This site has none of them.

So we may give the model to the public, with the text of the Apache License and a word on what we changed. Both are in the release beside the files.

Nobody offers the model as ONNX, so `convert.py` makes it. It takes the source at one commit, checks each file by its SHA-256, and gives the same two files each time on Linux with an x86 processor:

```bash
python3 -m venv <folder>
```
```bash
<folder>/bin/pip install -r source/large/requirements.txt
```
```bash
<folder>/bin/python source/large/convert.py <new folder for the files>
```

The files are the assets of the release `speech-1` of this repository. The word table and the settings are the same as those of Whisper base, so the other entries of the manifest stay.

These forms were tried, each in Chromium:

| Form of the weights | To download, packed | Words wrong | Sentences whole |
|---|---|---|---|
| 8 bits | 57 MB | 27% | 12 of 40 |
| **7 of the 8 bits** | **53 MB** | **28%** | **13 of 40** |
| 8 bits, with a scale for each channel | 69 MB | 27% | 13 of 40 |

[renesteeman/whisper-base-dutch-25](https://huggingface.co/renesteeman/whisper-base-dutch-25), Apache-2.0, got 32% of the words wrong in PyTorch, so it was not converted.

### Why the others are not here

- **whisper.cpp** has no WebAssembly file to download. We would have to build it with Emscripten, and its example is made for more threads. More threads need a page that is isolated from other origins, and the YouTube player cannot be in such a page.
- **WebGPU** needs a runtime of 29 MB in place of 15 MB, and it is not in every browser that we support.
- **Other forms of base**: a decoder in 4 bits is twice as large. An encoder in 32 bits is 33 MB more to download and gets the same number of words.

### What the browsers need

ONNX Runtime Web needs WebAssembly SIMD, which Safari has from 16.4. For Safari below 26, Transformers.js itself chooses this same form of the runtime. Chrome 97, Firefox 102 and Safari 16 know `'wasm-unsafe-eval'`. The trial ran in the newest engines. Nobody has tried Safari 16.4 or a real telephone yet, and a telephone with little memory can close the page.

### What the browsers do themselves

Read on 2 January 2027. "Not stated" means that no page that was read settles it. The app uses the recogniser of the browser where there is one, and the model where there is none on the device.

| | Chrome | Edge | Firefox | Safari |
|---|---|---|---|---|
| Has `SpeechRecognition` | [From 25, in part](https://caniuse.com/speech-recognition) | [No](https://caniuse.com/speech-recognition). A form of it is [behind a flag](https://learn.microsoft.com/en-us/microsoft-edge/web-platform/speech-recognition-api) | [Planned from 161, on a desktop](https://groups.google.com/a/mozilla.org/g/dev-platform/c/6f4l8P9hO6o) | [From 14.1, in part](https://caniuse.com/speech-recognition) |
| Listens on the device | [From 139](https://caniuse.com/mdn-api_speechrecognition_processlocally), on a desktop [and not on Android](https://groups.google.com/a/chromium.org/g/blink-dev/c/P8P-x7AnC6I) | From 150 in Canary and Dev, behind that flag | Yes, and in no other way | Not stated |
| Dutch on the device | Not stated | No. It has six other languages | Not stated | Not stated |
| Who gets the sound otherwise | Not stated | Not stated | Nobody | Not stated |

By [MDN](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally), a browser can choose to send the sound away unless the page asks for the device alone. So the app says that the browser can send the voice to the company that makes it, and asks for a consent first.

### Try it again

The folder has `x.wav` (one channel, 16,000 samples a second, 16 bits) and `x.txt` for each sentence.

```bash
npm --prefix source ci
```
```bash
node source/large/try.mjs <folder>
```

`speech-worker.js` is the worker that runs the model. The app can use it as it is.

## What the transfer costs

The price of CloudFront in Europe is $0.085 for a GB and $0.012 for 10,000 requests ([price list](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonCloudFront/current/index.json) of 18 December 2026). Each month, 1 TB and 10 million requests are free ([CloudFront FAQ](https://aws.amazon.com/cloudfront/faqs/)).

| For 1,000 learners | Transfer | At the list price |
|---|---|---|
| The speech model, one time | 53 GB | $4.49 |
| The audio of 105 lists, 27 MB | 27 GB | $2.30 |
| About 120 requests each | | $0.14 |
| Together | 80 GB | $6.93 |

In a month with 1,000 new learners this is under the free 1 TB, so it costs nothing. The free part is enough for about 12,500 new learners in one month, when nothing else uses it.
