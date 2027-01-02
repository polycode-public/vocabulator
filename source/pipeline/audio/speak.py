"""Speaks texts with Piper. It reads {"voice": path, "parts": [{"id", "text", "slow", "noise", "lead"}], "out": folder} and writes one MP3 and one WAV for each part.

An MP3 of 32 kbit/s in one channel plays in each browser of the app. Each part is a stream of its own, so a part that is cut out of the file plays alone.

The voice speaks a word of one syllable badly when it stands alone. So a part with a "lead" is spoken as the end of a sentence, "Het woord is: ik.", and
cut off at the pause. The WAV, which is for the recogniser alone, keeps a lead in front of it, because a recogniser needs more than one syllable too.
"""
import json
import sys
import wave
from pathlib import Path

import lameenc
import numpy as np
from piper_tts import PiperVoice, SynthesisConfig

job = json.load(sys.stdin)
voice, out = PiperVoice.load(job["voice"]), Path(job["out"])
rate, still = voice.config.sample_rate, 0.06


def trim(sound):
    """Takes the silence from both ends and puts the same short one there, so that a tap is heard at once."""
    loud = np.flatnonzero(np.abs(sound.astype(np.int32)) > 250)
    if not len(loud):
        raise SystemExit("a part is silent")
    edge = np.zeros(int(rate * still), np.int16)
    a, b = max(0, loud[0] - rate // 50), min(len(sound), loud[-1] + rate // 12)
    return np.concatenate([edge, sound[a:b], edge])


def say(text, part):
    setting = SynthesisConfig(length_scale=part["slow"], noise_scale=part["noise"], noise_w_scale=part["noise"] * 0.66)
    return np.concatenate([c.audio_int16_array for c in voice.synthesize(text, syn_config=setting)])


def after_pause(sound):
    """The sound after the longest pause in it, or nothing when no pause is long enough."""
    step = rate // 100
    quiet = [np.abs(sound[i : i + step].astype(np.int32)).max() < 300 for i in range(0, len(sound) - step, step)]
    pauses, start = [], None
    for i, q in enumerate(quiet):
        if q and start is None:
            start = i
        elif not q and start is not None:
            if start > rate * 0.25 / step:
                pauses.append((i - start, i))
            start = None
    longest = max(pauses, default=(0, 0))
    return sound[longest[1] * step - step :] if longest[0] >= 8 else None


leads = {}
for part in job["parts"]:
    lead = part.get("lead")
    cut = after_pause(say(f"{lead} {part['text']}", part)) if lead else None
    sound = trim(say(part["text"], part) if cut is None else cut)
    test = sound
    if lead:
        if lead not in leads:
            leads[lead] = say(lead, {"slow": 1, "noise": 0.5})
        test = np.concatenate([leads[lead], np.zeros(rate // 4, np.int16), sound])
    with wave.open(str(out / f"{part['id']}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(test.tobytes())
    mp3 = lameenc.Encoder()
    mp3.set_bit_rate(32)
    mp3.set_in_sample_rate(rate)
    mp3.set_channels(1)
    mp3.set_quality(2)
    mp3.silence()
    (out / f"{part['id']}.mp3").write_bytes(bytes(mp3.encode(sound.tobytes()) + mp3.flush()))
