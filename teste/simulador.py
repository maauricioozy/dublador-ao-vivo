"""Abre o Dublador em modo de simulação, sem chave, sem internet e sem gasto:

    python teste/simulador.py [--porta 8794] [--sem-chave] [--sem-navegador] [--preco 60]

O app é o de verdade; só o serviço do Google é trocado por `gemini_falso.py`. Para experimentar, clique em Começar a
dublar e escolha a guia "Vídeo de demonstração". `--preco` multiplica o preço, para ver os tetos agirem em segundos.
`--porta 0` usa duas portas livres quaisquer.
"""
import atexit
import os
import shutil
import sys
import tempfile
import webbrowser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
# Aberto como programa, usa sempre uma pasta só dele: o gasto de mentira não entra no registro de quem definiu DUBLADOR_DADOS.
if __name__ == '__main__' or 'DUBLADOR_DADOS' not in os.environ:
    os.environ['DUBLADOR_DADOS'] = dados = tempfile.mkdtemp(prefix='dublador-simulacao-')
    atexit.register(shutil.rmtree, dados, ignore_errors=True)

import chave
import gemini_falso
import servidor


def ligar(porta=8794, porta_servico=8795, com_chave=True):
    """Liga o app apontado para o serviço falso. Devolve (servidor do app, serviço falso)."""
    servico = gemini_falso.Servico(porta_servico)
    base = f'127.0.0.1:{servico.server_port}'
    servidor.API = f'http://{base}/v1beta/'
    servidor.WS_URL = f'ws://{base}/ws/BidiGenerateContentConstrained?access_token='
    servidor.SIMULACAO, servidor.SEM_CUSTO = True, False
    chave.usar(gemini_falso.CHAVE if com_chave else '')
    return servidor.Servidor(('127.0.0.1', porta), servidor.Tratador), servico


def opcao(nome, padrao):
    return float(sys.argv[sys.argv.index(nome) + 1]) if nome in sys.argv else padrao


if __name__ == '__main__':
    porta, vezes = int(opcao('--porta', 8794)), opcao('--preco', 1)
    servidor.PRECO_ENTRADA, servidor.PRECO_SAIDA, servidor.PRECO_SEGUNDO = (
        vezes * p for p in (servidor.PRECO_ENTRADA, servidor.PRECO_SAIDA, servidor.PRECO_SEGUNDO))
    app, servico = ligar(porta, porta and porta + 1, '--sem-chave' not in sys.argv)
    print(f'Dublador em simulação: http://127.0.0.1:{app.server_port}')
    print(f'Vídeo de demonstração: http://127.0.0.1:{servico.server_port}/video', flush=True)
    if '--sem-navegador' not in sys.argv:
        webbrowser.open(f'http://127.0.0.1:{servico.server_port}/video')
        webbrowser.open(f'http://127.0.0.1:{app.server_port}')
    app.serve_forever()
