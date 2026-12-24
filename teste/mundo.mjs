// Mundo simulado para testar a sessão: relógio virtual, rede que cai e um serviço de tradução de mentira.
// Horas de uso rodam em segundos, sem internet e sem gasto.
//
// Cada bloco de som enviado leva um número. O serviço devolve a "tradução" com o mesmo número, então o teste sabe
// exatamente o que foi ouvido, o que se perdeu, o que repetiu e o que saiu fora de ordem.
//
// Como o serviço de verdade, medido em 24/12/2026, ele trata o som em passos de 1 s e só traduz um passo quando chega o som
// seguinte. O passo que estava aberto quando o envio parou se perde. `demora` pode ser uma função, chamada em cada conexão.
import { Sessao } from '../web/sessao.js';

const PRONTO = 1, FECHADO = 3, PASSO = 10;     // blocos de 100 ms em cada passo

export class Mundo {
  constructor({ demora = 2000, credencial, limites, vida = 60 * 60000, aviso = 57 * 60000, validade = 62 * 60000, motivo = 'session duration', amostras = 4 } = {}) {
    Object.assign(this, { demora, vida, aviso, validade, motivo, amostras });
    this.agora = 1_000_000_000;
    this.inicio = this.agora;
    this.agenda = [];
    this.rede = true;            // false: ninguém conecta e as conexões abertas caem
    this.recusar = 0;            // próximas aberturas recusadas com 1007
    this.recusarVoz = false;     // recusa só as aberturas que pedem voz fixa
    this.travar = false;         // conexões abrem, mas nunca respondem
    this.mudo = false;           // conexões abertas não devolvem mais nada
    this.conexoes = [];
    this.credenciais = [];
    this.n = 0;                  // número do próximo bloco com voz
    this.enviados = [];
    this.entregues = 0;          // blocos com voz que chegaram à sessão: todos precisam tocar
    this.ouvidos = [];
    this.estados = [];
    this.eventos = [];
    this.gasto = { entrada: 0, saida: 0 };
    this.fim = null;
    this.credencial = credencial || (async () => this.novaCredencial());
    this.sessao = new Sessao({
      obterToken: (pedido) => { this.credenciais.push({ em: this.segundos(), ...pedido }); return this.credencial(pedido); },
      abrir: (url) => this.abrir(url),
      relogio: () => this.agora,
      sorte: () => 0.5,
      limites,
      aoAudio: (a) => { if (a[0]) this.ouvidos.push((Math.round(a[1] * 32768) - 1000) * 20000 + Math.round(a[0] * 32768) - 1000); },
      aoEstado: (e) => this.estados.push([this.segundos(), e]),
      aoEvento: (e) => this.eventos.push({ em: this.segundos(), ...e }),
      aoConsumo: (c) => { this.gasto.entrada += c.entrada || 0; this.gasto.saida += c.saida || 0; },
      aoFim: (m) => { this.fim = { em: this.segundos(), motivo: m }; },
    });
  }

  segundos() { return Math.round((this.agora - this.inicio) / 100) / 10; }
  novaCredencial(extra = {}) {
    if (!this.rede) throw Object.assign(new Error('sem rede'), { codigo: 'rede' });
    return { url: 'wss://falso/', setup: { model: 'falso' }, vence: this.agora + this.validade, ...extra };
  }
  depois(ms, f) { this.agenda.push({ em: this.agora + ms, f }); }

  abrir(url) {
    const m = this, ws = { url, readyState: 0, bufferedAmount: 0, blocos: [], passo: [], abriuEm: m.agora, ultimoSom: m.agora,
      demora: typeof m.demora === 'function' ? m.demora() : m.demora,
      send(texto) { if (ws.readyState !== PRONTO) throw new Error('fechado'); m.servir(ws, JSON.parse(texto)); },
      close() { ws.readyState = FECHADO; ws.fechouEm = m.agora; } };
    m.conexoes.push(ws);
    m.depois(80, () => {
      if (ws.readyState !== 0) return;
      if (!m.rede) return m.derrubar(ws, 1006);
      if (m.travar) return;
      ws.readyState = PRONTO;
      ws.onopen?.();
    });
    return ws;
  }

  derrubar(ws, code, reason = '') {
    if (ws.readyState === FECHADO) return;
    ws.readyState = FECHADO;
    ws.fechouEm = this.agora;
    ws.onclose?.({ code, reason });
  }

  dizer(ws, dados) {
    if (ws.readyState !== PRONTO || !this.rede || (this.mudo && dados.serverContent)) return;
    if (ws.onmessage && /[^A=]/.test(dados.serverContent?.modelTurn.parts[0].inlineData.data || '')) this.entregues++;
    ws.onmessage?.({ data: JSON.stringify(dados) });
  }

  servir(ws, msg) {
    if (msg.setup) {
      if (this.recusar > 0 || (this.recusarVoz && msg.setup.generationConfig?.speechConfig)) { this.recusar--; return this.depois(60, () => this.derrubar(ws, 1007, 'invalid setup')); }
      return this.depois(120, () => { ws.valendo = this.agora; this.dizer(ws, { setupComplete: {} }); });
    }
    const audio = msg.realtimeInput?.audio;
    if (!audio) return;
    if (!this.rede) return;       // o som se perde no caminho
    ws.ultimoSom = this.agora;
    ws.blocos.push(/[^A=]/.test(audio.data));       // tem voz?
    if (ws.passo.length === PASSO) for (const { data, em } of ws.passo.splice(0)) {
      this.depois(em + ws.demora - this.agora, () => this.dizer(ws, { serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data } }] } } }));
    }
    ws.passo.push({ data: audio.data, em: this.agora });
  }

  // Só espera as promessas quando a sessão está mesmo esperando uma credencial.
  async respirar() {
    const s = this.sessao;
    if (s.buscando || s.atual?.fase === 'token' || s.proxima?.fase === 'token') for (let i = 0; i < 6; i++) await null;
  }

  async tique({ voz = true, volume, som = true } = {}) {
    this.agora += 100;
    if (this.agenda.length) {
      const vencidos = this.agenda.filter((x) => x.em <= this.agora);
      if (vencidos.length) {
        this.agenda = this.agenda.filter((x) => x.em > this.agora);
        for (const x of vencidos.sort((a, b) => a.em - b.em)) x.f();
      }
    }
    for (const ws of this.conexoes) {
      if (ws.readyState !== PRONTO) continue;
      const idade = this.agora - ws.abriuEm;
      if (!this.rede && !this.sumir) this.derrubar(ws, 1006);
      else if (idade >= this.vida) this.derrubar(ws, 1011, this.motivo);
      else if (idade >= this.aviso && !ws.avisou) { ws.avisou = true; this.dizer(ws, { goAway: { timeLeft: '180s' } }); }
      else if (this.agora - ws.ultimoSom > 120000) this.derrubar(ws, 1008, 'inactivity');
    }
    if (this.conexoes.length > 40) this.conexoes = this.conexoes.filter((w) => w.readyState !== FECHADO);
    await this.respirar();
    if (som && this.sessao.ativa) {
      const pcm = new Int16Array(this.amostras);      // basta o número do bloco; com 2.400 amostras, a volta dura 100 ms, como a real
      if (voz) {
        for (let i = 0; i < pcm.length; i += 2) { pcm[i] = this.n % 20000 + 1000; pcm[i + 1] = Math.floor(this.n / 20000) + 1000; }
        this.enviados.push(this.segundos());
        this.n++;
      }
      this.sessao.audio(pcm.buffer, volume ?? (voz ? 0.1 : 0));
    }
    await this.respirar();
  }

  // Roda um trecho. `voz` pode ser função do tempo em segundos desde o começo do trecho.
  async correr(segundos, opcoes = {}) {
    const { voz = true, ...resto } = opcoes;
    for (let i = 0; i < segundos * 10; i++) await this.tique({ ...resto, voz: typeof voz === 'function' ? voz(i / 10) : voz });
  }

  // Compara o que foi dito com o que foi ouvido.
  balanco() {
    const vistos = new Set(), foraDeOrdem = [], repetidos = [];
    let anterior = -1;
    for (const n of this.ouvidos) {
      if (vistos.has(n)) repetidos.push(n);
      if (n < anterior) foraDeOrdem.push(n);
      vistos.add(n);
      anterior = n;
    }
    const perdidos = [];
    for (let i = 0; i < this.n; i++) if (!vistos.has(i)) perdidos.push(this.enviados[i]);
    return { ditos: this.n, ouvidos: vistos.size, perdidos, repetidos: repetidos.length, foraDeOrdem: foraDeOrdem.length };
  }

  nomes() { return this.estados.map((e) => e[1]); }
}

// Fala com pausas naturais: 4 s falando, 0,6 s de pausa.
export const conversa = (s) => s % 4.6 < 4;
