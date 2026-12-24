"""Serviço de tradução de mentira: testa e demonstra o Dublador sem internet e sem gasto.

Fala o mesmo protocolo do Gemini Live (credencial temporária, WebSocket, mensagens) e repete uma sessão real, gravada com
o gemini-4-live-translate em 23/12/2026: a mesma voz e o mesmo texto, cada pedaço no instante em que chegou. O dicionário
`cenario` provoca falhas de propósito.

No modo 'eco', o som volta em passos de 1 s, e um passo só volta quando chega o som seguinte. O serviço real traduz assim, e o
passo que estava aberto quando o envio parou se perde.
"""
import array
import base64
import hashlib
import json
import math
import secrets
import select
import socket
import struct
import threading
import time
import urllib.parse
import wave
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

AQUI = Path(__file__).resolve().parent
CHAVE = 'chave-ficticia-de-teste-0123456789'
PACOTE = 6000                       # amostras por pacote, um quarto de segundo de som
PASSO = 10                          # blocos de 100 ms que o serviço traduz de cada vez

# Instantes em segundos depois do começo da fala.
ORIGINAL = [(1.3, 'Good morning,'), (2.4, ' everyone.'), (3.4, ' Today we are'), (4.4, ' launching a new model for'), (5.3, ' developers.'),
            (6.4, ' It is'), (7.4, ' faster,'), (8.4, ' cheaper, and'), (9.4, ' much better at writing'), (10.4, ' code.'),
            (11.4, " We can't wait to see"), (12.4, ' what you build with it.')]
TRADUCAO = [(1.5, 'Bom dia a'), (2.8, ' todos.'), (3.7, ' Hoje estamos'), (4.8, ' lançando um novo'), (5.7, ' modelo para desenvolvedores.'),
            (6.7, ' É'), (7.8, ' mais rápido,'), (8.7, ' mais barato'), (9.7, ' e muito melhor'), (10.8, ' em escrever código.'),
            (11.7, ' Mal podemos'), (12.7, ' esperar para ver o que'), (13.8, ' vocês vão construir com ele.')]

with wave.open(str(AQUI / 'portugues.wav')) as _w:
    _pcm = _w.readframes(_w.getnframes())
VOZ = [_pcm[i:i + PACOTE * 2] for i in range(0, len(_pcm), PACOTE * 2)]
CHEGADAS = [t / 1000 for t, _ in json.loads((AQUI / 'chegadas.json').read_text())][:len(VOZ)]
SILENCIO = bytes(PACOTE * 2)

CENARIO = {
    'modo': 'gravacao',             # 'gravacao' repete a sessão real; 'eco' devolve o som recebido
    'atraso': 2.0,                  # segundos do eco
    'token_erro': None,             # código HTTP devolvido no lugar da credencial
    'relogio': 0,                   # segundos que o relógio do serviço está à frente do computador
    'sem_principal': False,         # a chave não tem o modelo principal
    'recusar': None,                # código de fechamento logo depois da configuração
    'recusar_voz': False,           # recusa só as conexões que pedem voz fixa
    'abrir_em': 0.1,                # segundos até a conexão ficar pronta
    'cair_em': None,                # derruba cada conexão depois de tantos segundos
    'aviso_em': None, 'vida': 50,   # avisa que vai fechar e fecha `vida` segundos depois
    'fora_ate': 0.0,                # até este instante (time.time), ninguém responde
    'mudo': False,                  # recebe e não responde
}


class Conexao:
    """Um WebSocket aberto. Lê o som, agenda as respostas e as envia na hora certa."""

    def __init__(self, servico, soquete, setup):
        self.servico, self.soquete, self.setup = servico, soquete, setup
        self.saida, self.pronta, self.recebido = [], None, 0.0
        self.ultima_voz = -99.0
        self.livre = 0.0            # até quando já existe resposta agendada
        self.passo = []             # som recebido no passo que ainda não fechou
        self.falta = 0              # blocos com voz que ainda não voltaram, no modo 'eco'
        self.fluxo = False
        self.buffer = b''

    # quadros do WebSocket
    def enviar(self, objeto=None, codigo=1, bruto=b''):
        dados = json.dumps(objeto).encode() if objeto is not None else bruto
        n = len(dados)
        cabeca = bytes([128 | codigo]) + (bytes([n]) if n < 126 else struct.pack('!BH', 126, n) if n < 65536 else struct.pack('!BQ', 127, n))
        self.soquete.sendall(cabeca + dados)

    def quadros(self):
        """Devolve os quadros completos que já chegaram."""
        while len(self.buffer) >= 2:
            tamanho, p = self.buffer[1] & 127, 2
            if tamanho == 126:
                if len(self.buffer) < 4:
                    return
                tamanho, p = struct.unpack('!H', self.buffer[2:4])[0], 4
            elif tamanho == 127:
                if len(self.buffer) < 10:
                    return
                tamanho, p = struct.unpack('!Q', self.buffer[2:10])[0], 10
            if len(self.buffer) < p + 4 + tamanho:
                return
            mascara, corpo = self.buffer[p:p + 4], self.buffer[p + 4:p + 4 + tamanho]
            codigo = self.buffer[0] & 15
            self.buffer = self.buffer[p + 4 + tamanho:]
            yield codigo, bytes(a ^ b for a, b in zip(corpo, (mascara * (tamanho // 4 + 1))[:tamanho]))

    def fechar(self, codigo=1000, motivo=''):
        try:
            self.enviar(codigo=8, bruto=struct.pack('!H', codigo) + motivo.encode())
        except OSError:
            pass

    def derrubar(self):
        self.soquete.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack('hh', 1, 0))
        self.soquete.close()

    # conversa
    def agendar(self, quando, objeto, voz=False):
        self.saida.append((quando, objeto, voz))
        self.saida.sort(key=lambda x: x[0])

    def som(self, pcm):
        return {'serverContent': {'modelTurn': {'parts': [{'inlineData': {
            'data': base64.b64encode(pcm).decode(), 'mimeType': 'audio/pcm;rate=24000'}}]}}}

    def ouvir(self, pcm, agora):
        amostras = array.array('h', pcm)
        volume = math.sqrt(sum(a * a for a in amostras) / max(1, len(amostras))) / 32768
        self.recebido += len(amostras) / 16000
        self.servico.segundos += len(amostras) / 16000
        if self.servico.cenario['mudo']:
            return
        self.fluxo = True
        if self.servico.cenario['modo'] == 'eco':
            if len(self.passo) == PASSO:
                for chegou, som, voz in self.passo:
                    self.agendar(chegou + self.servico.cenario['atraso'], som, voz)
                self.passo = []
            maior = [amostras[min(len(amostras) - 1, i * 2 // 3)] for i in range(len(amostras) * 3 // 2)]
            self.passo.append((agora, self.som(array.array('h', maior).tobytes()), volume > 0.004))
            self.falta += volume > 0.004
            self.livre = agora + 99
            return
        if volume > 0.004:
            if agora - self.ultima_voz > 3:
                inicio = max(agora - 0.1, self.livre - CHEGADAS[0])
                for t, pacote in zip(CHEGADAS, VOZ):
                    self.agendar(inicio + t, self.som(pacote))
                for campo, falas in (('inputTranscription', ORIGINAL), ('outputTranscription', TRADUCAO)):
                    for t, texto in falas:
                        self.agendar(inicio + t, {'serverContent': {campo: {'text': texto}}})
                self.livre = inicio + CHEGADAS[-1] + 0.25
            self.ultima_voz = agora

    def receber(self, mensagem, agora):
        """Confere a forma de cada mensagem como o serviço real faria. Devolve False para encerrar."""
        if self.pronta is None:
            if mensagem != {'setup': self.setup}:
                self.fechar(1007, 'Request contains an invalid argument.')
                return False
            recusa = self.servico.cenario['recusar'] or (self.servico.cenario['recusar_voz'] and 'speechConfig' in self.setup['generationConfig'] and 1007)
            if recusa:
                self.fechar(recusa, 'Recusa programada.')
                return False
            time.sleep(self.servico.cenario['abrir_em'])
            self.enviar({'setupComplete': {}})
            self.pronta = time.time()
            self.servico.anotar('pronta', modelo=self.setup['model'], voz='speechConfig' in self.setup['generationConfig'])
            return True
        entrada = mensagem.get('realtimeInput', {})
        if entrada.get('audio', {}).get('mimeType') == 'audio/pcm;rate=16000':
            self.ouvir(base64.b64decode(entrada['audio']['data']), agora)
        elif entrada.get('audioStreamEnd') is not True:     # este aviso o serviço aceita e ignora: continua mandando silêncio
            self.fechar(1007, 'Request contains an invalid argument.')
            return False
        return True

    def conversar(self):
        avisou, ultimo = False, time.time()
        while True:
            agora, c = time.time(), self.servico.cenario
            while self.saida and self.saida[0][0] <= agora:
                _, objeto, voz = self.saida.pop(0)
                self.enviar(objeto)
                self.falta -= voz
            if self.fluxo and not c['mudo'] and agora >= max(self.livre, ultimo + 0.25):
                self.enviar(self.som(SILENCIO))     # o serviço real manda som o tempo todo, mesmo calado
                ultimo = agora
            if self.pronta:
                idade = agora - self.pronta
                if agora < c['fora_ate'] or (c['cair_em'] and idade > c['cair_em']):
                    self.servico.anotar('queda')
                    return self.derrubar()
                if c['aviso_em'] and idade > c['aviso_em'] and not avisou:
                    avisou = True
                    self.enviar({'goAway': {'timeLeft': f"{c['vida']}s"}})
                    self.servico.anotar('aviso')
                if avisou and idade > c['aviso_em'] + c['vida']:
                    return self.fechar(1008, 'The session has reached its maximum duration.')
            proximo = min(self.saida[0][0] if self.saida else agora + 0.05, agora + 0.05)
            if not select.select([self.soquete], [], [], max(0.001, proximo - agora))[0]:
                continue
            novo = self.soquete.recv(65536)
            if not novo:
                return
            self.buffer += novo
            for codigo, corpo in self.quadros():
                if codigo == 8:
                    return self.fechar()
                if codigo in (1, 2) and not self.receber(json.loads(corpo), time.time()):
                    return


class Tratador(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *args):
        pass

    def date_time_string(self, timestamp=None):
        return super().date_time_string(time.time() + self.server.cenario['relogio'])

    def responder(self, codigo, corpo, tipo='application/json'):
        corpo = corpo if isinstance(corpo, bytes) else json.dumps(corpo).encode()
        self.send_response(codigo)
        self.send_header('Content-Type', tipo)
        self.send_header('Content-Length', str(len(corpo)))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(corpo)

    def erro(self, codigo, estado, motivo=None):
        detalhes = [{'@type': 'type.googleapis.com/google.rpc.ErrorInfo', 'reason': motivo}] if motivo else []
        self.responder(codigo, {'error': {'code': codigo, 'status': estado, 'message': 'Erro de teste.', 'details': detalhes}})

    def fora(self):
        if time.time() < self.server.cenario['fora_ate']:
            self.close_connection = True
            self.connection.close()
            return True

    def autorizado(self):
        if self.headers.get('x-goog-api-key') != CHAVE:
            self.erro(400, 'INVALID_ARGUMENT', 'API_KEY_INVALID')
            return False
        return True

    def do_GET(self):
        s, rota = self.server, self.path.split('?')[0]
        if rota == '/video':
            return self.responder(200, (AQUI / 'video.html').read_bytes(), 'text/html; charset=utf-8')
        if rota == '/ingles.wav':
            return self.responder(200, (AQUI / 'ingles.wav').read_bytes(), 'audio/wav')
        if rota == '/registro':
            return self.responder(200, {'eventos': s.eventos, 'segundos': s.segundos, 'abertas': s.abertas})
        if self.fora():
            return
        if rota.startswith('/v1beta/models/') and self.autorizado():
            if s.cenario['sem_principal'] and 'gemini-4' in rota:
                return self.erro(404, 'NOT_FOUND')
            return self.responder(200, {'name': rota[len('/v1beta/'):]})
        if 'BidiGenerateContentConstrained' in rota:
            return self.abrir(urllib.parse.parse_qs(self.path.partition('?')[2]).get('access_token', [''])[0])
        if not rota.startswith('/v1beta/'):
            self.erro(404, 'NOT_FOUND')

    def do_POST(self):
        s, corpo = self.server, json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        if self.path == '/cenario':
            s.cenario.update(corpo)
            return self.responder(200, s.cenario)
        if self.fora() or not self.autorizado():
            return
        if self.path != '/v1beta/auth_tokens':
            return self.erro(404, 'NOT_FOUND')
        if s.cenario['token_erro']:
            return self.erro(s.cenario['token_erro'], 'TESTE')
        setup = corpo['bidiGenerateContentSetup']
        if s.cenario['sem_principal'] and 'gemini-4' in setup['model']:
            return self.erro(404, 'NOT_FOUND')
        vence = datetime.strptime(corpo['newSessionExpireTime'], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc).timestamp() - s.cenario['relogio']
        if vence <= time.time():
            return self.erro(400, 'INVALID_ARGUMENT')
        nome = 'auth_tokens/' + secrets.token_hex(16)
        s.credenciais[nome] = {'setup': setup, 'vence': vence, 'usos': corpo['uses']}
        s.anotar('credencial', modelo=setup['model'], validade=round(vence - time.time()))
        self.responder(200, {'name': nome})

    def abrir(self, nome):
        s, dados = self.server, self.server.credenciais.get(nome)
        aceite = base64.b64encode(hashlib.sha1((self.headers['Sec-WebSocket-Key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest())
        self.connection.sendall(b'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + aceite + b'\r\n\r\n')
        self.close_connection = True
        conexao = Conexao(s, self.connection, dados and dados['setup'])
        if not dados or dados['usos'] < 1 or time.time() > dados['vence']:
            return conexao.fechar(1008, 'Token inválido ou vencido.')
        dados['usos'] -= 1
        s.abertas += 1
        try:
            conexao.conversar()
        except (OSError, ValueError):
            pass
        finally:
            s.abertas -= 1
            s.anotar('fechou', falta=conexao.falta / 10)      # segundos de fala que ficaram sem resposta


class Servico(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, porta=0):
        super().__init__(('127.0.0.1', porta), Tratador)
        self.cenario, self.credenciais, self.eventos = dict(CENARIO), {}, []
        self.segundos, self.abertas = 0.0, 0
        threading.Thread(target=self.serve_forever, daemon=True).start()

    def handle_error(self, request, client_address):
        pass

    def anotar(self, evento, **dados):
        self.eventos.append({'t': round(time.time(), 3), 'evento': evento, **dados})
