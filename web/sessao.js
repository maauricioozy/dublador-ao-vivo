// Conversa contínua com o serviço de tradução.
//
// Quem usa entrega um bloco de som a cada 100 ms, e é esse bloco que move o relógio daqui. Nenhuma regra depende de
// temporizador do navegador, então tudo funciona igual com a página em segundo plano e pode ser testado em tempo virtual.
//
// Garantias:
//   - queda de rede, resposta lenta e conexão muda viram nova tentativa, nunca fim da dublagem;
//   - perto do limite de uma hora por conexão, a próxima abre antes de a atual fechar, e a fala antiga termina primeiro;
//   - o serviço traduz em passos de 1 s e só começa um passo quando chega o som seguinte, então a conexão que termina de falar
//     continua recebendo silêncio até calar: sem ele, o fim da frase se perderia;
//   - aba em silêncio não gasta: a sessão espera e volta sozinha quando o som volta;
//   - o serviço responde mais rápido no começo de uma conexão, então a fala que vem depois de um silêncio estreia uma, que já
//     estava aberta;
//   - depois de o computador dormir, o som velho é descartado e a conexão recomeça.

export const LIMITES = Object.freeze({
  token: 20000,          // espera pela credencial temporária
  abrir: 12000,          // espera pela conexão pronta
  fila: 6000,            // som guardado enquanto não há conexão
  repetir: 3000,         // reenviado depois de uma queda: ainda estava sendo traduzido quando ela aconteceu
  suspensao: 5000,       // sem nenhum bloco por esse tempo: o computador dormiu
  silencio: 8000,        // silêncio total antes de parar de enviar
  pausa: 100000,         // conexão aberta à espera da fala: depois disso, abre outra (o serviço fecha em 120 s)
  vigilia: 10 * 60000,   // silêncio em que vale a pena manter uma conexão à espera
  preparo: 100,          // silêncio mantido antes da fala que começa
  escoarMin: 4000, escoarMax: 9000,   // tempo para a última frase sair
  calada: 1500,          // sem voz por esse tempo: terminou de falar (dentro da frase, as pausas medidas quase nunca chegam a isso)
  tocar: 1000,           // sobra, no fim, para o tocador terminar a última frase
  rotacao: 60000,        // antecedência da troca em relação ao vencimento
  idade: 55 * 60000,     // idade máxima de uma conexão
  mudo: 25000,           // conexão aberta que não responde
  desistir: 10 * 60000,  // tempo sem conseguir dublar antes de parar
  redeLenta: 220000,     // bytes parados na saída: cerca de 5 s de som
  tokenMin: 3 * 60000,   // validade mínima para usar a credencial guardada
});

// Motivos que não se resolvem tentando de novo.
export const FATAIS = new Set(['sem_chave', 'chave_recusada', 'limite_sessao', 'limite_mes', 'ocupado', 'assumida', 'sem_custo', 'recusado', 'servidor']);

const BLOCO = 100;       // duração de cada bloco de som, em milissegundos
const VOLUME_MUDO = 0.0006, VOLUME_VOZ = 0.004;
const SILENCIO = paraBase64(new ArrayBuffer(BLOCO * 32));

export function paraBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.toBase64) return bytes.toBase64();
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return btoa(s);
}

// PCM de 16 bits em base64 para amostras entre -1 e 1, com o volume médio do trecho.
export function lerPcm(texto) {
  const bin = atob(texto), n = bin.length >> 1, amostras = new Float32Array(n);
  let soma = 0;
  for (let i = 0; i < n; i++) {
    let v = bin.charCodeAt(2 * i) | bin.charCodeAt(2 * i + 1) << 8;
    if (v >= 32768) v -= 65536;
    amostras[i] = v / 32768;
    soma += amostras[i] * amostras[i];
  }
  return { amostras, volume: n ? Math.sqrt(soma / n) : 0 };
}

const nada = () => {};

export class Sessao {
  constructor({ obterToken, aoAudio, aoTexto = nada, aoEstado = nada, aoEvento = nada, aoFim = nada, aoConsumo = nada,
    abrir = (url) => new WebSocket(url), relogio = () => Date.now(), sorte = Math.random, limites = {} }) {
    Object.assign(this, { obterToken, aoAudio, aoTexto, aoEstado, aoEvento, aoFim, aoConsumo, abrir, relogio, sorte });
    this.L = { ...LIMITES, ...limites };
    this.ativa = false;
    this.estado = 'parado';
    this.contador = 0;
    this.usarReserva = this.semVoz = false;
    this.limpar();
  }

  limpar() {
    this.atual = null;       // recebe o som da aba
    this.proxima = null;     // aberta com antecedência, assume na troca
    this.antigas = [];       // já não recebem som, só terminam de falar
    this.fila = [];
    this.recentes = [];      // últimos blocos enviados
    this.guardado = null;    // credencial temporária de reserva, para voltar mais rápido
    this.buscando = null;
    this.falhas = this.recusas = this.cotas = 0;
    this.falhandoDesde = null;
    this.tentarEm = this.trocaEm = 0;
    this.mudoDesde = null;
    this.vozRecente = 0;
    this.vozAte = 0;         // até quando ainda há voz por tocar
    this.limiteMudo = this.L.mudo;
    this.jaDublou = false;
  }

  // `credencial`: a que foi pedida antes, para ganhar tempo. Pode ser uma promessa, porque às vezes ela ainda está a caminho.
  iniciar(credencial = null) {
    this.limpar();
    this.ativa = true;
    this.batida = this.relogio();
    this.guardado = credencial;
    this.conectar();
  }

  mudar(estado) {
    if (this.estado === estado) return;
    this.estado = estado;
    this.aoEstado(estado);
  }

  pedirToken(extra) { return this.obterToken({ reserva: this.usarReserva, sem_voz: this.semVoz, ...extra }); }

  viva(c) { return this.ativa && (c === this.atual || c === this.proxima || this.antigas.includes(c)); }

  // ------------------------------------------------------------------ som que entra

  audio(pcm, volume) {
    if (!this.ativa) return;
    this.verSuspensao();
    if (!this.ativa) return;
    const agora = this.relogio(), mudo = volume < VOLUME_MUDO, bloco = { pcm, volume, agora };
    if (mudo) this.mudoDesde ??= agora; else this.mudoDesde = null;
    if (volume > VOLUME_VOZ) this.vozRecente = agora;
    if (this.estado === 'espera') {
      this.guardar(bloco, mudo ? this.L.preparo : this.L.fila);
      if (!mudo) this.retomar();
    } else if (this.estado !== 'encerrando') {
      const c = this.atual, pronta = c?.fase === 'pronta';
      this.guardar(bloco, this.L.fila);
      if (pronta) this.despejar(c);
      if (pronta && mudo && agora - this.mudoDesde >= this.L.silencio) this.esperar();
    }
    this.bater();
  }

  guardar(bloco, limite) {
    this.fila.push(bloco);
    let perdido = 0;
    while (this.fila.length * BLOCO > limite) {
      const b = this.fila.shift();
      if (b.volume > VOLUME_VOZ) perdido += BLOCO / 1000;
    }
    if (perdido) this.aoEvento({ tipo: 'perda', segundos: perdido });
  }

  mandar(c, data) {
    c.ws.send(JSON.stringify({ realtimeInput: { audio: { data, mimeType: 'audio/pcm;rate=16000' } } }));
    this.aoConsumo({ entrada: BLOCO / 1000 });
  }

  // Uma conexão nova só começa a receber som quando a fala começa: silêncio na frente atrasaria a voz.
  despejar(c) {
    if (!c.enviados) {
      const fala = this.fila.findIndex((b) => b.volume >= VOLUME_MUDO), mudos = fala < 0 ? this.fila.length : fala;
      this.fila.splice(0, Math.max(0, mudos - this.L.preparo / BLOCO));
      if (fala < 0) return;
    }
    for (const b of this.fila.splice(0)) {
      this.mandar(c, paraBase64(b.pcm));
      c.enviados++;
      this.recentes.push(b);
      if (this.recentes.length * BLOCO > this.L.repetir) this.recentes.shift();
    }
  }

  // ------------------------------------------------------------------ silêncio

  esperar() {
    const c = this.atual;
    this.mudar('espera');
    this.esquecerFalhas();
    this.fila = [];
    this.recentes = [];
    if (!c.enviados) return;              // ainda sem uso: serve para a próxima fala
    this.atual = this.proxima;
    this.proxima = null;
    this.escoar(c);
    // Já disse tudo: fecha agora, porque aberta mandaria silêncio, que é cobrado.
    if (this.relogio() - c.ultimaVoz > this.L.calada) this.falhar(c, 'fim');
    if (!this.atual) this.conectar();
  }

  retomar() {
    const c = this.atual;
    if (c?.fase === 'pronta') {
      c.ultimaMsg = this.relogio();
      return this.assumir(c);
    }
    this.mudar(this.jaDublou ? 'reconectando' : 'conectando');
    if (c) return;
    this.tentarEm = 0;
    this.conectar();
  }

  // ------------------------------------------------------------------ conexões

  conectar(troca = false) {
    const agora = this.relogio();
    const c = { n: ++this.contador, fase: 'token', desde: agora, ultimaMsg: agora, ultimaVoz: 0, prontaEm: 0, vence: 0,
      enviados: 0, fimEnvio: 0, mudos: 0, trocar: false, fila: [], ws: null };
    if (troca) this.proxima = c; else this.atual = c;
    if (!troca && this.estado !== 'espera') this.mudar(this.jaDublou ? 'reconectando' : 'conectando');
    const guardado = this.guardado, validade = troca ? this.L.idade : this.L.tokenMin;
    this.guardado = null;
    Promise.resolve(guardado).then((d) => d?.vence - agora > validade ? d : this.pedirToken())
      .then((d) => this.abrirConexao(c, d), (e) => this.falhar(c, e?.codigo || 'rede'));
  }

  abrirConexao(c, d) {
    if (!this.viva(c)) return;
    c.vence = d.vence;
    c.comVoz = Boolean(d.setup?.generationConfig?.speechConfig);
    c.fase = 'abrindo';
    c.desde = this.relogio();
    let ws;
    try { ws = this.abrir(d.url); } catch { return this.falhar(c, 'rede'); }
    c.ws = ws;
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => { if (this.viva(c)) ws.send(JSON.stringify({ setup: d.setup })); };
    ws.onmessage = (ev) => this.receber(c, ev.data);
    ws.onerror = nada;
    ws.onclose = (ev) => this.fechou(c, ev);
  }

  ficouPronta(c) {
    if (c.fase !== 'abrindo') return;
    c.fase = 'pronta';
    c.prontaEm = c.ultimaMsg = this.relogio();
    this.recusas = 0;
    if (c === this.atual && this.estado !== 'espera') this.assumir(c);
    this.renovarGuardado();
  }

  assumir(c) {
    this.jaDublou = true;
    this.mudar('dublando');
    this.despejar(c);
  }

  // Deixa uma credencial temporária pronta: a volta depois de uma queda ou pausa pula essa etapa.
  renovarGuardado() {
    if (this.buscando || (this.guardado && this.guardado.vence - this.relogio() > this.L.tokenMin)) return;
    const pedido = this.buscando = {};
    Promise.resolve().then(() => this.pedirToken({ sobra: true }))
      .then((d) => { if (this.ativa && this.buscando === pedido) this.guardado = d; }, nada)
      .finally(() => { if (this.buscando === pedido) this.buscando = null; });
  }

  // A configuração mudou (outra voz, por exemplo): troca de conexão na próxima pausa.
  renovar() {
    this.semVoz = false;
    this.guardado = this.buscando = null;
    if (this.estado === 'espera') {
      if (this.atual) this.soltar(this.atual);
      this.conectar();
    } else if (this.atual) this.atual.trocar = true;
  }

  // Para de receber o som da aba e só termina de falar.
  escoar(c) {
    c.fase = 'escoando';
    c.fimEnvio = this.relogio();
    this.antigas.push(c);
  }

  trocar() {
    this.escoar(this.atual);
    this.recentes = [];
    this.atual = this.proxima;
    this.proxima = null;
    this.aoEvento({ tipo: 'troca' });
    this.assumir(this.atual);
  }

  soltar(c) {
    c.fase = 'fechada';
    if (!c.ws) return;
    c.ws.onopen = c.ws.onmessage = c.ws.onclose = null;
    try { c.ws.close(1000, 'fim'); } catch { /* já fechou */ }
  }

  fechou(c, ev) {
    if (!this.viva(c)) return;
    const motivo = String(ev?.reason || '');
    if (/quota|exhausted|rate limit/i.test(motivo)) return this.falhar(c, 'cota');
    if (c.fase === 'abrindo' && [1002, 1003, 1007, 1008].includes(ev?.code)) {
      if (c.comVoz && !this.semVoz) { this.largarVoz(); return this.falhar(c, 'voz'); }
      this.recusas++;
      if (this.recusas >= 2 && !this.usarReserva) this.passarParaReserva();
      else if (this.recusas >= 3) return this.falhar(c, 'recusado');
    }
    this.falhar(c, 'rede');
  }

  // A voz fixa pode ter saído do catálogo do serviço: segue com a voz padrão, que imita quem fala.
  largarVoz() {
    this.semVoz = true;
    this.guardado = this.buscando = null;
    this.aoEvento({ tipo: 'voz' });
  }

  passarParaReserva() {
    this.usarReserva = true;
    this.recusas = 0;
    this.guardado = this.buscando = null;
    this.aoEvento({ tipo: 'reserva' });
  }

  falhar(c, motivo) {
    if (!this.viva(c)) return;
    const agora = this.relogio();
    this.soltar(c);
    if (this.antigas.includes(c)) return this.passarVez();
    if (c === this.proxima) {
      this.proxima = null;
      this.trocaEm = agora + 5000;
      return;
    }
    this.atual = null;
    if (c.fila.length) this.antigas.push(c);
    if (this.estado === 'espera') return;
    this.fila.unshift(...this.recentes.splice(0));
    if (this.proxima) {                      // a próxima já estava a caminho: ela assume
      this.atual = this.proxima;
      this.proxima = null;
      if (this.atual.fase === 'pronta') this.assumir(this.atual); else this.mudar('reconectando');
      return this.passarVez();
    }
    if (motivo === 'cota' && ++this.cotas >= 4) return this.terminar('cota');
    if (motivo === 'modelo' && this.usarReserva) return this.terminar('modelo');
    if (motivo === 'modelo' || motivo === 'voz') {        // muda o pedido e tenta de novo na hora
      if (motivo === 'modelo') this.passarParaReserva();
      this.tentarEm = 0;
      return this.mudar(this.jaDublou ? 'reconectando' : 'conectando');
    }
    if (FATAIS.has(motivo)) return this.terminar(motivo);
    this.falhas++;
    this.falhandoDesde ??= agora;
    const pausa = motivo === 'cota' ? 15000 : Math.min(this.falhas > 20 ? 8000 : 3000, 500 * 2 ** (this.falhas - 1));
    this.tentarEm = agora + pausa * (0.8 + 0.4 * this.sorte());
    this.aoEvento({ tipo: 'queda', motivo });
    this.mudar(this.jaDublou ? 'reconectando' : 'conectando');
  }

  // Dublou, ficou 30 s de pé ou chegou a uma pausa: a conexão está boa, e o prazo para desistir recomeça.
  esquecerFalhas() {
    this.falhas = 0;
    this.falhandoDesde = null;
  }

  // A internet voltou: tenta já, sem esperar o próximo intervalo.
  tentarJa() {
    this.falhas = 0;
    this.tentarEm = 0;
    if (this.ativa) this.bater();
  }

  // ------------------------------------------------------------------ som que volta

  receber(c, dados) {
    if (!this.viva(c)) return;
    let m;
    try { m = JSON.parse(typeof dados === 'string' ? dados : new TextDecoder().decode(dados)); } catch { return; }
    c.ultimaMsg = this.relogio();
    if (m.setupComplete !== undefined) this.ficouPronta(c);
    if (m.goAway) c.trocar = true;
    const sc = m.serverContent;
    if (!sc) return;
    this.limiteMudo = this.L.mudo;
    if (sc.inputTranscription?.text) this.aoTexto('original', sc.inputTranscription.text);
    if (sc.outputTranscription?.text) this.aoTexto('traducao', sc.outputTranscription.text);
    for (const p of sc.modelTurn?.parts || []) {
      if (!p.inlineData?.data) continue;
      const som = lerPcm(p.inlineData.data);
      if (som.amostras.length < 3) continue;     // pedaço vazio que às vezes abre o fluxo
      this.aoConsumo({ saida: som.amostras.length / 24000 });
      if (som.volume > VOLUME_VOZ) { c.ultimaVoz = c.ultimaMsg; this.esquecerFalhas(); }
      if (c === this.daVez()) this.tocar(som); else c.fila.push(som);
    }
  }

  // Depois de uma troca ou de uma queda, a voz chega mais depressa do que toca. O fim da sessão espera por ela.
  tocar({ amostras, volume }) {
    if (volume > VOLUME_VOZ) this.vozAte = Math.max(this.vozAte, this.relogio()) + amostras.length / 24;
    this.aoAudio(amostras);
  }

  // Na troca, duas conexões falam ao mesmo tempo. Só a mais antiga toca; a nova espera a vez.
  daVez() { return this.antigas[0] || this.atual; }

  // A que fechou antes da vez fica na lista até dizer o que guardou.
  passarVez() {
    for (;;) {
      for (const som of this.daVez()?.fila.splice(0) || []) this.tocar(som);
      if (this.antigas[0]?.fase !== 'fechada') return;
      this.antigas.shift();
    }
  }

  escoou(c, agora) {
    const desde = agora - c.fimEnvio, calada = agora - Math.max(c.ultimaVoz, c.fimEnvio);
    return desde > this.L.escoarMax || (desde > this.L.escoarMin && calada > this.L.calada);
  }

  // ------------------------------------------------------------------ relógio

  verSuspensao() {
    const agora = this.relogio(), salto = agora - this.batida;
    this.batida = agora;
    if (salto <= this.L.suspensao) return;
    for (const c of [this.atual, this.proxima, ...this.antigas]) if (c) this.soltar(c);
    this.atual = this.proxima = null;
    this.antigas = [];
    this.fila = [];
    this.recentes = [];
    this.esquecerFalhas();
    this.tentarEm = this.vozAte = 0;
    this.mudoDesde = null;
    this.aoEvento({ tipo: 'suspensao', segundos: salto / 1000 });
    if (this.estado === 'encerrando') this.terminar('fim');
    else if (this.estado !== 'espera') this.conectar();
  }

  bater() {
    if (!this.ativa) return;
    this.verSuspensao();
    if (!this.ativa) return;
    const agora = this.relogio();
    for (const c of [this.atual, this.proxima]) {
      if (!c) continue;
      if (c.fase === 'token' && agora - c.desde > this.L.token) this.falhar(c, 'rede');
      else if (c.fase === 'abrindo' && agora - c.desde > this.L.abrir) this.falhar(c, 'rede');
    }
    const a = this.atual, espera = this.estado === 'espera';
    const velha = a?.fase === 'pronta' && (a.trocar || agora - a.prontaEm > (espera ? this.L.pausa : this.L.idade) || agora > a.vence - this.L.rotacao);
    if (espera) {
      if (velha) { this.soltar(a); this.atual = null; if (agora - this.mudoDesde < this.L.vigilia) this.conectar(); }
    } else if (a?.fase === 'pronta') {
      if (agora - a.prontaEm > 30000) { this.esquecerFalhas(); this.cotas = 0; }
      if (a.ws.bufferedAmount > this.L.redeLenta) this.falhar(a, 'rede');
      else if (agora - a.ultimaMsg > this.limiteMudo && agora - this.vozRecente < 3000) {
        this.limiteMudo = Math.min(this.limiteMudo * 2, 300000);
        this.falhar(a, 'rede');
      } else {
        if (velha && !this.proxima && agora >= this.trocaEm) this.conectar(true);
        const p = this.proxima;
        // Troca numa pausa da fala; se ela não vier em 8 s, troca assim mesmo.
        if (p?.fase === 'pronta' && (agora - this.vozRecente > 250 || agora - p.prontaEm > 8000)) this.trocar();
      }
    }
    for (const c of this.antigas.filter((x) => x.fase === 'escoando')) {
      if (this.escoou(c, agora)) this.falhar(c, 'fim');
      else for (; c.fimEnvio + c.mudos * BLOCO <= agora; c.mudos++) this.mandar(c, SILENCIO);
    }
    if (this.estado === 'encerrando') { if (this.acabou()) this.terminar('fim'); return; }
    if (this.estado === 'espera') return;
    if (this.falhandoDesde !== null && this.atual?.fase !== 'pronta' && agora - this.falhandoDesde > this.L.desistir) return this.terminar('rede');
    if (!this.atual && agora >= this.tentarEm) this.conectar();
  }

  // ------------------------------------------------------------------ fim

  // Todas as conexões calaram, e o que elas disseram já tocou.
  acabou() { return !this.antigas.length && this.relogio() >= this.vozAte + this.L.tocar; }

  // O compartilhamento acabou: para de enviar e deixa a última frase terminar.
  encerrar() {
    if (!this.ativa || this.estado === 'encerrando') return;
    const a = this.atual;
    if (this.proxima) { this.soltar(this.proxima); this.proxima = null; }
    if (a?.fase === 'pronta' && a.enviados) this.escoar(a);
    else if (a) this.soltar(a);
    this.atual = null;
    if (this.acabou()) return this.terminar('fim');
    this.mudar('encerrando');
  }

  terminar(motivo) {
    if (!this.ativa) return;
    this.parar();
    this.aoFim(motivo);
  }

  parar() {
    this.ativa = false;
    for (const c of [this.atual, this.proxima, ...this.antigas]) if (c) this.soltar(c);
    this.limpar();
    this.estado = 'parado';
  }
}
