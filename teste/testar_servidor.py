"""Servidor local, chave, tetos e gasto. Roda sem internet: python teste/testar_servidor.py"""
import atexit
import http.client
import json
import os
import shutil
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest.mock import patch

APP = Path(__file__).resolve().parents[1]
os.environ['DUBLADOR_DADOS'] = tempfile.mkdtemp(prefix='dublador-teste-')
atexit.register(shutil.rmtree, os.environ['DUBLADOR_DADOS'], ignore_errors=True)
sys.path[:0] = [str(APP), str(APP / 'teste')]

import abrir
import chave
import gemini_falso
import servidor
import simulador

A, B = 'janela-de-teste-aaaa', 'janela-de-teste-bbbb'


class Base(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app, cls.google = simulador.ligar(0, 0)
        cls.porta = cls.app.server_port
        threading.Thread(target=cls.app.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        for s in (cls.app, cls.google):
            s.shutdown()
            s.server_close()

    def setUp(self):
        for f in chave.pasta().glob('*'):
            f.unlink()
        self.reabrir()
        servidor.SEM_CUSTO, servidor.desvio = False, 0.0
        self.google.cenario.update(gemini_falso.CENARIO)
        self.google.eventos.clear()
        self.com_chave()

    def reabrir(self):
        servidor.registro = servidor.Registro()
        servidor.sessao.update(id=None, visto=0.0, encerrada=None)

    def com_chave(self, valor=gemini_falso.CHAVE, origem='variavel'):
        chave.usar(valor, origem)

    def pedir(self, metodo, rota, corpo=None, **cabecalhos):
        con = http.client.HTTPConnection('127.0.0.1', self.porta, timeout=10)
        aqui = f'127.0.0.1:{self.porta}'
        cabecalhos = {'Host': aqui, 'Origin': 'http://' + aqui, **{k.replace('_', '-'): v for k, v in cabecalhos.items()}}
        dados = corpo if isinstance(corpo, (bytes, type(None))) else json.dumps(corpo).encode()
        con.request(metodo, rota, dados, {k: v for k, v in cabecalhos.items() if v is not None})
        r = con.getresponse()
        texto = r.read()
        con.close()
        self.cabecalhos = r.headers
        return r.status, json.loads(texto) if 'json' in (r.headers['Content-Type'] or '') else texto

    def postar(self, rota, corpo, **cabecalhos):
        return self.pedir('POST', rota, corpo, **cabecalhos)

    def token(self, sid=A, **extra):
        return self.postar('/api/token', {'id': sid, **extra})


class Credenciais(Base):
    def test_credencial_leva_o_modelo_principal_e_validade_ate_o_teto(self):
        codigo, d = self.token()
        self.assertEqual(codigo, 200)
        self.assertEqual(d['setup']['model'], 'models/gemini-4-live-translate')
        esperado = 1 / servidor.PRECO_SEGUNDO + servidor.MARGEM
        self.assertAlmostEqual(d['vence'] / 1000 - time.time(), esperado, delta=3)
        self.assertNotIn(gemini_falso.CHAVE, json.dumps(d))

    def test_teto_alto_nao_passa_de_62_minutos(self):
        self.postar('/api/ajustes', {'teto_sessao': 10, 'teto_mes': 100})
        self.assertAlmostEqual(self.token()[1]['vence'] / 1000 - time.time(), 62 * 60, delta=3)

    def test_reserva_nao_leva_voz_fixa(self):
        self.postar('/api/ajustes', {'voz': 'feminina'})
        principal, reserva = self.token()[1]['setup'], self.token(reserva=True)[1]['setup']
        voz = principal['generationConfig']['speechConfig']['voiceConfig']['prebuiltVoiceConfig']['voiceName']
        self.assertEqual(voz, servidor.VOZES['feminina'])
        self.assertNotIn('speechConfig', reserva['generationConfig'])
        self.assertNotIn('speechConfig', self.token(sem_voz=True)[1]['setup']['generationConfig'])
        self.assertEqual(reserva['model'], 'models/gemini-3.5-live-translate-preview')

    def test_cada_erro_do_google_vira_um_codigo_conhecido(self):
        for http_google, codigo in ((401, 'chave_recusada'), (403, 'chave_recusada'), (404, 'modelo'), (429, 'cota'),
                                    (400, 'recusado'), (500, 'rede'), (503, 'rede')):
            self.google.cenario['token_erro'] = http_google
            with self.subTest(http_google):
                resposta, d = self.token()
                self.assertEqual((resposta, d['codigo']), (502, codigo))
                self.assertNotIn('Erro de teste', d['erro'])

    def test_chave_errada_e_reconhecida_e_nunca_devolvida(self):
        self.com_chave('chave-errada-0123456789-abcdef')
        d = self.token()[1]
        self.assertEqual(d['codigo'], 'chave_recusada')
        self.assertNotIn('chave-errada', json.dumps(d))

    def test_relogio_errado_do_computador_e_acertado_pela_hora_do_google(self):
        for horas in (3, -3):              # computador atrasado e adiantado
            with self.subTest(horas):
                servidor.desvio = 0.0
                self.google.cenario['relogio'] = horas * 3600
                self.google.eventos.clear()
                for sid in (A, B):         # a segunda credencial já sai certa de primeira
                    codigo, d = self.token(sid, assumir=True)
                    self.assertEqual(codigo, 200)
                    self.assertAlmostEqual(d['vence'] / 1000 - time.time(), 1632 + servidor.MARGEM, delta=5)   # hora local
                self.assertAlmostEqual(self.google.eventos[-1]['validade'], 1632 + servidor.MARGEM, delta=5)

    def test_google_fora_do_ar_nao_prende_a_sessao(self):
        self.google.cenario['fora_ate'] = time.time() + 30
        self.assertEqual(self.token()[1]['codigo'], 'rede')
        self.google.cenario['fora_ate'] = 0
        self.assertEqual(self.token()[0], 200)

    def test_certificado_que_falta_no_windows_e_buscado_uma_vez(self):
        abrir_url, erro = urllib.request.urlopen, urllib.error.URLError(ssl.SSLCertVerificationError('sem certificado'))
        for falhas, esperado in ((1, None), (2, 'rede')):
            pendentes = [erro] * falhas
            with self.subTest(falhas), patch.object(servidor, 'buscar_certificado') as busca, \
                    patch('urllib.request.urlopen', side_effect=lambda *a, **k: self.levantar(pendentes.pop()) if pendentes else abrir_url(*a, **k)):
                self.assertEqual(self.token()[1].get('codigo'), esperado)
                busca.assert_called_once()

    @staticmethod
    def levantar(erro):
        raise erro

    def test_erro_interno_nao_vaza_detalhe(self):
        with patch.object(servidor, 'criar_credencial', side_effect=RuntimeError('segredo-sentinela')):
            codigo, d = self.token()
        self.assertEqual((codigo, d['codigo']), (500, 'servidor'))
        self.assertNotIn('segredo-sentinela', json.dumps(d))

    def test_previa_sem_gasto_nao_chama_o_google(self):
        servidor.SEM_CUSTO = True
        self.assertEqual(self.token()[1]['codigo'], 'sem_custo')
        self.assertEqual(self.google.eventos, [])


class Gasto(Base):
    def pulso(self, entrada, saida, sid=A):
        return self.postar('/api/pulso', {'id': sid, 'entrada': entrada, 'saida': saida})

    def test_soma_so_a_diferenca_e_guarda_o_mes(self):
        self.token()
        self.pulso(60, 60)
        self.pulso(60, 60)
        d = self.pulso(120, 120)[1]
        self.assertAlmostEqual(d['mes'], 120 * servidor.PRECO_SEGUNDO, places=5)
        self.assertAlmostEqual(servidor.Registro().do_mes(), d['mes'], places=6)   # sobrevive a um reinício

    def test_preco_bate_com_a_tabela(self):
        self.assertAlmostEqual(3600 * servidor.PRECO_SEGUNDO, 2.205, places=3)

    def test_arquivo_preso_por_outro_programa_nao_perde_nem_dobra_o_gasto(self):
        self.token()
        with patch.object(servidor.Registro, 'gravar', side_effect=PermissionError):
            self.assertEqual(self.postar('/api/pulso', {'id': A, 'entrada': 100, 'saida': 100})[0], 200)
        self.postar('/api/pulso', {'id': A, 'entrada': 200, 'saida': 200})
        self.assertAlmostEqual(servidor.Registro().do_mes(), 200 * servidor.PRECO_SEGUNDO, places=5)

    def test_teto_da_sessao_barra_nova_credencial_e_outra_sessao_libera(self):
        self.token()
        self.pulso(1 / servidor.PRECO_SEGUNDO, 1 / servidor.PRECO_SEGUNDO)
        self.assertEqual(self.token()[1]['codigo'], 'limite_sessao')
        self.postar('/api/parar', {'id': A})
        self.assertEqual(self.token(B)[0], 200)

    def test_teto_do_mes_vale_para_todas_as_sessoes(self):
        servidor.registro.somar('sessão de ontem', 9.999)
        self.assertEqual(self.token()[1]['codigo'], 'limite_mes')
        self.postar('/api/ajustes', {'teto_mes': 20})
        self.assertEqual(self.token()[0], 200)

    def test_validade_encolhe_com_o_saldo(self):
        self.token()
        self.pulso(0, 0.9 / servidor.PRECO_SAIDA)
        self.assertAlmostEqual(self.token()[1]['vence'] / 1000 - time.time(), 0.1 / servidor.PRECO_SEGUNDO + 90, delta=3)

    def test_numeros_impossiveis_sao_recusados(self):
        self.token()
        for ruim in (-1, 'x', float('nan'), float('inf'), 1e9, None):
            with self.subTest(ruim):
                self.assertEqual(self.pulso(ruim, 0)[0], 400)
        self.assertEqual(servidor.registro.do_mes(), 0)

    def test_gasto_menor_nao_devolve_dinheiro(self):
        self.token()
        self.pulso(60, 60)
        self.assertAlmostEqual(self.pulso(1, 1)[1]['mes'], 60 * servidor.PRECO_SEGUNDO, places=5)

    def test_arquivo_estragado_nao_impede_a_abertura(self):
        chave.pasta().mkdir(exist_ok=True)
        for ruim in ('', '{', '[]', '{"ajustes": {"teto_sessao": 9999, "voz": []}, "gasto": {}}', '{"ajustes": 3}'):
            (chave.pasta() / 'dados.json').write_text(ruim, encoding='utf-8')
            with self.subTest(ruim):
                self.assertEqual(servidor.Registro().ajustes, servidor.PADRAO)

    def test_arquivo_da_versao_anterior_mantem_ajustes_e_gasto(self):
        mes = time.strftime('%Y-%m')
        (chave.pasta() / 'dados.json').write_text(json.dumps({'ajustes': {'teto_mes': 20}, 'gasto': {mes: 1.5}}), encoding='utf-8')
        self.reabrir()
        self.token()
        self.assertAlmostEqual(self.pulso(60, 60)[1]['mes'], 1.5 + 60 * servidor.PRECO_SEGUNDO, places=5)
        self.assertEqual(servidor.registro.ajustes['teto_mes'], 20)

    def test_simulador_nao_mexe_no_gasto_de_verdade(self):
        with tempfile.TemporaryDirectory() as raiz:
            pessoa, temporaria = Path(raiz, 'pessoa'), Path(raiz, 'temporaria')
            pessoa.mkdir()
            temporaria.mkdir()
            p = subprocess.Popen([sys.executable, '-B', str(APP / 'teste' / 'simulador.py'), '--sem-navegador', '--porta', '0'],
                                 stdout=subprocess.PIPE, env={**os.environ, 'DUBLADOR_DADOS': str(pessoa), 'TMPDIR': str(temporaria)})
            self.addCleanup(p.stdout.close)
            self.addCleanup(p.kill)
            self.porta = int(p.stdout.readline().rsplit(b':', 1)[1])
            self.assertEqual(self.postar('/api/ajustes', {'teto_mes': 5})[0], 200)
            self.assertEqual(len(list(temporaria.glob('*/dados.json'))), 1)
            self.assertEqual(self.postar('/api/fechar', {})[0], 200)
            self.assertEqual(p.wait(10), 0)
            self.assertEqual([*pessoa.iterdir(), *temporaria.iterdir()], [], 'nada na pasta da pessoa, e a dele some no fim')


class Janelas(Base):
    def test_segunda_janela_espera_ou_assume(self):
        self.token()
        self.assertEqual(self.token(B)[1]['codigo'], 'ocupado')
        self.assertEqual(self.token(B, assumir=True)[0], 200)
        codigo, d = self.postar('/api/pulso', {'id': A, 'entrada': 1, 'saida': 1})
        self.assertEqual((codigo, d['codigo']), (409, 'assumida'))

    def test_janela_que_travou_libera_sozinha(self):
        self.token()
        servidor.sessao['visto'] -= servidor.SEM_NOTICIA + 1
        self.assertEqual(self.token(B)[0], 200)

    def test_parar_soma_o_resto_e_libera(self):
        self.token()
        d = self.postar('/api/parar', {'id': A, 'entrada': 30, 'saida': 30})[1]
        self.assertAlmostEqual(d['mes'], 30 * servidor.PRECO_SEGUNDO, places=5)
        self.assertFalse(d['ocupado'])
        self.postar('/api/pulso', {'id': A, 'entrada': 30, 'saida': 30})   # chegou atrasado: não reativa nem soma de novo
        self.assertEqual(self.pedir('GET', '/api/config')[1], d)

    def test_programa_reaberto_no_meio_continua_a_sessao_e_a_conta(self):
        for primeiro in ('/api/pulso', '/api/token', '/api/parar'):       # o que a página pede primeiro depois da volta
            with self.subTest(primeiro):
                self.setUp()
                self.token()
                self.postar('/api/pulso', {'id': A, 'entrada': 100, 'saida': 100})
                self.reabrir()
                for rota in (primeiro, '/api/pulso'):
                    self.assertEqual(self.postar(rota, {'id': A, 'entrada': 110, 'saida': 110})[0], 200)
                self.assertAlmostEqual(servidor.registro.do_mes(), 110 * servidor.PRECO_SEGUNDO, places=5)

    def test_o_gasto_da_janela_que_perdeu_a_vez_entra_uma_vez_so(self):
        self.token()
        self.postar('/api/pulso', {'id': A, 'entrada': 100, 'saida': 100})
        self.token(B, assumir=True)
        self.postar('/api/pulso', {'id': A, 'entrada': 108, 'saida': 108})      # só aqui a primeira descobre
        self.postar('/api/parar', {'id': B, 'entrada': 50, 'saida': 50})
        self.postar('/api/parar', {'id': A, 'entrada': 108, 'saida': 108})
        self.assertAlmostEqual(servidor.registro.do_mes(), 158 * servidor.PRECO_SEGUNDO, places=5)


class Portas(Base):
    def test_so_atende_a_propria_pagina(self):
        for cabecalho in ({'Origin': 'http://invasor.test'}, {'Origin': None}, {'Host': 'invasor.test'}):
            with self.subTest(cabecalho):
                self.assertEqual(self.postar('/api/token', {'id': A}, **cabecalho)[0], 403)
        self.assertEqual(self.pedir('GET', '/api/config', Host='invasor.test')[0], 403)
        self.assertEqual(self.google.eventos, [])

    def test_pedidos_malformados(self):
        for corpo in (b'{', b'[]', b'3', b'{"id": 5}', b'', b'x' * 9000):
            with self.subTest(corpo[:10]):
                self.assertEqual(self.postar('/api/token', corpo)[0], 400)
        self.assertEqual(self.token('curto')[0], 400)
        self.assertEqual(self.postar('/api/nada', {})[0], 404)

    def test_pedido_grande_demais_recebe_a_recusa(self):
        for _ in range(30):
            self.assertEqual(self.postar('/api/token', b'x' * 900_000)[0], 400)

    def test_so_entrega_os_arquivos_da_lista(self):
        for rota in ('/', '/app.js', '/estilo.css', '/hanken.woff2', '/b612.woff2', '/comparativo'):
            with self.subTest(rota):
                self.assertEqual(self.pedir('GET', rota)[0], 200)
        self.assertIn("default-src 'none'", self.cabecalhos['Content-Security-Policy'])
        for rota in ('/servidor.py', '/../chave.py', '/%2e%2e/chave.py', '/dados.json'):
            with self.subTest(rota):
                self.assertEqual(self.pedir('GET', rota)[0], 404)

    def test_ajustes_fora_da_lista_sao_recusados(self):
        for ruim in ({'teto_sessao': 9999}, {'teto_sessao': True}, {'voz': 'Zé'}, {'voz': []}, {'outro': 1}, {}):
            with self.subTest(ruim):
                self.assertEqual(self.postar('/api/ajustes', ruim)[0], 400)
        self.assertEqual(servidor.registro.ajustes, servidor.PADRAO)

    def test_duas_instancias_nao_dividem_a_porta(self):
        with self.assertRaises(OSError):
            servidor.Servidor(('127.0.0.1', self.porta), servidor.Tratador)

    def test_abrir_ignora_simulacao_e_outros_programas(self):
        self.assertIsNone(abrir.responde(self.porta))              # é uma simulação
        servidor.SIMULACAO = False
        try:
            self.assertEqual(abrir.responde(self.porta), self.porta)
        finally:
            servidor.SIMULACAO = True
        self.assertIsNone(abrir.responde(self.google.server_port))


class ChavePropria(Base):
    def setUp(self):
        super().setUp()
        self.com_chave('')

    def test_primeira_abertura_pede_a_chave(self):
        self.assertIsNone(self.pedir('GET', '/api/config')[1]['chave'])
        self.assertEqual(self.token()[1]['codigo'], 'sem_chave')

    def test_guarda_cifrada_usa_e_apaga(self):
        codigo, d = self.postar('/api/chave', {'chave': f'  {gemini_falso.CHAVE}\n'})
        self.assertEqual((codigo, d['chave']), (200, 'guardada'))
        self.assertNotIn(gemini_falso.CHAVE, json.dumps(d))
        self.assertEqual(self.token()[0], 200)
        for f in chave.pasta().glob('*'):
            if sys.platform == 'win32' or f.name != 'chave.bin':
                self.assertNotIn(gemini_falso.CHAVE.encode(), f.read_bytes(), f.name)
        self.assertIsNone(self.postar('/api/chave/apagar', {})[1]['chave'])
        self.assertFalse((chave.pasta() / 'chave.bin').exists())

    def test_chave_recusada_nao_e_guardada(self):
        self.assertEqual(self.postar('/api/chave', {'chave': 'chave-que-o-google-nao-conhece'})[1]['codigo'], 'chave_recusada')
        for ruim in ('', 'curta', 'com espaço no meio 0123456789', 'ç' * 30, 'x' * 400):
            with self.subTest(ruim[:12]):
                self.assertEqual(self.postar('/api/chave', {'chave': ruim})[0], 400)
        self.assertFalse((chave.pasta() / 'chave.bin').exists())

    def test_chave_que_so_tem_o_modelo_anterior_tambem_serve(self):
        self.google.cenario['sem_principal'] = True
        self.assertEqual(self.postar('/api/chave', {'chave': gemini_falso.CHAVE})[1]['chave'], 'guardada')

    @unittest.skipUnless(sys.platform == 'win32', 'proteção do Windows')
    def test_arquivo_de_outro_computador_nao_abre(self):
        chave.pasta().mkdir(exist_ok=True)
        (chave.pasta() / 'chave.bin').write_bytes(b'\x01' * 200)
        self.assertEqual(chave.ler(), (None, 'ilegivel'))
        self.assertEqual(self.token()[1]['codigo'], 'sem_chave')

    def test_variavel_de_ambiente_some_depois_de_lida(self):
        valor, codigo = 'valor-ficticio-0123456789', 'import os, chave; print(chave.ler(), "GEMINI_API_KEY" in os.environ)'
        saida = subprocess.run([sys.executable, '-B', '-c', codigo], cwd=APP, capture_output=True, text=True,
                               env={**os.environ, 'GEMINI_API_KEY': valor}).stdout
        self.assertEqual(saida.strip(), f"('{valor}', 'variavel') False")

    def test_cofre_proprio_entrega_a_chave_sem_gravar(self):
        with tempfile.TemporaryDirectory() as pasta:
            (Path(pasta) / 'privado').mkdir()
            (Path(pasta) / 'privado' / 'cofre_local.py').write_text('def abrir(programa): return "chave-do-cofre-0123456789"')
            with patch.object(abrir, 'AQUI', Path(pasta) / 'abrir.py'), patch.object(sys, 'path', list(sys.path)):
                self.assertFalse(abrir.pelo_cofre())
        self.assertEqual(chave.ler(), ('chave-do-cofre-0123456789', 'cofre'))
        self.assertFalse((chave.pasta() / 'chave.bin').exists())


if __name__ == '__main__':
    unittest.main(verbosity=1)
