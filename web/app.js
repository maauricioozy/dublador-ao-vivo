// Tela do Dublador: liga a captura da guia, a sessão de tradução e o tocador, e mostra atraso e gasto.
import { Sessao } from './sessao.js';

const $ = (id) => document.getElementById(id);
const PULSO = 10000;              // intervalo entre os avisos de gasto ao programa local
const ULTIMA_FRASE = 11;          // segundos de dublagem guardados no teto, para a última frase terminar dentro dele
const PAUSA_FALA = 800;           // silêncio, em ms, que separa uma fala da outra
const DESCANSO = 2500;            // dublagem calada por esse tempo, em ms: já tinha alcançado o original
const TITULO = document.title;

const ESTADOS = {
  parado: ['Parado', 'Ouça em português.', 'Abra o vídeo ou a live em outra guia. O restante fica por aqui.'],
  escolhendo: ['Escolhendo a guia', 'Escolha a guia do vídeo.', 'Deixe marcada a opção de compartilhar também o áudio da guia.'],
  conectando: ['Conectando', 'Preparando a tradução.', 'O que já está sendo dito fica guardado e entra na tradução.'],
  dublando: ['Dublando', 'Pode assistir.', 'Volte para a guia do vídeo. A dublagem continua daqui.'],
  espera: ['Em espera', 'O vídeo está em silêncio.', 'Nada está sendo gasto. A dublagem volta sozinha com o som.'],
  reconectando: ['Reconectando', 'Retomando a conversa.', 'A fala dos últimos segundos está guardada e entra quando a conexão voltar.'],
  encerrando: ['Encerrando', 'Terminando a última frase.', 'Falta pouco.'],
};
const FINAIS = {
  fim: 'O compartilhamento da guia terminou.',
  rede: 'Fiquei 10 minutos sem conseguir conexão e parei. Confira a internet e comece de novo.',
  cota: 'O Google limitou o uso desta chave por enquanto. Espere alguns minutos e comece de novo.',
  modelo: 'A sua chave ainda não tem acesso ao modelo de tradução ao vivo do Google.',
  chave_recusada: 'O Google recusou a chave configurada neste computador. Atualize a chave e abra o aplicativo de novo.',
  recusado: 'O Google não aceitou a tradução ao vivo para a sua conta ou região.',
  limite_sessao: 'O teto desta sessão foi atingido. Para continuar, aumente o teto ou comece outra sessão.',
  limite_mes: 'O teto do mês foi atingido. Para continuar, aumente o teto do mês.',
  assumida: 'A dublagem continuou em outra janela.',
  ocupado: 'O Dublador já está em uso em outra janela.',
  sem_custo: 'Esta é a prévia sem gasto: a tela funciona, mas nada é enviado ao Google.',
  servidor: 'O Dublador teve um erro interno. Feche o aplicativo e abra de novo.',
};

let cfg = null;                   // o que o programa local informa: chave, ajustes e gasto do mês
let s = null;                     // a sessão em andamento
let seguir = true;

// ---------------------------------------------------------------------- formatos e recados

const decimal = (x, n = 1) => Number(x).toFixed(n).replace('.', ',');
const dinheiro = (x) => `US$ ${decimal(x, 2)}`;
const relogio = (seg) => `${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(Math.floor(seg % 60)).padStart(2, '0')}`;
function duracao(seg) {
  if (seg < 60) return 'menos de 1 min';
  const min = Math.floor(seg / 60), h = Math.floor(min / 60);
  return h ? `${h} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`;
}

function avisar(texto = '', assumir = false) {
  $('aviso-texto').textContent = texto;
  $('aviso').hidden = !texto;
  $('assumir').hidden = !assumir;
}

function mostrarEstado(nome) {
  document.body.dataset.estado = nome;
  [$('estado-texto').textContent, $('titulo').textContent, $('instrucao').textContent] = ESTADOS[nome];
  document.title = nome === 'parado' ? TITULO : `${ESTADOS[nome][0]} · ${TITULO}`;
  const ativo = nome !== 'parado';
  $('botao-texto').textContent = ativo ? 'Parar dublagem' : 'Começar a dublar';
  $('botao-icone').textContent = ativo ? '■' : '▶';
  $('botao').classList.toggle('parar', ativo);
  $('fechar').disabled = $('chave-trocar').disabled = $('chave-apagar').disabled = ativo;
}

// ---------------------------------------------------------------------- programa local

async function postar(rota, dados, opcoes = {}) {
  let r;
  try {
    r = await fetch(rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados), ...opcoes });
  } catch {
    throw Object.assign(new Error('O programa do Dublador não está respondendo. Abra-o de novo pelo atalho: a dublagem continua sozinha.'), { codigo: 'local' });
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.erro || FINAIS.servidor), { codigo: d.codigo || 'servidor' });
  return d;
}

function opcoes(id, valores, texto) {
  $(id).replaceChildren(...valores.map((v) => new Option(texto(v), v)));
}

function aplicar(novo) {
  const primeira = !cfg;
  cfg = novo;
  if (primeira) {
    opcoes('teto', cfg.opcoes.teto_sessao, dinheiro);
    opcoes('teto-mes', cfg.opcoes.teto_mes, dinheiro);
  }
  $('teto').value = cfg.ajustes.teto_sessao;
  $('teto-mes').value = cfg.ajustes.teto_mes;
  $('voz').value = cfg.ajustes.voz;
  const situacao = {
    cofre: 'A chave vem do cofre deste computador.',
    variavel: 'A chave vem da variável de ambiente GEMINI_API_KEY.',
    guardada: 'Guardada só neste computador. Ela nunca aparece nesta tela.',
    ilegivel: 'A chave guardada não abre nesta conta do computador. Cole a chave de novo.',
  };
  $('chave-situacao').textContent = situacao[cfg.chave] || 'Nenhuma chave guardada.';
  document.querySelector('.chave-acoes').hidden = !['guardada', 'ilegivel'].includes(cfg.chave);
  if (!cfg.chave || cfg.chave === 'ilegivel') pedirChave();
  if (cfg.simulacao) $('selo').textContent = 'Simulação, sem internet e sem gasto';
  else if (cfg.sem_custo) $('selo').textContent = 'Prévia, sem gasto';
  desenhar();
}

async function carregar() {
  try {
    const r = await fetch('/api/config');
    if (!r.ok) throw new Error();
    aplicar(await r.json());
  } catch {
    avisar('O programa do Dublador não respondeu. Abra-o de novo pelo atalho.');
  }
}

async function ajustar(mudanca) {
  try {
    aplicar(await postar('/api/ajustes', mudanca));
    return true;
  } catch (e) {
    avisar(e.message);
    if (cfg) aplicar(cfg);
    return false;
  }
}

// ---------------------------------------------------------------------- chave

function pedirChave(recado = '') {
  const tem = Boolean(cfg?.chave) && cfg.chave !== 'ilegivel';
  $('chave-painel').hidden = false;
  $('chave-titulo').textContent = tem ? 'Trocar a chave do Gemini' : 'Falta só a sua chave do Gemini';
  $('chave-cancelar').hidden = !tem;
  $('botao').hidden = true;
  $('chave-erro').textContent = recado;
  $('chave-erro').hidden = !recado;
}

function fecharChave() {
  $('chave').value = '';
  $('chave-painel').hidden = true;
  $('botao').hidden = false;
}

async function guardarChave(ev) {
  ev.preventDefault();
  const valor = $('chave').value.trim();
  if (!valor) return;
  $('chave-guardar').disabled = true;
  $('chave-erro').hidden = true;
  try {
    const novo = await postar('/api/chave', { chave: valor });
    fecharChave();
    aplicar(novo);
    avisar();
    $('botao').focus();
  } catch (e) {
    pedirChave(e.message);
  } finally {
    $('chave-guardar').disabled = false;
  }
}

// ---------------------------------------------------------------------- sessão

const usd = () => (s ? s.entrada * cfg.preco.entrada + s.saida * cfg.preco.saida : 0);

async function comecar(assumir = false) {
  if (s) return parar();
  if (!cfg) return carregar();
  if (!cfg.chave || cfg.chave === 'ilegivel') return pedirChave();
  if (cfg.mes + ULTIMA_FRASE * cfg.preco.saida >= cfg.ajustes.teto_mes) return avisar(FINAIS.limite_mes);
  const minha = s = { id: crypto.randomUUID(), entrada: 0, saida: 0, quedas: 0, perdida: 0, economia: 0, contada: 0,
    mesAntes: cfg.mes, falas: [], medidas: [], medidaEm: null, ultimaVoz: -Infinity, pulsoEm: performance.now(), motivo: '', semPrograma: '', tocador: {}, texto: {}, assumir };
  avisar();
  mostrarEstado('escolhendo');
  const escolha = navigator.mediaDevices.getDisplayMedia({
    video: { displaySurface: 'browser', frameRate: { max: 1 } },
    audio: { suppressLocalAudioPlayback: true, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    preferCurrentTab: false, selfBrowserSurface: 'exclude', systemAudio: 'exclude', windowAudio: 'exclude', monitorTypeSurfaces: 'exclude',
  });
  // Enquanto a pessoa escolhe a guia, a credencial temporária já vai sendo pedida.
  const credencial = pedirCredencial(minha, {}).catch((e) => e);
  try {
    minha.stream = await escolha;
    if (s !== minha) return soltar(minha);
    if (!minha.stream.getAudioTracks().length) return parar('A guia veio sem som. Escolha uma guia do navegador e marque a opção de compartilhar também o áudio.');
    await ligarSom(minha);
    if (s !== minha) return soltar(minha);
    minha.sessao = new Sessao({
      obterToken: (pedido) => pedirCredencial(minha, pedido),
      aoAudio: (amostras) => minha.no.port.postMessage(amostras, [amostras.buffer]),
      aoTexto: escrever,
      aoEstado: mostrarEstado,
      aoEvento: anotar,
      aoConsumo: (c) => { minha.entrada += c.entrada || 0; minha.saida += c.saida || 0; },
      aoFim: terminou,
    });
    limparTextos();
    minha.sessao.iniciar(credencial);
    minha.relogio = setInterval(tique, 250);
  } catch (e) {
    if (s === minha) parar(e.name === 'NotAllowedError' ? 'Nenhuma guia foi escolhida. Quando quiser, é só começar de novo.' : 'Não consegui abrir o som desta guia. Tente de novo ou escolha outra.');
  }
}

async function pedirCredencial(minha, pedido) {
  try {
    const d = await postar('/api/token', { id: minha.id, assumir: minha.assumir, ...pedido });
    minha.assumir = false;
    semPrograma(minha);
    return d;
  } catch (e) {
    minha.recado = e.message;
    if (e.codigo === 'local') semPrograma(minha, e.message);
    throw e;
  }
}

// O programa local parou de responder: põe o recado. Voltou: tira.
function semPrograma(minha, recado = '') {
  if (s !== minha || minha.semPrograma === recado) return;
  minha.semPrograma = recado;
  avisar(recado);
}

async function ligarSom(minha) {
  const { stream } = minha;
  stream.getVideoTracks().forEach((t) => { t.enabled = false; });
  stream.getTracks().forEach((t) => t.addEventListener('ended', () => { if (s === minha) encerrar('fim'); }));
  const entrada = minha.captura = new AudioContext({ sampleRate: 16000 });
  const saida = minha.saidaDeSom = new AudioContext({ sampleRate: 24000, latencyHint: 'interactive' });
  await Promise.all([entrada.audioWorklet.addModule('/captura.js'), saida.audioWorklet.addModule('/tocador.js')]);
  if (s !== minha) return;
  // O som original toca em qualidade cheia, fora do caminho reduzido que vai para a tradução.
  $('som-original').srcObject = new MediaStream(stream.getAudioTracks());
  $('som-original').volume = $('original').value / 100;
  $('som-original').play().catch(() => {});
  const no = new AudioWorkletNode(entrada, 'captura-pcm'), mudo = entrada.createGain();
  mudo.gain.value = 0;
  entrada.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(no).connect(mudo).connect(entrada.destination);
  no.port.onmessage = (e) => aoBloco(minha, e.data);
  minha.no = new AudioWorkletNode(saida, 'tocador', { numberOfInputs: 0, outputChannelCount: [1] });
  minha.no.port.onmessage = (e) => aoTocador(minha, e.data);
  minha.ganho = saida.createGain();
  minha.ganho.gain.value = $('dublagem').value / 100;
  minha.no.connect(minha.ganho).connect(saida.destination);
  for (const c of [entrada, saida]) c.onstatechange = () => { if (s === minha && c.state !== 'closed' && c.state !== 'running') c.resume().catch(() => {}); };
  await Promise.all([entrada.resume(), saida.resume()]);
}

// A cada 100 ms chega um bloco de som da guia. Ele vai para a tradução e move os controles de gasto.
function aoBloco(minha, { pcm, volume }) {
  if (s !== minha || !minha.sessao) return;
  const agora = performance.now();
  if (volume > 0.01) {
    if (agora - minha.ultimaVoz > PAUSA_FALA) minha.falas.push({ inicio: agora - 100, antes: minha.ultimaVoz });
    minha.ultimaVoz = agora;
  }
  $('nivel').value = Math.min(1, volume * 6);
  $('nivel-texto').textContent = volume > 0.004 ? 'Recebendo som' : 'Silêncio';
  if (minha.sessao.estado === 'espera') minha.economia += 0.1;
  minha.sessao.audio(pcm, volume);
  if (s !== minha) return;
  const previsto = usd() + ULTIMA_FRASE * cfg.preco.saida;
  if (previsto >= cfg.ajustes.teto_sessao) return encerrar('limite_sessao');
  if (minha.mesAntes + previsto >= cfg.ajustes.teto_mes) return encerrar('limite_mes');
  if (agora - minha.pulsoEm > PULSO) pulsar(minha, agora);
}

function pulsar(minha, agora) {
  minha.pulsoEm = agora;
  postar('/api/pulso', { id: minha.id, entrada: minha.entrada, saida: minha.saida })
    .then((d) => { minha.mesAntes = Math.max(0, d.mes - d.sessao); semPrograma(minha); })
    .catch((e) => {
      if (e.codigo === 'assumida' && s === minha) parar(e.message);
      else if (e.codigo === 'local') semPrograma(minha, e.message);
    });
}

// Atraso real: do começo de uma fala no vídeo até o som em português sair da caixa. No meio de uma conversa não dá para
// saber qual frase está sendo dublada, então só vale a fala que começou do zero, com a dublagem já em dia e calada.
function aoTocador(minha, d) {
  if (d.voz === undefined) { minha.tocador = d; return; }
  const t = minha.saidaDeSom.getOutputTimestamp(), instante = (seg) => t.performanceTime + (seg - t.contextTime) * 1000;
  const voz = instante(d.voz), calou = d.calou === null ? -Infinity : instante(d.calou);
  const fala = minha.falas.find((f) => f.inicio > calou + DESCANSO && f.antes <= calou);
  minha.falas = minha.falas.filter((f) => f.inicio > voz - 30000);
  if (!fala || voz - fala.inicio < 300) return;
  minha.falas = minha.falas.filter((f) => f.inicio > voz);
  minha.medidas = [...minha.medidas, (voz - fala.inicio) / 1000].slice(-5);
  minha.medidaEm = new Date();
}

function anotar(e) {
  if (!s) return;
  if (e.tipo === 'queda') s.quedas++;
  if (e.tipo === 'perda') s.perdida += e.segundos;
  if (e.tipo === 'reserva') avisar('O modelo principal não respondeu para a sua chave. Continuo com o modelo anterior do Google, que demora um pouco mais.');
  if (e.tipo === 'voz') avisar('O Google não aceitou a voz escolhida. Continuo com a voz que imita quem fala.');
  if (e.tipo === 'suspensao') { s.falas = []; s.no?.port.postMessage({ tipo: 'limpar' }); }
}

// Para de capturar e deixa a última frase terminar.
function encerrar(motivo) {
  if (!s || s.motivo) return;
  s.motivo = motivo;
  s.stream?.getTracks().forEach((t) => t.stop());
  if (s.sessao?.ativa) s.sessao.encerrar(); else parar(FINAIS[motivo]);
}

function terminou(motivo) {
  const final = motivo === 'fim' ? s?.motivo || 'fim' : motivo, recado = s?.recado;
  const minha = !['cofre', 'variavel'].includes(cfg.chave);     // chave colada nesta tela: dá para trocar aqui mesmo
  if (minha && ['chave_recusada', 'sem_chave'].includes(final)) { parar(); return pedirChave(recado); }
  parar(FINAIS[final] || recado || FINAIS.servidor);
  $('assumir').hidden = final !== 'ocupado';
}

function soltar(minha) {
  clearInterval(minha.relogio);
  minha.sessao?.parar();
  minha.stream?.getTracks().forEach((t) => t.stop());
  for (const c of [minha.captura, minha.saidaDeSom]) if (c && c.state !== 'closed') c.close().catch(() => {});
}

function parar(recado = '') {
  const minha = s;
  if (!minha) return;
  soltar(minha);
  $('som-original').srcObject = null;
  desenhar();
  s = null;
  mostrarEstado('parado');
  avisar(recado);
  $('nivel').value = 0;
  $('nivel-texto').textContent = 'Sem sinal';
  $('rodape-status').textContent = minha.entrada ? 'Sessão encerrada. O texto fica aqui até o próximo início.' : '';
  postar('/api/parar', { id: minha.id, entrada: minha.entrada, saida: minha.saida }, { keepalive: true })
    .then((novo) => { if (!s) { const ultimo = $('gasto').textContent; aplicar(novo); $('gasto').textContent = ultimo; } }, () => {});
}

// ---------------------------------------------------------------------- tela

function tique() {
  if (!s) return;
  s.sessao?.bater();
  if (s) desenhar();
}

function mediana(v) {
  const o = [...v].sort((a, b) => a - b), m = o.length >> 1;
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

function desenhar() {
  if (!cfg) return;
  const gasto = usd(), teto = cfg.ajustes.teto_sessao, porSegundo = cfg.preco.entrada + cfg.preco.saida;
  const mes = s ? s.mesAntes + gasto : cfg.mes, resta = Math.max(0, Math.min(teto - gasto, cfg.ajustes.teto_mes - mes));
  $('gasto').textContent = dinheiro(gasto);
  $('restante').textContent = `De ${dinheiro(teto)}. Restam ${duracao(resta / porSegundo)}`;
  $('mes').textContent = dinheiro(mes);
  $('mes-nota').textContent = `De ${dinheiro(cfg.ajustes.teto_mes)}. Estimativa pela tabela do Google`;
  $('teto-tempo').textContent = `≈ ${duracao(teto / porSegundo)} de fala`;
  $('progresso').value = Math.min(1, gasto / teto);
  if (!s) return;
  const t = s.tocador;
  $('folga').textContent = `${decimal(t.folga || 0, 2)} s`;
  $('cortes').textContent = t.cortes || 0;
  $('quedas').textContent = s.quedas;
  $('perdida').textContent = `${decimal(s.perdida + (t.pulados || 0))} s`;
  $('economia').textContent = relogio(s.economia);
  if (s.medidas.length) {
    $('atraso').textContent = `${decimal(mediana(s.medidas))} s`;
    $('atraso-nota').textContent = `Da fala até a voz, medido às ${s.medidaEm.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  }
}

function limparTextos() {
  for (const id of ['fala', 'traducao']) $(id).replaceChildren();
  $('atraso').textContent = 'Medindo';
  $('atraso-nota').textContent = 'Esperando a primeira fala';
  $('rodape-status').textContent = 'Somente a guia escolhida está sendo traduzida.';
}

function escrever(qual, texto) {
  const caixa = $(qual === 'original' ? 'fala' : 'traducao'), rolo = caixa.parentElement, agora = performance.now();
  let p = caixa.lastElementChild;
  const nova = !p || (agora - (s.texto[qual] || 0) > 2500 && /[.!?…]\s*$/.test(p.textContent)) || p.textContent.length > 600;
  if (nova) { p = document.createElement('p'); caixa.append(p); texto = texto.trimStart(); }
  s.texto[qual] = agora;
  p.textContent += texto;
  while (caixa.children.length > 80) caixa.firstElementChild.remove();
  if (seguir) rolo.scrollTop = rolo.scrollHeight;
}

// ---------------------------------------------------------------------- ligações

$('botao').addEventListener('click', () => comecar());
$('assumir').addEventListener('click', () => comecar(true));
$('chave-painel').addEventListener('submit', guardarChave);
$('chave-trocar').addEventListener('click', () => { pedirChave(); $('chave').focus(); });
$('chave-cancelar').addEventListener('click', fecharChave);
$('chave-apagar').addEventListener('click', async () => {
  if (!confirm('Apagar a chave guardada neste computador? Para dublar de novo, será preciso colar outra.')) return;
  try { aplicar(await postar('/api/chave/apagar', {})); } catch (e) { avisar(e.message); }
});
$('teto').addEventListener('change', (e) => ajustar({ teto_sessao: +e.target.value }));
$('teto-mes').addEventListener('change', (e) => ajustar({ teto_mes: +e.target.value }));
$('voz').addEventListener('change', async (e) => { if (await ajustar({ voz: e.target.value }) && s?.sessao) { avisar(); s.sessao.renovar(); } });
$('dublagem').addEventListener('input', (e) => {
  $('dublagem-valor').textContent = `${e.target.value}%`;
  if (s?.ganho) s.ganho.gain.setTargetAtTime(e.target.value / 100, s.saidaDeSom.currentTime, 0.02);
});
$('original').addEventListener('input', (e) => {
  $('original-valor').textContent = `${e.target.value}%`;
  $('som-original').volume = e.target.value / 100;
});
$('acompanhar').addEventListener('click', () => {
  seguir = !seguir;
  $('acompanhar').setAttribute('aria-pressed', String(seguir));
  $('acompanhar').textContent = seguir ? 'Seguir texto' : 'Rolagem pausada';
});
$('fechar').addEventListener('click', async () => {
  try {
    await postar('/api/fechar', {});
    $('botao').disabled = $('fechar').disabled = true;
    $('rodape-status').textContent = 'Aplicativo fechado. Pode fechar esta guia.';
  } catch (e) { avisar(e.message); }
});
window.addEventListener('online', () => s?.sessao?.tentarJa());
window.addEventListener('pagehide', () => parar());

mostrarEstado('parado');
if (!navigator.mediaDevices?.getSupportedConstraints().suppressLocalAudioPlayback || !window.AudioWorkletNode) {
  $('botao').disabled = true;
  avisar(`Este navegador não deixa capturar o som de uma guia. Abra ${location.origin} no Chrome ou no Edge, no computador.`);
}
carregar();
