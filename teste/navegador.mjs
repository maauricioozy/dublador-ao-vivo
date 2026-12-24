// Conduz o Edge ou o Chrome instalado, sem janela e sem som nas caixas, pelo protocolo de depuração do próprio navegador.
// Não usa pacote nenhum. A captura da guia é a de verdade: só a escolha na janelinha do navegador é automática.
//
// NAVEGADOR=caminho escolhe outro navegador, e PYTHON=comando outro Python.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LUGARES = [process.env.NAVEGADOR,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/microsoft-edge'];
const PYTHON = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

// O que os testes abrem grava numa pasta só, e no fim tudo fecha e ela some. Se o teste for encerrado à força, a pasta fica,
// e a primeira rodada depois de um dia apaga.
const abertos = new Set(), PREFIXO = join(tmpdir(), 'dublador-teste-');
function apagar(pasta) {
  try { rmSync(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* em uso: fica para outra rodada */ }
}
for (const nome of readdirSync(tmpdir())) {
  const pasta = join(tmpdir(), nome);
  if (pasta.startsWith(PREFIXO) && Date.now() - (statSync(pasta, { throwIfNoEntry: false })?.mtimeMs ?? Infinity) > 864e5) apagar(pasta);
}
const TEMPORARIA = mkdtempSync(PREFIXO);
Object.assign(process.env, { TMPDIR: TEMPORARIA, TEMP: TEMPORARIA, TMP: TEMPORARIA });     // quem é aberto daqui herda
for (const sinal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(sinal, () => process.exit(1));
process.once('exit', () => { abertos.forEach((p) => p.kill()); apagar(TEMPORARIA); });

export const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

export async function ate(condicao, ms, passo = 50) {
  for (const fim = Date.now() + ms; Date.now() < fim; await dormir(passo)) if (await condicao()) return true;
  return false;
}

export async function abrirNavegador({ largura = 1280, altura = 900, argumentos = [] } = {}) {
  const programa = LUGARES.find((c) => c && existsSync(c));
  if (!programa) throw new Error('Não achei o Edge nem o Chrome. Informe o caminho na variável NAVEGADOR.');
  const perfil = mkdtempSync(join(TEMPORARIA, 'perfil-')), porta = join(perfil, 'DevToolsActivePort');
  const processo = spawn(programa, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, `--window-size=${largura},${altura}`,
    '--no-first-run', '--no-default-browser-check', '--disable-sync', '--disable-audio-output', '--autoplay-policy=no-user-gesture-required',
    '--auto-select-tab-capture-source-by-title=demonstra', '--lang=pt-BR', ...argumentos, 'about:blank'], { stdio: 'ignore' });
  abertos.add(processo);
  if (!await ate(() => existsSync(porta) && readFileSync(porta, 'utf8').includes('\n/'), 15000)) throw new Error('O navegador não abriu.');
  const [numero, caminho] = readFileSync(porta, 'utf8').split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${numero}${caminho.trim()}`), esperas = new Map(), ouvintes = new Map();
  await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = erro; });
  let n = 0;
  const pedir = (method, params = {}, sessionId) => new Promise((ok, erro) => {
    esperas.set(++n, { ok, erro, method });
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data), e = esperas.get(m.id);
    if (!m.id) return ouvintes.get(m.sessionId)?.(m.method, m.params);
    esperas.delete(m.id);
    if (m.error) e?.erro(new Error(`${e.method}: ${m.error.message}`)); else e?.ok(m.result);
  };

  async function pagina(url, antes = '') {
    const { targetId } = await pedir('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await pedir('Target.attachToTarget', { targetId, flatten: true });
    let carregou, aoEvento = () => {};
    const p = {
      erros: [],
      cdp: (metodo, dados) => pedir(metodo, dados, sessionId),
      // Roda uma função dentro da página, como se fosse um gesto da pessoa.
      async rodar(funcao, ...valores) {
        const r = await p.cdp('Runtime.evaluate', { expression: `(${funcao})(...${JSON.stringify(valores)})`, awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      texto: (id) => p.rodar((i) => document.getElementById(i).textContent, id),
      clicar: (id) => p.rodar((i) => document.getElementById(i).click(), id),
      escolher: (id, valor) => p.rodar((i, v) => { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event('change')); }, id, valor),
      frente: () => pedir('Target.activateTarget', { targetId }),
      fechar: () => pedir('Target.closeTarget', { targetId }),
      ouvir: (f) => { aoEvento = f; },
      async ir(destino) {
        const pronto = new Promise((r) => { carregou = r; });
        await p.cdp('Page.navigate', { url: destino });
        await pronto;
      },
      async foto(arquivo) {
        const { data } = await p.cdp('Page.captureScreenshot', { format: 'png' });
        writeFileSync(arquivo, Buffer.from(data, 'base64'));
      },
    };
    ouvintes.set(sessionId, (metodo, d) => {
      if (metodo === 'Page.loadEventFired') carregou?.();
      if (metodo === 'Runtime.exceptionThrown') p.erros.push(d.exceptionDetails.exception?.description || d.exceptionDetails.text);
      if (metodo === 'Log.entryAdded' && d.entry.level === 'error') p.erros.push(d.entry.text);
      aoEvento(metodo, d);
    });
    for (const m of ['Page.enable', 'Runtime.enable', 'Log.enable']) await p.cdp(m);
    if (antes) {
      await p.cdp('Page.setBypassCSP', { enabled: true });     // o medidor entra por um endereço blob:
      await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: antes });
    }
    await p.ir(url);
    return p;
  }

  async function fechar() {
    const saiu = new Promise((r) => processo.once('exit', r));
    pedir('Browser.close').catch(() => {});
    await Promise.race([saiu, dormir(4000)]);
    processo.kill();
    abertos.delete(processo);
    apagar(perfil);
  }
  return { pagina, fechar };
}

// Medidor independente do app: escuta o som que sai do vídeo e o que sai da dublagem e anota, no mesmo relógio, quando cada
// fala começa e termina.
function medidor() {
  const Original = window.AudioWorkletNode, criar = AudioContext.prototype.createMediaElementSource;
  const codigo = `registerProcessor('escuta', class extends AudioWorkletProcessor {
    constructor() { super(); this.mudo = 99; }
    process([[canal]]) {
      let soma = 0;
      if (canal) for (const x of canal) soma += x * x;
      const passo = 128 / sampleRate;
      if (canal && Math.sqrt(soma / canal.length) > 0.012) {
        if (this.mudo > 0.45) this.port.postMessage(['inicio', currentTime]);
        this.mudo = 0;
      } else {
        if (this.mudo <= 0.45 && this.mudo + passo > 0.45) this.port.postMessage(['fim', currentTime - 0.45]);
        this.mudo += passo;
      }
      return true;
    } });`;
  window.sons = [];
  async function escutar(contexto, no) {
    await contexto.audioWorklet.addModule(URL.createObjectURL(new Blob([codigo], { type: 'text/javascript' })));
    const escuta = new Original(contexto, 'escuta'), mudo = contexto.createGain();
    mudo.gain.value = 0;
    no.connect(escuta).connect(mudo).connect(contexto.destination);
    escuta.port.onmessage = ({ data: [tipo, quando] }) => {
      const t = contexto.getOutputTimestamp();
      window.sons.push([tipo, performance.timeOrigin + t.performanceTime + (quando - t.contextTime) * 1000]);
    };
  }
  window.AudioWorkletNode = class extends Original {
    constructor(contexto, nome, opcoes) { super(contexto, nome, opcoes); if (nome === 'tocador') escutar(contexto, this).catch(() => {}); }
  };
  AudioContext.prototype.createMediaElementSource = function (elemento) {
    const no = criar.call(this, elemento);
    escutar(this, no).catch(() => {});
    return no;
  };
}

// Liga o app em simulação e abre as duas guias: o vídeo de demonstração e o Dublador. `gancho` é código que entra nas duas
// páginas antes das delas.
const SIMULADOR = [fileURLToPath(new URL('simulador.py', import.meta.url)), '--sem-navegador', '--porta', '0'];

export async function montar({ programa = SIMULADOR, extra = [], gancho = '', ...opcoes } = {}) {
  const local = spawn(PYTHON, ['-B', ...programa, ...extra], { stdio: ['ignore', 'pipe', 'inherit'] });
  abertos.add(local);
  let dito = '';
  local.stdout.on('data', (d) => { dito += d; });
  if (!await ate(() => dito.includes('/video'), 15000)) throw new Error('O simulador não abriu.');
  const [app, servico] = dito.match(/http:\/\/127\.0\.0\.1:\d+/g), navegador = await abrirNavegador(opcoes), antes = `(${medidor})();${gancho}`;
  const video = await navegador.pagina(`${servico}/video`, antes), tela = await navegador.pagina(app, antes);
  const estado = () => tela.rodar(() => document.body.dataset.estado);
  await ate(() => tela.rodar(() => document.getElementById('teto').options.length > 0), 5000);
  return {
    app, servico, navegador, video, tela, estado, antes,
    chegar: (nome, ms = 15000) => ate(async () => await estado() === nome, ms),
    cenario: (mudanca) => fetch(`${servico}/cenario`, { method: 'POST', body: JSON.stringify(mudanca) }),
    registro: async () => (await (await fetch(`${servico}/registro`)).json()),
    conexoes: async () => (await (await fetch(`${servico}/registro`)).json()).eventos.filter((e) => e.evento === 'pronta'),
    async comecar() { await tela.clicar('botao'); return ate(async () => await estado() === 'dublando', 8000); },
    tocar: (repetir = false) => video.rodar((laco) => {
      const som = document.getElementById('som');
      som.loop = laco;
      som.currentTime = 0;
      if (som.paused) document.getElementById('tocar').click();
    }, repetir),
    painel: () => tela.rodar(() => {
      const t = (id) => document.getElementById(id).textContent, numero = (id) => parseFloat(t(id).replace('US$ ', '').replace(',', '.'));
      return { estado: document.body.dataset.estado, aviso: document.getElementById('aviso').hidden ? '' : t('aviso-texto'), atraso: numero('atraso'),
        gasto: numero('gasto'), mes: numero('mes'), folga: numero('folga'), cortes: numero('cortes'), quedas: numero('quedas'), perdida: numero('perdida'),
        economia: t('economia'), traducao: t('traducao'), original: t('fala') };
    }),
    async sons() { return { video: await video.rodar(() => window.sons), dublagem: await tela.rodar(() => window.sons) }; },
    async fechar() { await navegador.fechar(); local.kill(); abertos.delete(local); },
  };
}
