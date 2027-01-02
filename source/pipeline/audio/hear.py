"""Writes down what it hears with Whisper. It reads {"model": folder, "files": {id: path}} and prints {id: text}."""
import json
import sys

from faster_whisper import WhisperModel

job = json.load(sys.stdin)
model = WhisperModel(job["model"], device="cpu", compute_type="int8")
heard = {}
for name, path in job["files"].items():
    parts, _ = model.transcribe(path, language="nl", beam_size=5, condition_on_previous_text=False)
    heard[name] = " ".join(p.text.strip() for p in parts)
print(json.dumps(heard, ensure_ascii=False))
