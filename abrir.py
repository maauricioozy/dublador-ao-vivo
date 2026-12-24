"""Abre o Dublador: volta para a janela que já estiver rodando ou liga o servidor local e chama o navegador."""
import http.client
import json
import os
import sys
import time
import webbrowser
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import chave
import servidor

PORTAS = range(8791, 8800)
AQUI = Path(__file__).resolve()


def responde(porta):
    """A porta quando há um Dublador desta versão nela; senão, None."""
    con = http.client.HTTPConnection('127.0.0.1', porta, timeout=0.5)
    try:
        con.request('GET', '/api/config')
        d = json.loads(con.getresponse().read())
        return porta if d.get('versao') == servidor.VERSAO and not d.get('sem_custo') and not d.get('simulacao') else None
    except Exception:
        return None
    finally:
        con.close()


def aberto():
    with ThreadPoolExecutor(len(PORTAS)) as fila:
        return next((p for p in fila.map(responde, PORTAS) if p), None)


def mostrar(porta):
    if not os.environ.get('DUBLADOR_SEM_NAVEGADOR'):
        webbrowser.open(f'http://127.0.0.1:{porta}')


def avisar(texto):
    if sys.platform == 'win32':
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, texto, 'Dublador ao Vivo', 0x30)
    else:
        print(texto, file=sys.stderr)


def servir():
    for porta in PORTAS:
        try:
            http_local = servidor.Servidor(('127.0.0.1', porta), servidor.Tratador)
        except OSError:
            continue
        mostrar(porta)
        http_local.serve_forever()
        return
    avisar('As portas locais 8791 a 8799 estão ocupadas. Feche outro programa que use essas portas e tente de novo.')


def pelo_cofre():
    """Opcional: quem já guarda chaves num cofre próprio cria privado/cofre_local.py com a função abrir(programa).

    Ela devolve a chave em texto, ou o processo que reabriu este programa com `--servir` e a chave na variável
    GEMINI_API_KEY, ou None. Sem esse arquivo, a chave é colada na tela. Devolve True se o Dublador já abriu.
    """
    if chave.ler()[0] or not (AQUI.parent / 'privado' / 'cofre_local.py').is_file():
        return False
    sys.path.insert(0, str(AQUI.parent / 'privado'))
    import cofre_local
    achado = cofre_local.abrir(AQUI)
    if isinstance(achado, str):
        chave.usar(achado, 'cofre')
        return False
    limite = time.monotonic() + 15
    while achado and achado.poll() is None and time.monotonic() < limite:
        if aberto():
            return True
        time.sleep(0.2)
    return False


def main():
    if '--servir' in sys.argv:
        return servir()
    if porta := aberto():
        return mostrar(porta)
    if not pelo_cofre():
        servir()


if __name__ == '__main__':
    try:
        main()
    except Exception as e:       # sem janela de comando, um erro aqui passaria despercebido
        avisar(f'O Dublador não conseguiu abrir.\n\n{type(e).__name__}: {e}')
        sys.exit(1)
