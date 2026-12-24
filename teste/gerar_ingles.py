"""Gera a fala em inglês do vídeo de demonstração com a voz livre "slt", do Flite, que já vem no ffmpeg.

    python teste/gerar_ingles.py [destino]

Cada frase começa no mesmo instante da sessão gravada que o serviço falso repete, para a dublagem continuar casada com ela.
"""
import array
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

TAXA = 16000
# Começo e duração de cada frase, em segundos.
FRASES = [(0.11, 1.30, 'Good morning, everyone.'), (2.12, 2.65, 'Today we are launching a new model for developers.'),
          (5.56, 3.56, 'It is faster, cheaper, and much better at writing code.'), (9.97, 1.95, "We can't wait to see what you build with it.")]
DURACAO = 12.64


def falar(texto, voz='slt', velocidade=1.0):
    """Amostras de 16 bits em 16 kHz, sem o silêncio das pontas."""
    with tempfile.TemporaryDirectory() as pasta:
        Path(pasta, 'texto.txt').write_text(texto, encoding='ascii')
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', f'flite=voice={voz}:textfile=texto.txt', '-af', f'atempo={velocidade:.4f}',
                        '-ar', str(TAXA), '-ac', '1', '-c:a', 'pcm_s16le', 'fala.wav'], cwd=pasta, check=True)
        som = ler(Path(pasta, 'fala.wav'))
    fortes = [i for i, x in enumerate(som) if abs(x) > 500]
    return som[max(0, fortes[0] - 400):fortes[-1] + 1600]


def ler(arquivo):
    with wave.open(str(arquivo)) as w:
        return array.array('h', w.readframes(w.getnframes()))


def gravar(arquivo, som):
    pico = max(map(abs, som))
    with wave.open(str(arquivo), 'wb') as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(TAXA)
        w.writeframes(array.array('h', (round(x * 26000 / pico) for x in som)).tobytes())
    print(f'{Path(arquivo).name}: {len(som) / TAXA:.1f} s')


def main():
    som = array.array('h', bytes(int(DURACAO * TAXA) * 2))
    for inicio, duracao, texto in FRASES:
        voz = falar(texto)
        voz = falar(texto, velocidade=max(1.0, len(voz) / TAXA / duracao))
        i = int(inicio * TAXA)
        som[i:i + len(voz)] = voz
    gravar(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).with_name('ingles.wav'), som)


if __name__ == '__main__':
    main()
