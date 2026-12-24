"""Guarda a chave do Gemini só neste computador.

No Windows, a chave é cifrada com a conta do usuário (DPAPI): o arquivo copiado para outro computador, ou aberto por
outra conta, não serve para nada. Nos outros sistemas ela fica num arquivo que só o dono consegue ler.

Quem preferir pode usar a variável de ambiente GEMINI_API_KEY no lugar do arquivo.
"""
import os
import re
import sys
from pathlib import Path

FORMATO = re.compile(r'[\x21-\x7e]{20,300}')

# Sai do ambiente assim que é lida: o navegador aberto pelo app não deve herdar a chave.
_do_ambiente = os.environ.pop('GEMINI_API_KEY', '').strip()
_origem_do_ambiente = os.environ.pop('DUBLADOR_ORIGEM_CHAVE', 'variavel')


def pasta():
    return Path(os.environ.get('DUBLADOR_DADOS') or Path.home() / '.dublador-ao-vivo')


def usar(valor, origem='variavel'):
    """Usa uma chave que já está na memória, sem gravar nada."""
    global _do_ambiente, _origem_do_ambiente
    _do_ambiente, _origem_do_ambiente = valor, origem


def _dpapi(funcao, dados):
    import ctypes
    from ctypes import wintypes

    class Bloco(ctypes.Structure):
        _fields_ = [('n', wintypes.DWORD), ('p', ctypes.POINTER(ctypes.c_char))]

    entrada, saida = Bloco(len(dados), ctypes.create_string_buffer(dados, len(dados))), Bloco()
    sem_janela = 1
    if not getattr(ctypes.windll.crypt32, funcao)(ctypes.byref(entrada), None, None, None, None, sem_janela,
                                                  ctypes.byref(saida)):
        raise OSError('o Windows não abriu a chave guardada')
    try:
        return ctypes.string_at(saida.p, saida.n)
    finally:
        livre = ctypes.windll.kernel32.LocalFree
        livre.argtypes = [ctypes.c_void_p]
        livre(saida.p)


def ler():
    """(chave, origem). A origem é 'variavel', 'cofre', 'guardada', 'ilegivel' ou None."""
    if _do_ambiente:
        return _do_ambiente, _origem_do_ambiente
    try:
        bruto = (pasta() / 'chave.bin').read_bytes()
    except OSError:
        return None, None
    try:
        valor = (_dpapi('CryptUnprotectData', bruto) if sys.platform == 'win32' else bruto).decode('ascii')
    except (OSError, UnicodeDecodeError):
        return None, 'ilegivel'
    return valor, 'guardada'


def guardar(valor):
    pasta().mkdir(parents=True, exist_ok=True)
    dados = valor.encode('ascii')
    if sys.platform == 'win32':
        dados = _dpapi('CryptProtectData', dados)
    novo = pasta() / 'chave.novo'
    with os.fdopen(os.open(novo, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'wb') as f:
        f.write(dados)
    novo.replace(pasta() / 'chave.bin')


def apagar():
    (pasta() / 'chave.bin').unlink(missing_ok=True)
