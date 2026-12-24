// Refaz as imagens da página do projeto com o app de verdade, sem abrir janela, sem internet e sem gasto:
//
//     node teste/gravar_demonstracao.mjs [pasta=docs] [gif] [telas]
//
// `demo.gif` e `demo.mp4` saem da mesma gravação: a guia do vídeo em inglês, a guia do Dublador e o som que o app tocou.
// A tradução vem do serviço falso, que repete uma sessão real com a mesma voz e os mesmos tempos. As guias desenhadas no
// alto, o cursor e a faixa de texto são da montagem. Precisa do Edge ou do Chrome e, para o GIF e o vídeo, do ffmpeg.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirNavegador, ate, dormir, montar } from './navegador.mjs';

const pedidos = process.argv.slice(2), partes = pedidos.filter((p) => p === 'gif' || p === 'telas');
const PASTA = resolve(pedidos.find((p) => !partes.includes(p)) || 'docs'), quero = (p) => !partes.length || partes.includes(p);
const LARGURA = 960, ALTURA = 540, GUIAS = 40, FAIXA = 56;      // medidas da montagem, em pixels
const ORIGINAL = 20;                                            // volume do som original no vídeo, em %
const ESCOLHA = 800;                                            // tempo para escolher a guia, em ms
const FRASES = [[0, 'Bom dia a todos.'], [1.82, 'Hoje estamos lançando um novo modelo para desenvolvedores.'],   // segundos desde a primeira voz
  [5.4, 'Ele é mais rápido, mais barato e muito melhor em escrever código.'], [10.61, 'Mal podemos esperar para ver o que vocês vão construir com ele.']];

mkdirSync(join(PASTA, 'telas'), { recursive: true });
if (quero('gif')) await gravar();
if (quero('telas')) await fotografar();
process.exit(0);

// ---------------------------------------------------------------------- GIF e vídeo

// Entra nas páginas: guarda o som que o Dublador manda para a caixa e dá à escolha da guia o tempo que uma pessoa levaria.
function gravadorDeSom(espera) {
  const ligar = AudioNode.prototype.connect;
  const codigo = `registerProcessor('gravador', class extends AudioWorkletProcessor {
    process([[canal]]) { if (canal) this.port.postMessage([currentTime, canal.slice()]); return true; } });`;
  window.gravado = { partes: [], inicio: 0 };
  const escolher = navigator.mediaDevices?.getDisplayMedia.bind(navigator.mediaDevices);
  if (escolher) navigator.mediaDevices.getDisplayMedia = async (o) => { await new Promise((r) => setTimeout(r, espera)); return escolher(o); };
  AudioNode.prototype.connect = function (destino, ...resto) {
    if (destino instanceof AudioDestinationNode && this instanceof GainNode && this.gain.value > 0) {
      const contexto = this.context;
      contexto.audioWorklet.addModule(URL.createObjectURL(new Blob([codigo], { type: 'text/javascript' }))).then(() => {
        const no = new AudioWorkletNode(contexto, 'gravador'), mudo = contexto.createGain();
        let primeiro;
        mudo.gain.value = 0;
        ligar.call(ligar.call(ligar.call(this, no), mudo), contexto.destination);
        no.port.onmessage = ({ data: [quando, som] }) => {
          const t = contexto.getOutputTimestamp();
          primeiro ??= quando;
          window.gravado.inicio = performance.timeOrigin + t.performanceTime + (primeiro - t.contextTime) * 1000;
          window.gravado.partes.push(som);
        };
      });
    }
    return ligar.call(this, destino, ...resto);
  };
}

async function gravar() {
  const m = await montar({ gancho: `(${gravadorDeSom})(${ESCOLHA});` }), quadros = [], marcas = {};
  const paginas = { video: m.video, dublador: m.tela };
  for (const [nome, p] of Object.entries(paginas)) {
    await p.cdp('Emulation.setDeviceMetricsOverride', { width: LARGURA, height: ALTURA, deviceScaleFactor: 1, mobile: false });
    await p.cdp('Emulation.setScrollbarsHidden', { hidden: true });
    p.ouvir((metodo, d) => {
      if (metodo !== 'Page.screencastFrame') return;
      if (larguraDoPng(d.data) >= LARGURA) quadros.push({ nome, t: d.metadata.timestamp * 1000, png: d.data });
      p.cdp('Page.screencastFrameAck', { sessionId: d.sessionId }).catch(() => {});
    });
  }
  const filmar = (p) => p.cdp('Page.startScreencast', { format: 'png', everyNthFrame: 2 });
  const marcar = (nome) => { marcas[nome] = Date.now(); };
  const meio = (p, id) => p.rodar((i) => { const r = document.getElementById(i).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, id);
  const clicar = async (p, [x, y]) => {
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await p.cdp('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 });
  };

  // Cena 1: a pessoa começa a dublagem.
  await prepararTela(m);
  await m.tela.rodar((v) => { const e = document.getElementById('original'); e.value = v; e.dispatchEvent(new Event('input')); }, ORIGINAL);
  await m.tela.frente();
  await dormir(300);
  const botao = await meio(m.tela, 'botao');
  const play = await meio(m.video, 'tocar');
  await filmar(m.tela);
  await filmar(m.video);
  marcar('abre');
  await dormir(1200);
  marcar('comeca');
  await clicar(m.tela, botao);

  // Cena 2: escolhida a guia, o navegador vai para ela sozinho. O Dublador continua trabalhando escondido.
  if (!await ate(() => quadros.some((q) => q.nome === 'video' && q.t > marcas.comeca), 8000)) throw new Error('A guia do vídeo não veio para a frente.');
  marcar('video');
  if (!await m.chegar('dublando', 8000)) throw new Error('A dublagem não começou.');
  await dormir(200);
  marcar('play');
  await clicar(m.video, play);
  await dormir(19300);
  marcar('fimDoVideo');

  // Cena 3: de volta ao Dublador, nas medidas e no texto.
  await m.tela.frente();
  await m.tela.rodar(() => document.querySelector('.leituras').scrollIntoView({ block: 'start' }) || scrollBy(0, -28));
  await dormir(400);
  marcar('texto');
  await dormir(3500);
  marcar('fim');

  const { video, dublagem } = await m.sons(), painel = await m.painel();
  const som = await m.tela.rodar(() => {
    const { partes, inicio } = window.gravado, tudo = new Int16Array(partes.reduce((n, p) => n + p.length, 0));
    let i = 0, texto = '';
    for (const p of partes) for (const x of p) tudo[i++] = Math.max(-1, Math.min(1, x)) * 32767;
    const bytes = new Uint8Array(tudo.buffer);
    for (let k = 0; k < bytes.length; k += 32768) texto += String.fromCharCode(...bytes.subarray(k, k + 32768));
    return { inicio, dados: btoa(texto) };
  });
  const erros = m.tela.erros;
  await m.fechar();
  const inicio = (lista) => lista.find((s) => s[0] === 'inicio')[1];
  console.log(`Fala até a voz: ${((inicio(dublagem) - inicio(video)) / 1000).toFixed(2)} s; na tela: ${painel.atraso} s; cortes: ${painel.cortes}; ${quadros.length} quadros${erros.length ? `; erros: ${erros}` : ''}`);
  await montarFilmes({ quadros, marcas, botao, play, som, ingles: inicio(video) });
}

// Deixa a tela como a de quem já usa: um gasto anterior no mês e, no lugar do aviso de simulação, o selo de sempre.
async function prepararTela(m) {
  await m.tela.rodar(async () => {
    const id = crypto.randomUUID(), mandar = (rota, d) => fetch(rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...d }) });
    await mandar('/api/token', {});
    await mandar('/api/parar', { entrada: 3900, saida: 3900 });
  });
  await m.tela.ir(m.app);
  await dormir(400);
  await seloDeSempre(m);
}

async function seloDeSempre(m) {
  const selo = (await (await fetch(m.app)).text()).match(/id="selo">([^<]+)/)[1];
  await m.tela.rodar((texto) => {
    const e = document.getElementById('selo');
    new MutationObserver(() => { if (e.textContent !== texto) e.textContent = texto; }).observe(e, { childList: true });
    e.textContent = texto;
  }, selo);
}

async function montarFilmes({ quadros, marcas, botao, play, som, ingles }) {
  // Trechos de cada filme: [guia, começo, fim] em instantes da gravação.
  const longo = [['dublador', marcas.abre, marcas.video], ['video', marcas.video, marcas.fimDoVideo], ['dublador', marcas.texto, marcas.fim]];
  const curto = [['dublador', marcas.abre + 500, marcas.video], ['video', marcas.video, marcas.play + 8000], ['dublador', marcas.texto, marcas.texto + 2600]];
  const pasta = mkdtempSync(join(tmpdir(), 'dublador-filme-'));
  try {
    // Som do vídeo: o português como saiu do app e, por baixo, o inglês no volume que a tela mostra.
    writeFileSync(join(pasta, 'pt.pcm'), Buffer.from(som.dados, 'base64'));
    const voz = envelope(Buffer.from(som.dados, 'base64')), primeira = som.inicio + voz.findIndex((v) => v > 0.05) * 40;
    const cena = { quadros, marcas, botao, play, ingles, primeira, voz, vozInicio: som.inicio };
    await Promise.all([[join(pasta, 'g'), curto, 12.5], [join(pasta, 'v'), longo, 25]].map(async (filme) => {
      const estudio = await abrirEstudio();
      await estudio.filme(...filme, cena);
      await estudio.fechar();
    }));
    ffmpeg(['-framerate', '12.5', '-i', join(pasta, 'g', '%05d.png'), '-filter_complex',
      'split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', '-loop', '0', join(PASTA, 'demo.gif')]);
    const zero = (quando) => {        // instante da gravação -> instante do filme, em ms
      let antes = 0;
      for (const [, a, b] of longo) { if (quando < b) return Math.round(antes + Math.max(0, quando - a)); antes += b - a; }
      return Math.round(antes);
    };
    const desde = Math.max(som.inicio, longo[1][1]);        // o som é gravado desde que o app liga a saída
    ffmpeg(['-framerate', '25', '-i', join(pasta, 'v', '%05d.png'), '-ss', String((desde - som.inicio) / 1000), '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', join(pasta, 'pt.pcm'),
      '-i', fileURLToPath(new URL('ingles.wav', import.meta.url)), '-filter_complex',
      `[1]aresample=48000,adelay=${zero(desde)}:all=1,apad[pt];[2]aresample=48000,volume=${ORIGINAL / 100},adelay=${zero(ingles) - 130}:all=1,apad[en];[pt][en]amix=2:normalize=0,alimiter=limit=0.95[som]`,
      '-map', '0:v', '-map', '[som]', '-shortest', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', join(PASTA, 'demo.mp4')]);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
}

function larguraDoPng(dados) {
  return Buffer.from(dados.slice(0, 44), 'base64').readUInt32BE(16);
}

function ffmpeg(argumentos) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...argumentos], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr || r.error}`);
}

// Volume da voz a cada 40 ms, de 0 a 1.
function envelope(pcm) {
  const passo = 960, volumes = [];
  for (let i = 0; i + passo * 2 <= pcm.length; i += passo * 2) {
    let soma = 0;
    for (let k = 0; k < passo; k++) soma += (pcm.readInt16LE(i + k * 2) / 32768) ** 2;
    volumes.push(Math.min(1, Math.sqrt(soma / passo) * 7));
  }
  return volumes;
}

// O estúdio é uma página que junta guia, cursor e faixa num quadro só. Cada quadro é desenhado para um instante exato.
async function abrirEstudio() {
  const web = (nome) => readFileSync(new URL(`../web/${nome}`, import.meta.url)), fonte = web('hanken.woff2').toString('base64');
  const cor = Object.fromEntries([...web('estilo.css').toString().matchAll(/--([a-z-]+): (#[0-9a-f]{6});/g)].map((c) => [c[1], c[2]]));
  const html = `<!doctype html><meta charset="utf-8"><style>
    @font-face { font-family: Hanken; src: url(data:font/woff2;base64,${fonte}) format('woff2'); font-weight: 100 900; }
    * { box-sizing: border-box; } body { margin: 0; width: ${LARGURA}px; height: ${GUIAS + ALTURA + FAIXA}px; overflow: hidden; }
    #guias { height: ${GUIAS}px; display: flex; align-items: flex-end; gap: 4px; padding: 0 12px; background: #2a2a2e; font: 550 14px Hanken; }
    .guia { display: flex; align-items: center; gap: 9px; height: 32px; padding: 0 18px 0 14px; border-radius: 9px 9px 0 0; color: #d6d6d2; }
    .guia svg { width: 16px; height: 16px; flex: none; }
    .video .guia.v { background: #e3e3e0; color: #141416; } .dublador .guia.d { background: ${cor.fundo}; color: ${cor.texto}; }
    #tela { display: block; width: ${LARGURA}px; height: ${ALTURA}px; }
    #faixa { height: ${FAIXA}px; display: flex; align-items: center; justify-content: center; gap: 14px; background: #2a2a2e; color: #f4f4f2; font: 600 22px 'Segoe UI', Hanken; }
    #faixa svg { width: 34px; height: 30px; color: ${cor.acento}; } #faixa.voz { color: ${cor.acento}; }
    #cursor { position: absolute; left: 0; top: 0; width: 26px; height: 26px; }
    #toque { position: absolute; width: 44px; height: 44px; margin: -22px; border: 3px solid ${cor.acento}; border-radius: 50%; }
  </style><body><div id="guias"><span class="guia v"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="8" fill="#0f7b6c"/><path d="M6.2 4.8v6.4l5-3.2z" fill="#fff"/></svg>Vídeo em inglês</span>
  <span class="guia d"><svg viewBox="0 0 28 28"><path d="M4 10v8m5-13v18m5-15v12m5-17v22m5-15v8" fill="none" stroke="${cor.acento}" stroke-width="2.4" stroke-linecap="round"/></svg>Dublador ao Vivo</span></div>
  <canvas id="tela" width="${LARGURA}" height="${ALTURA}"></canvas><div id="faixa"></div>
  <div id="toque" hidden></div><svg id="cursor" viewBox="0 0 24 24"><path d="M4 2l15.5 11.2-7 1 4 7.3-3 1.6-4-7.4L4 20.4z" fill="#141416" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
  const navegador = await abrirNavegador(), pagina = await navegador.pagina('about:blank');
  await pagina.cdp('Emulation.setDeviceMetricsOverride', { width: LARGURA, height: GUIAS + ALTURA + FAIXA, deviceScaleFactor: 1, mobile: false });
  const { frameTree } = await pagina.cdp('Page.getFrameTree');
  await pagina.cdp('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
  await pagina.rodar(async () => { await document.fonts.load('550 14px Hanken'); await document.fonts.ready; });

  async function filme(pasta, trechos, porSegundo, { quadros, marcas, botao, play, ingles, primeira, voz, vozInicio }) {
    mkdirSync(pasta);
    const total = trechos.reduce((n, [, a, b]) => n + b - a, 0), n = Math.floor(total / 1000 * porSegundo), dissolver = porSegundo < 20 ? 5 : 0;
    const guia = [250, 24], noQuadro = ([x, y]) => [x, y + GUIAS];
    // Por onde o cursor passa: [instante, x, y, clique].
    const [, dois, tres] = trechos, inicio = [LARGURA * 0.56, GUIAS + ALTURA * 0.78];
    const rota = [[trechos[0][1], ...inicio], [marcas.comeca - 650, ...inicio], [marcas.comeca - 80, ...noQuadro(botao), marcas.comeca], [marcas.play - 750, ...noQuadro(botao)], [marcas.play - 80, ...noQuadro(play), marcas.play], [marcas.play + 500, ...noQuadro(play)], [marcas.play + 1100, 900, 560],
      [dois[2] - 640, 900, 560], [dois[2] - 60, ...guia, dois[2] - 40], [tres[1], ...guia], [tres[1] + 250, ...guia], [tres[1] + 900, 640, 250], [tres[2] + 1, 640, 250]];
    let primeiro = null, atual = -1;                 // o fim do GIF se dissolve no primeiro quadro, para a volta não dar tranco
    for (let q = 0; q < n; q++) {
      let resto = q * 1000 / porSegundo, trecho = 0;
      while (resto >= trechos[trecho][2] - trechos[trecho][1]) { resto -= trechos[trecho][2] - trechos[trecho][1]; trecho++; }
      const [nome, comeco] = trechos[trecho], t = comeco + resto;
      let k = quadros.findLastIndex((f) => f.nome === nome && f.t <= t && f.t >= comeco - 400);
      if (k < 0) k = quadros.findIndex((f) => f.nome === nome && f.t >= comeco);
      const p = Math.max(1, rota.findIndex((r) => r[0] > t)), [a, b] = [rota[p - 1], rota[p]];
      const c = (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, (t - a[0]) / Math.max(1, b[0] - a[0]))))) / 2;
      const clique = rota.find((r) => r[3] && t >= r[3] && t < r[3] + 260), fala = FRASES.findLast(([s]) => primeira + s * 1000 <= t);
      const faixa = trecho === 0 ? [t < marcas.comeca ? 'Clique em Começar a dublar' : 'Escolha a guia do vídeo']
        : trecho === 2 ? ['O atraso e o gasto ficam na tela']
          : fala ? [fala[1], voz[Math.floor((t - vozInicio) / 40)] || 0] : [t < ingles + 1200 ? 'O vídeo fala inglês' : 'A voz em português vem cerca de 4 segundos depois'];
      const novo = k !== atual ? quadros[k].png : null;
      atual = k;
      await pagina.rodar(async (nome, png, x, y, toque, [texto, forca]) => {
        const el = (id) => document.getElementById(id);
        document.body.className = nome;
        if (png) {
          const img = new Image();
          img.src = `data:image/png;base64,${png}`;
          await img.decode();
          el('tela').getContext('2d').drawImage(img, 0, 0);
        }
        el('cursor').style.transform = `translate(${x - 4}px, ${y - 2}px)`;
        el('toque').hidden = !toque;
        if (toque) Object.assign(el('toque').style, { left: `${x}px`, top: `${y}px`, opacity: 1 - toque, transform: `scale(${0.4 + toque * 0.8})` });
        el('faixa').className = forca === undefined ? '' : 'voz';
        const barras = [5, 9, 7, 11, 6].map((h, i) => { const a = 2.5 + h * (forca || 0) * (i % 2 ? 1 : 0.85); return `M${4 + i * 5} ${14 - a}v${a * 2}`; }).join('');
        el('faixa').innerHTML = (forca === undefined ? '' : `<svg viewBox="0 0 28 28"><path d="${barras}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`) + `<span>${texto}</span>`;
      }, nome, novo, a[1] + (b[1] - a[1]) * c, a[2] + (b[2] - a[2]) * c, clique ? (t - clique[3]) / 260 : 0, faixa);
      if (dissolver && q >= n - dissolver) {
        await pagina.rodar(async (png, forca) => {
          const img = document.getElementById('volta') || document.body.appendChild(Object.assign(new Image(), { id: 'volta', src: `data:image/png;base64,${png}` }));
          await img.decode();
          img.style.cssText = `position:absolute;left:0;top:0;opacity:${forca}`;
        }, primeiro, (q - n + dissolver + 1) / (dissolver + 1));
      }
      const { data } = await pagina.cdp('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
      primeiro ??= data;
      writeFileSync(join(pasta, `${String(q).padStart(5, '0')}.png`), Buffer.from(data, 'base64'));
    }
    await pagina.rodar(() => document.getElementById('volta')?.remove());
    console.log(`${n} quadros, ${(n / porSegundo).toFixed(1)} s`);
  }
  return { filme, fechar: navegador.fechar };
}

// ---------------------------------------------------------------------- fotos da tela

async function fotografar() {
  const ver = async (m, nome, ate, de, folga = 28) => {  // do bloco `de` (ou do topo) até o fim do bloco `ate`
    const janela = (height) => m.tela.cdp('Emulation.setDeviceMetricsOverride', { width: LARGURA, height, deviceScaleFactor: 2, mobile: false });
    await m.tela.cdp('Emulation.setScrollbarsHidden', { hidden: true });       // só vale na próxima mudança de tamanho
    await janela(700);
    const [topo, fim] = await m.tela.rodar(([de, ate, folga]) => {
      const borda = (bloco, lado) => document.querySelector(bloco).getBoundingClientRect()[lado] + scrollY;
      return [de ? borda(de, 'top') - 32 : 0, borda(ate, 'bottom') + folga];
    }, [de, ate, folga]);
    await janela(Math.round(fim - topo));
    await m.tela.rodar((y) => scrollTo(0, y), topo);
    await dormir(350);
    await m.tela.foto(join(PASTA, 'telas', `${nome}.png`));
    console.log(`telas/${nome}.png`);
  };
  await Promise.all([
    (async () => {                       // primeira vez: falta a chave
      const m = await montar({ extra: ['--sem-chave'] });
      await seloDeSempre(m);
      await ver(m, 'chave', '.comando');
      await m.fechar();
    })(),
    (async () => {                       // parado, dublando, em espera e reconectando
      const m = await montar();
      await prepararTela(m);
      await ver(m, 'parado', '.mixer');
      await m.comecar();
      await m.tocar();
      await dormir(11000);                                         // com o vídeo ainda falando
      await ver(m, 'dublando', '.mixer');
      if (!await m.chegar('espera', 30000)) throw new Error('Não entrou em espera.');
      await ver(m, 'espera', '.comando');
      await m.tocar(true);
      await dormir(6000);
      await m.cenario({ fora_ate: Date.now() / 1000 + 6 });
      if (!await m.chegar('reconectando', 4000)) throw new Error('Não caiu.');
      await ver(m, 'reconectando', '.comando');
      await m.fechar();
    })(),
    (async () => {                       // teto do mês e página de custo
      const m = await montar();
      await prepararTela(m);
      await m.tela.escolher('teto-mes', '2');
      await dormir(300);
      await m.tela.clicar('botao');
      await dormir(400);
      await ver(m, 'teto', '.comando');
      await m.tela.ir(`${m.app}/comparativo`);
      await ver(m, 'custo', '.tabela', 'section', 14);
      await m.fechar();
    })(),
  ]);
}
