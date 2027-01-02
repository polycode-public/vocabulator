# Makes the speech model of the manifest: Whisper base that somebody trained on more Dutch, as ONNX in 8 bits.
#   python3 -m venv <folder> && <folder>/bin/pip install -r source/large/requirements.txt
#   <folder>/bin/python source/large/convert.py <new folder for the files> [folder with the files of SOURCE]
# It gives the same files each time, and stops when a file differs. Hugging Face lets an address take only so many files in an hour, so a
# second run can use the files of the first. The word table and the settings of the model are those of Whisper base, which the manifest has already.
import hashlib
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen

from onnxruntime.quantization import QuantType, quantize_dynamic
from optimum.exporters.onnx import main_export


def sums(text):
    """Reads lines in the form of sha256sum. A scan for secrets takes a sum for a key when it stands after a name with “token” in it."""
    return {name: digest for digest, name in map(str.split, text.strip().splitlines())}


SOURCE = 'https://huggingface.co/GerwinVanGiessen/whisper-base-nl-1/resolve/43cd00532c9a50220529215ef28349c9a684f269/'
FILES = sums('''
19fb43a2c1864336324ff744ab7565fd46dfde5b5fd9b8189ccaf930ab74fd2e  config.json
5fb46a6888e69bc1ba961ecf990741e2e8dd52a57c36344197744914839fb9b8  generation_config.json
86c752c0f26ae2cc92699a1805eb66366b01c9260b7d31c7bd142d6b9e56017a  preprocessor_config.json
8093b880503a60ceaaaa808c6006cbbb21c037b7a200b22362554d29efcd6aed  tokenizer_config.json
40a31d8bd67dd6b8a8c7531b30595557adbadad6578a2f657c60bcffca7feabd  vocab.json
0b4a5df397fd681b15714777a7ce4af868bac7591eccde0f124b628dce9fba64  merges.txt
8a5856a00b438f6fc40d2c6d9d93fea54f2c169bdc817a58d1feddb9ac96302e  added_tokens.json
aa84bd013194e2bf2450397e49e656d8b8d9e1f971c0f1702409870b2cf14106  special_tokens_map.json
6c40cc36b4bb9c5aa8be0ff9023ea4e78a3ab718b3490a1d9cd3cb7ec56f130f  normalizer.json
97f302c032adcdad4d617c1e3aa1ba15cabbd8a4fa4b8cd0d04d3aedd0a3cf3f  model.safetensors
''')
MADE = sums('''
71232365b62abbc8a7790f7cf518e668e064438c1967f45fe2edec8b1123631b  encoder_model_uint8.onnx
f4582e95d4f15bd096ef779c7f436dc07eef21ed5e17eceba13ab0a91a4b6ce5  decoder_model_merged_uint8.onnx
''')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main(out, have=None):
    out.mkdir(parents=True)
    with TemporaryDirectory() as folder:
        model, whole = Path(folder, 'model'), Path(folder, 'onnx')
        model.mkdir()
        for name, wanted in FILES.items():
            (model / name).write_bytes((have / name).read_bytes() if have else urlopen(SOURCE + name).read())
            if digest(model / name) != wanted:
                sys.exit(f'{name} is not the file that was converted before')
        main_export(str(model), output=whole, task='automatic-speech-recognition-with-past', device='cpu', dtype='fp32', do_validation=False, local_files_only=True)
        for name in ('encoder_model', 'decoder_model_merged'):
            # Seven of the eight bits. It hears as many words, and the packed files are 5 MB smaller.
            quantize_dynamic(whole / f'{name}.onnx', out / f'{name}_uint8.onnx', weight_type=QuantType.QUInt8, reduce_range=True, extra_options={'EnableSubgraph': True, 'MatMulConstBOnly': True})
    for name, wanted in MADE.items():
        found = digest(out / name)
        print(found, (out / name).stat().st_size, name)
        if found != wanted:
            sys.exit(f'{name} differs from the file of the manifest')


if __name__ == '__main__':
    if len(sys.argv) not in (2, 3):
        sys.exit('Give a new folder for the files, and the folder of the source when you have it')
    # The tools walk through sets of names, and Python gives a set another order in each run unless the seed is fixed.
    if os.environ.get('PYTHONHASHSEED') != '0':
        os.execve(sys.executable, [sys.executable, *sys.argv], {**os.environ, 'PYTHONHASHSEED': '0'})
    main(*map(Path, sys.argv[1:]))
