"""Abre o app pelo atalho, como quem acabou de extrair o ZIP num computador que nunca o viu. Só no Windows:

    python teste/abrir_do_zero.py [dublador-ao-vivo.zip]

Sem o ZIP, usa uma cópia dos arquivos desta pasta. Nada é instalado, nenhum navegador é aberto e o usuário é inventado.
"""
import http.client
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
import zipfile
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
ZIP = Path(sys.argv.pop(1)).resolve() if len(sys.argv) > 1 and sys.argv[1].endswith('.zip') else None
sys.path.insert(0, str(APP))
import abrir
import servidor

ATALHO, SISTEMA = 'ABRIR-DUBLADOR.cmd', str(Path(os.environ.get('SystemRoot', 'C:/Windows'), 'System32'))
SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)


@unittest.skipUnless(sys.platform == 'win32', 'o atalho é do Windows')
class DoZero(unittest.TestCase):
    def setUp(self):
        if abrir.aberto():
            self.skipTest('feche o Dublador antes: este teste precisa das portas dele')
        temporaria = tempfile.TemporaryDirectory(prefix='dublador-do-zero-')
        self.addCleanup(temporaria.cleanup)
        self.raiz = Path(temporaria.name)
        self.pasta = self.raiz / 'Área de Trabalho (1) & cia'
        self.usuario = self.raiz / 'usuário'
        (self.usuario / 'AppData' / 'Local').mkdir(parents=True)
        self.pasta.mkdir()
        if ZIP:
            zipfile.ZipFile(ZIP).extractall(self.pasta)
            self.pasta = next(self.pasta.rglob(ATALHO)).parent
        else:
            for nome in (ATALHO, 'abrir.py', 'chave.py', 'servidor.py'):
                shutil.copy2(APP / nome, self.pasta)
            shutil.copytree(APP / 'web', self.pasta / 'web')
        self.ambiente = {k: v for k, v in os.environ.items() if not k.startswith('DUBLADOR_') and k != 'GEMINI_API_KEY'}
        self.ambiente |= {'USERPROFILE': str(self.usuario), 'DUBLADOR_SEM_NAVEGADOR': '1'}
        self.addCleanup(self.fechar)

    def duplo_clique(self, pasta, respostas='', **ambiente):
        """Roda o atalho com as mesmas aspas do Explorador. Devolve (código de saída, o que ele escreveu)."""
        saida = self.raiz / 'saida.txt'
        with saida.open('wb') as f:          # num arquivo: o app aberto pelo atalho herdaria a outra ponta de um cano
            p = subprocess.Popen(f'cmd.exe /d /s /c ""{pasta / ATALHO}""', stdin=subprocess.PIPE, stdout=f, stderr=f,
                                 env=self.ambiente | ambiente, creationflags=SEM_JANELA)
            p.stdin.write(respostas.encode())
            p.stdin.close()
            codigo = p.wait(20)
        return codigo, saida.read_text('utf-8', 'replace')

    def no_ar(self, segundos=15):
        limite = time.monotonic() + segundos
        while time.monotonic() < limite:
            if porta := abrir.aberto():
                return porta
            time.sleep(0.1)
        self.fail('o app não abriu')

    def pedir(self, porta, metodo, rota):
        con = http.client.HTTPConnection('127.0.0.1', porta, timeout=5)
        con.request(metodo, rota, b'{}' if metodo == 'POST' else None, {'Origin': f'http://127.0.0.1:{porta}'})
        r = con.getresponse()
        resposta = r.status, r.read()
        con.close()
        return resposta

    def fechar(self):
        if porta := abrir.aberto():
            self.pedir(porta, 'POST', '/api/fechar')
        limite = time.monotonic() + 8
        while abrir.aberto() and time.monotonic() < limite:
            time.sleep(0.1)

    def test_abre_volta_e_fecha(self):
        self.assertEqual(self.duplo_clique(self.pasta), (0, ''))
        porta = self.no_ar()
        cfg = json.loads(self.pedir(porta, 'GET', '/api/config')[1])
        self.assertEqual((cfg['versao'], cfg['chave']), (servidor.VERSAO, None), 'primeira vez: sem chave nenhuma')
        for rota in ('/', '/app.js', '/sessao.js', '/tocador.js', '/captura.js', '/estilo.css', '/hanken.woff2', '/b612.woff2', '/comparativo'):
            self.assertEqual(self.pedir(porta, 'GET', rota)[0], 200, rota)
        self.duplo_clique(self.pasta)                                # de novo: volta para o que já está aberto
        time.sleep(1.5)
        self.assertEqual([p for p in map(abrir.responde, abrir.PORTAS) if p], [porta])
        self.fechar()
        self.assertIsNone(abrir.aberto(), 'Fechar aplicativo encerra de verdade')
        self.assertLessEqual({p.name for p in self.usuario.iterdir()}, {'AppData', '.dublador-ao-vivo'})
        self.assertEqual(list(self.pasta.rglob('__pycache__')), [])

    def test_atalho_aberto_de_dentro_do_zip_explica(self):
        sozinho = self.raiz / 'sozinho'
        sozinho.mkdir()
        shutil.copy2(self.pasta / ATALHO, sozinho)
        codigo, texto = self.duplo_clique(sozinho, '\r\n')
        self.assertEqual(codigo, 1)
        self.assertIn('Extrair tudo', texto)

    def test_sem_python_e_sem_instalar(self):
        loja = os.path.expandvars(r'%LocalAppData%\Microsoft\WindowsApps')      # onde o Windows novo põe um "python" que só abre a loja
        codigo, texto = self.duplo_clique(self.pasta, 'N\r\n\r\n', PATH=f'{SISTEMA};{loja}', LOCALAPPDATA=str(self.usuario / 'AppData' / 'Local'))
        self.assertEqual(codigo, 1)
        self.assertIn('https://www.python.org/downloads/', texto)
        self.assertIsNone(abrir.aberto())

    def test_sem_python_instala_e_ja_abre(self):
        """O instalador é de mentira: em vez de baixar, aponta para o Python que roda este teste."""
        local, instalador = self.usuario / 'AppData' / 'Local', self.raiz / 'instalador'
        destino = local / 'Programs' / 'Python' / 'Python313'
        destino.parent.mkdir(parents=True)
        self.addCleanup(lambda: destino.exists() and os.rmdir(destino))         # desfaz só a ligação, nunca o que há do outro lado
        instalador.mkdir()
        (instalador / 'winget.cmd').write_text(f'@echo %*>"{instalador}\\pedido.txt"\n@mklink /J "{destino}" "{sys.base_prefix}" >nul\n', 'utf-8')
        codigo, _ = self.duplo_clique(self.pasta, 'S\r\n', PATH=f'{instalador};{SISTEMA}', LOCALAPPDATA=str(local))
        self.assertEqual(codigo, 0)
        self.no_ar()
        self.assertEqual((instalador / 'pedido.txt').read_text().strip(), 'install --id Python.Python.3.13 --exact --scope user')
        self.fechar()


if __name__ == '__main__':
    unittest.main(verbosity=2)
