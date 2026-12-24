"""Servidor local do Dublador ao Vivo.

Entrega a página, guarda a chave longe do navegador e troca a chave por credenciais temporárias, uma por conexão. O som
não passa por aqui: vai do navegador direto para o Google. Atende só este computador (127.0.0.1).
"""
import copy
import json
import math
import os
import re
import ssl
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import chave

VERSAO = '3.1.0'
PORTA = int(os.environ.get('DUBLADOR_PORTA', '8791'))
WEB = Path(__file__).resolve().parent / 'web'
SEM_CUSTO = os.environ.get('DUBLADOR_SEM_CUSTO') == '1'   # prévia: a página abre, mas nada é pedido ao Google
SIMULACAO = False                                          # os testes trocam o Google por um serviço local

API = 'https://generativelanguage.googleapis.com/v1beta/'
WS_URL = ('wss://generativelanguage.googleapis.com/ws/'
          'google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=')

# Dólares por milhão de tokens de áudio, e 25 tokens por segundo: https://ai.google.dev/gemini-api/docs/pricing
MODELOS = {'principal': 'gemini-4-live-translate', 'reserva': 'gemini-3.5-live-translate-preview'}
PRECO_ENTRADA, PRECO_SAIDA = 3.50 * 25 / 1e6, 21.00 * 25 / 1e6   # por segundo de som; os dois modelos custam o mesmo
PRECO_SEGUNDO = PRECO_ENTRADA + PRECO_SAIDA

TETOS_SESSAO = (0.25, 0.5, 1, 2, 5, 10)
TETOS_MES = (2, 5, 10, 20, 50, 100)
# Vozes brasileiras da biblioteca do Google (GET /v1beta/voices?type=prebuilt&language_code=pt-BR).
VOZES = {'imitar': None, 'feminina': 'pt-br-training-12', 'masculina': 'pt-br-training-1'}
PADRAO = {'teto_sessao': 1, 'teto_mes': 10, 'voz': 'imitar'}

VALIDADE_MAX = 62 * 60   # segundos; o serviço encerra a conexão aos 60 minutos
MARGEM = 90              # sobra na validade, para a página parar antes de a credencial vencer
SEM_NOTICIA = 45         # segundos sem contato até outra janela poder começar

ESTATICOS = {'/': ('index.html', 'text/html; charset=utf-8'),
             '/comparativo': ('comparativo.html', 'text/html; charset=utf-8'),
             '/estilo.css': ('estilo.css', 'text/css; charset=utf-8'),
             **{f'/{n}.js': (f'{n}.js', 'text/javascript; charset=utf-8') for n in ('app', 'sessao', 'captura', 'tocador')},
             **{f'/{n}.woff2': (f'{n}.woff2', 'font/woff2') for n in ('hanken', 'b612')}}

trava = threading.RLock()
sessao = {'id': None, 'visto': 0.0, 'encerrada': None}
desvio = 0.0             # segundos que o relógio do Google está à frente do relógio deste computador


class Falha(Exception):
    """Erro com um código para a página e um texto para a pessoa. Nunca leva a resposta do Google junto."""

    def __init__(self, codigo, texto, http=502):
        super().__init__(codigo)
        self.codigo, self.texto, self.http = codigo, texto, http


# ---------------------------------------------------------------------- ajustes e gasto

class Registro:
    """Ajustes e gasto estimado de cada mês, num arquivo pequeno na pasta de dados."""

    def __init__(self):
        self.ajustes, self.gasto, self.sessoes = dict(PADRAO), {}, {}
        try:
            d = json.loads(self.arquivo().read_text(encoding='utf-8'))
            self.ajustes.update({k: v for k, v in d['ajustes'].items() if self.vale(k, v)})
            self.gasto = {str(k): float(v) for k, v in d['gasto'].items()}
            self.sessoes = {str(k): float(v) for k, v in d['sessoes'].items()}
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            pass

    @staticmethod
    def arquivo():
        return chave.pasta() / 'dados.json'

    @staticmethod
    def vale(nome, valor):
        opcoes = {'teto_sessao': TETOS_SESSAO, 'teto_mes': TETOS_MES, 'voz': tuple(VOZES)}
        return not isinstance(valor, bool) and valor in opcoes.get(nome, ())

    def gravar(self):
        chave.pasta().mkdir(parents=True, exist_ok=True)
        novo = self.arquivo().with_suffix('.novo')
        dados = {'ajustes': self.ajustes, 'gasto': self.gasto, 'sessoes': self.sessoes}
        novo.write_text(json.dumps(dados, indent=2), encoding='utf-8')
        novo.replace(self.arquivo())

    def ajustar(self, pedido):
        novos = {k: v for k, v in pedido.items() if k in PADRAO}
        if not novos or not all(self.vale(k, v) for k, v in novos.items()):
            raise Falha('pedido', 'Ajuste inválido.', 400)
        self.ajustes.update(novos)
        self.gravar()

    def do_mes(self):
        return self.gasto.get(time.strftime('%Y-%m'), 0.0)

    def da_sessao(self, sid):
        return self.sessoes.get(sid, 0.0)

    def somar(self, sid, total):
        """Leva ao mês só o que esta sessão ainda não tinha somado.

        Os dois números vão juntos para o arquivo. Se o programa fechar no meio de uma sessão, a conta segue do ponto certo.
        """
        if total > self.da_sessao(sid):
            mes = time.strftime('%Y-%m')
            self.gasto[mes] = round(self.gasto.get(mes, 0.0) + total - self.da_sessao(sid), 6)
            self.sessoes.pop(sid, None)
            self.sessoes = dict([*self.sessoes.items(), (sid, total)][-5:])      # bastam as últimas
            try:
                self.gravar()
            except OSError:      # antivírus com o arquivo aberto, por exemplo: o valor segue na próxima gravação
                pass


registro = Registro()


# ---------------------------------------------------------------------- conversa com o Google

def pedir_google(valor, metodo, caminho, corpo=None, de_novo=True):
    dados = None if corpo is None else json.dumps(corpo).encode()
    pedido = urllib.request.Request(API + caminho, data=dados, method=metodo,
                                    headers={'x-goog-api-key': valor, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(pedido, timeout=10) as r:
            acertar_relogio(r.headers)
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        with e:                                             # a resposta de erro também precisa ser fechada
            acertar_relogio(e.headers)
            raise traduzir_erro(e) from None
    except (OSError, ValueError) as e:
        if not isinstance(getattr(e, 'reason', None), ssl.SSLCertVerificationError):
            raise Falha('rede', 'Sem resposta do Google. Confira a internet.') from None
        if not de_novo:
            raise Falha('rede', 'O computador não reconheceu o certificado do Google. Confira a data e a hora.') from None
        buscar_certificado()
        return pedir_google(valor, metodo, caminho, corpo, de_novo=False)


def buscar_certificado():
    """O Windows só baixa parte dos certificados quando um programa dele precisa, e o Python não provoca isso.

    Num computador novo, uma visita com o curl do próprio Windows resolve. Nada da pessoa vai nesse pedido.
    """
    if sys.platform != 'win32':
        return
    curl = Path(os.environ.get('SystemRoot', 'C:/Windows'), 'System32', 'curl.exe')
    try:
        subprocess.run([str(curl), '--silent', '--max-time', '8', '--output', 'NUL', API],
                       stdin=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW)
    except OSError:
        pass


def acertar_relogio(cabecalhos):
    global desvio
    try:
        desvio = parsedate_to_datetime(cabecalhos['Date']).timestamp() - time.time()
    except (TypeError, ValueError):
        pass


def traduzir_erro(e):
    """Lê só o tipo do erro. O texto do Google é descartado, porque pode repetir dados do pedido."""
    try:
        erro = json.loads(e.read(20000))['error']
        tipo = ' '.join([str(erro.get('status')), *(str(d.get('reason')) for d in erro.get('details', []))])
        invalida = 'api key' in str(erro.get('message', '')).lower()
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        tipo, invalida = '', False
    if e.code in (401, 403) or 'API_KEY' in tipo or (e.code == 400 and invalida):
        return Falha('chave_recusada', 'O Google recusou a chave. Confira se ela foi copiada inteira e se está ativa.')
    if e.code == 404:
        return Falha('modelo', 'O Google ainda não liberou este modelo de tradução para a sua chave.')
    if e.code == 429:
        return Falha('cota', 'O Google limitou o uso desta chave por enquanto.')
    if e.code == 400:
        return Falha('recusado', 'O Google não aceitou o pedido para a sua conta ou região.')
    return Falha('rede', 'O serviço do Google está instável.')


def montar_setup(reserva, sem_voz=False):
    geracao = {'responseModalities': ['AUDIO'],
               'translationConfig': {'targetLanguageCode': 'pt-BR', 'echoTargetLanguage': False}}
    voz = VOZES[registro.ajustes['voz']]
    if voz and not reserva and not sem_voz:
        geracao['speechConfig'] = {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': voz}}}
    return {'model': 'models/' + MODELOS['reserva' if reserva else 'principal'], 'generationConfig': geracao,
            'inputAudioTranscription': {}, 'outputAudioTranscription': {}}


def criar_credencial(valor, segundos, setup, de_novo=True):
    vence, usado = int(time.time() + segundos), desvio
    quando = datetime.fromtimestamp(vence + usado, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    try:
        nome = pedir_google(valor, 'POST', 'auth_tokens', {'uses': 1, 'expireTime': quando, 'newSessionExpireTime': quando,
                                                           'bidiGenerateContentSetup': setup}).get('name')
    except Falha as f:
        # Com o relógio deste computador errado, a credencial nasce vencida. A resposta trouxe a hora certa: tenta de novo.
        if de_novo and f.codigo == 'recusado' and abs(desvio - usado) > 30:
            return criar_credencial(valor, segundos, setup, de_novo=False)
        raise
    if not isinstance(nome, str) or not re.fullmatch(r'[\w./+=~-]{10,400}', nome):
        raise Falha('rede', 'O Google mandou uma resposta inesperada.')
    return nome, vence


# ---------------------------------------------------------------------- regras

def saldos():
    """Quanto ainda dá para gastar nesta sessão e neste mês, em dólares."""
    return registro.ajustes['teto_sessao'] - registro.da_sessao(sessao['id']), registro.ajustes['teto_mes'] - registro.do_mes()


def viva():
    return sessao['id'] and time.monotonic() - sessao['visto'] < SEM_NOTICIA


def contabilizar(dados):
    """Dólares da sessão até agora. A página manda o total de som desde o começo dela."""
    try:
        entrada, saida = float(dados.get('entrada', 0)), float(dados.get('saida', 0))
    except (TypeError, ValueError):
        raise Falha('pedido', 'Pedido inválido.', 400) from None
    if not (math.isfinite(entrada) and math.isfinite(saida) and 0 <= entrada <= 1e6 and 0 <= saida <= 1e6):
        raise Falha('pedido', 'Pedido inválido.', 400)
    return entrada * PRECO_ENTRADA + saida * PRECO_SAIDA


def pulso(sid, dados):
    total = contabilizar(dados)
    with trava:
        registro.somar(sid, total)        # já foi gasto, mesmo que outra janela tenha assumido
        if sessao['id'] is None and sid != sessao['encerrada']:      # o programa reabriu no meio da sessão
            sessao['id'] = sid
        if sessao['id'] == sid:
            sessao['visto'] = time.monotonic()
        elif sid != sessao['encerrada']:  # a encerrada só mandou um aviso atrasado
            raise Falha('assumida', 'A dublagem continuou em outra janela.', 409)
        return {'mes': registro.do_mes(), 'sessao': registro.da_sessao(sid)}


def entregar_credencial(sid, dados):
    if SEM_CUSTO:
        raise Falha('sem_custo', 'Esta é a prévia sem gasto: a tela funciona, mas nada é enviado ao Google.', 403)
    valor, _ = chave.ler()
    if not valor:
        raise Falha('sem_chave', 'Falta a sua chave do Gemini.', 403)
    with trava:
        if sessao['id'] != sid:
            if viva() and not dados.get('assumir'):
                raise Falha('ocupado', 'O Dublador já está em uso em outra janela.', 409)
            sessao['id'] = sid
        sessao['visto'] = time.monotonic()
        da_sessao, do_mes = saldos()
        setup = montar_setup(bool(dados.get('reserva')), bool(dados.get('sem_voz')))
    if do_mes < 0.005:
        raise Falha('limite_mes', 'O teto do mês foi atingido.', 403)
    if da_sessao < 0.002:
        raise Falha('limite_sessao', 'O teto desta sessão foi atingido.', 403)
    nome, vence = criar_credencial(valor, min(VALIDADE_MAX, min(da_sessao, do_mes) / PRECO_SEGUNDO + MARGEM), setup)
    return {'url': WS_URL + urllib.parse.quote(nome, safe=''), 'setup': setup, 'vence': vence * 1000}


def configuracao():
    _, origem = chave.ler()
    with trava:
        return {'versao': VERSAO, 'sem_custo': SEM_CUSTO, 'simulacao': SIMULACAO, 'chave': origem,
                'ajustes': registro.ajustes, 'mes': registro.do_mes(), 'ocupado': bool(viva()),
                'preco': {'entrada': PRECO_ENTRADA, 'saida': PRECO_SAIDA},
                'opcoes': {'teto_sessao': TETOS_SESSAO, 'teto_mes': TETOS_MES}}


def conferir_chave(valor):
    """Consulta gratuita: a chave vale se enxergar pelo menos um dos dois modelos."""
    try:
        pedir_google(valor, 'GET', 'models/' + MODELOS['principal'])
    except Falha as f:
        if f.codigo != 'modelo':
            raise
        pedir_google(valor, 'GET', 'models/' + MODELOS['reserva'])


def trocar_chave(dados):
    valor = str(dados.get('chave', '')).strip()
    if not chave.FORMATO.fullmatch(valor):
        raise Falha('pedido', 'Isso não parece uma chave. Copie de novo no Google AI Studio.', 400)
    if not SEM_CUSTO:
        conferir_chave(valor)
    chave.guardar(valor)
    return configuracao()


# ---------------------------------------------------------------------- HTTP

def politica():
    destino = '/'.join(WS_URL.split('/')[:3])
    return (f"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; "
            f"connect-src 'self' {destino}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")


class Tratador(BaseHTTPRequestHandler):
    server_version = 'dublador'
    sys_version = ''
    protocol_version = 'HTTP/1.1'
    timeout = 60

    def log_message(self, *args):
        pass

    def enviar(self, codigo, corpo, tipo='application/json; charset=utf-8'):
        if not isinstance(corpo, bytes):
            corpo = json.dumps(corpo, ensure_ascii=False).encode()
        try:
            self.send_response(codigo)
            for k, v in {'Content-Type': tipo, 'Content-Length': str(len(corpo)), 'Cache-Control': 'no-store',
                         'Content-Security-Policy': politica(), 'X-Content-Type-Options': 'nosniff',
                         'Referrer-Policy': 'no-referrer'}.items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(corpo)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            self.close_connection = True

    def endereco(self):
        return f'127.0.0.1:{self.server.server_port}'

    def do_GET(self):
        if self.headers.get('Host') != self.endereco():
            return self.enviar(403, {'erro': 'Endereço local obrigatório.'})
        rota = self.path.split('?')[0]
        if rota == '/api/config':
            return self.enviar(200, configuracao())
        if rota == '/favicon.ico':
            return self.enviar(204, b'', 'image/x-icon')
        nome, tipo = ESTATICOS.get(rota, (None, None))
        if not nome or not (WEB / nome).is_file():
            return self.enviar(404, {'erro': 'Página não encontrada.'})
        self.enviar(200, (WEB / nome).read_bytes(), tipo)

    def do_POST(self):
        try:
            tamanho = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            tamanho = -1
        if not 0 < tamanho <= 8192:
            self.close_connection = True
            self.rfile.read(max(0, min(tamanho, 1 << 20)))     # sem ler tudo, o Windows pode cortar a conexão antes da resposta
            return self.enviar(400, {'erro': 'Pedido inválido.'})
        corpo = self.rfile.read(tamanho)
        if self.headers.get('Host') != self.endereco() or self.headers.get('Origin') != 'http://' + self.endereco():
            return self.enviar(403, {'erro': 'Origem recusada.'})
        try:
            dados = json.loads(corpo)
            sid = dados.get('id', '')
            if not isinstance(sid, str) or len(sid) > 80:
                raise ValueError
        except (ValueError, AttributeError):
            return self.enviar(400, {'erro': 'Pedido inválido.'})
        try:
            self.enviar(200, self.responder(self.path, sid, dados))
        except Falha as f:
            self.enviar(f.http, {'erro': f.texto, 'codigo': f.codigo})
        except Exception:
            self.enviar(500, {'erro': 'Erro interno do Dublador. Feche e abra de novo.', 'codigo': 'servidor'})

    def responder(self, rota, sid, dados):
        if rota in ('/api/token', '/api/pulso', '/api/parar') and len(sid) < 16:
            raise Falha('pedido', 'Pedido inválido.', 400)
        if rota == '/api/token':
            return entregar_credencial(sid, dados)
        if rota == '/api/pulso':
            return pulso(sid, dados)
        if rota == '/api/parar':
            with trava:
                registro.somar(sid, contabilizar(dados))
                if sessao['id'] in (None, sid):
                    sessao.update(id=None, encerrada=sid)
                return configuracao()
        if rota == '/api/ajustes':
            with trava:
                registro.ajustar(dados)
            return configuracao()
        if rota == '/api/chave':
            return trocar_chave(dados)
        if rota == '/api/chave/apagar':
            chave.apagar()
            return configuracao()
        if rota == '/api/fechar':
            with trava:
                if viva():
                    raise Falha('ocupado', 'Pare a dublagem antes de fechar o aplicativo.', 409)
            threading.Timer(0.3, self.server.shutdown).start()
            return {'ok': True}
        raise Falha('pedido', 'Rota não encontrada.', 404)


class Servidor(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = sys.platform != 'win32'   # no Windows, reutilizar deixaria dois programas na mesma porta


def main():
    http = Servidor(('127.0.0.1', PORTA), Tratador)
    if '--sem-navegador' not in sys.argv:
        webbrowser.open(f'http://127.0.0.1:{PORTA}')
    http.serve_forever()


if __name__ == '__main__':
    main()
