// Tocador da dublagem, na linha de áudio do navegador.
//
// O serviço manda um fluxo contínuo de voz e silêncio, em pedaços de 250 ms. Tocar tudo na ordem de chegada guarda para
// sempre o atraso do começo. Este tocador mantém só a folga que a rede pede e recupera o resto de três maneiras, da
// menos perceptível para a mais perceptível:
//   1. não toca o silêncio que vem antes da voz e encurta as pausas quando está atrasado;
//   2. acelera um pouco a fala, retirando períodos inteiros da onda, sem mudar o tom da voz;
//   3. só depois de uma travada longa pula para a próxima pausa, e conta quanto de fala foi pulado.
// Quando é a folga que falta, alonga um pouco a próxima pausa, em vez de deixar a fala cortar no meio de uma palavra.
const TAXA = 24000;
const QUADRO = TAXA / 100;            // 10 ms: unidade para decidir se há voz
const LIMIAR_VOZ = 0.004;             // volume médio (RMS) acima do qual o quadro conta como voz
const PREPARO = 4;                    // quadros guardados antes da voz, para não comer consoante fraca
const PAUSA_MINIMA = 12;              // quadros de silêncio preservados em cada pausa (120 ms)
const ESPERA_MIN = 0.05, ESPERA_INICIAL = 0.08, ESPERA_MAX = 0.6;
const RESERVA = 0.25;                 // folga buscada depois que a voz começa, alongando as pausas
const PAUSA_CERTA = 8, ALONGA_MAX = 25;     // quadros: com 80 ms de silêncio já é pausa, e ela cresce até 250 ms
const RITMO = 20;                     // pedaços (5 s) que dizem em que hora a rede costuma entregar
const FOLGA_LIVRE = 0.06;             // sobra tolerada antes de começar a acelerar
const OSCILACAO_MAX = 0.35;           // atraso maior que isso é travada da rede, não oscilação normal
const CALMA_MIN = 20, CALMA_MAX = 300;      // segundos de rede boa antes de diminuir a espera
const VELOCIDADE_MAX = 1.25;
const LIMITE_FILA = 12;               // segundos: acima disso, pula fala
const PERIODO_MIN = 60, PERIODO_MAX = 360;  // 2,5 a 15 ms: vozes de 67 a 400 Hz
const JANELA = 480;                   // amostras comparadas para achar o período
const RAMPA = QUADRO / 2;             // 5 ms de entrada ou saída suave, sem estalo

class Tocador extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(TAXA * 40);
    this.ler = 0;
    this.escrever = 0;
    this.saida = new Float32Array(QUADRO);
    this.espera = ESPERA_INICIAL;
    this.calma = CALMA_MIN;
    this.cortes = 0;
    this.pulados = 0;
    this.silencioCortado = 0;
    this.acelerado = 0;
    this.quadros = 0;
    this.recebido = 0;
    this.ritmo = [];
    this.zerar();
    this.port.onmessage = (ev) => this.mensagem(ev.data);
  }

  zerar() {
    this.ler = this.escrever;
    this.saidaN = this.saidaLida = 0;
    this.tocando = false;
    this.silencioSeguido = 0;
    this.divida = 0;
    this.velocidade = 1;
    this.estavelDesde = 0;
    this.subir = 0;
    this.alongado = 0;
    this.ultimaVoz = null;
  }

  mensagem(m) {
    if (m instanceof Float32Array) this.receber(m);
    else if (m && m.tipo === 'limpar') this.zerar();
  }

  disponivel() { return this.escrever - this.ler; }

  // Folga que se procura manter enquanto a voz toca.
  alvo() { return Math.max(this.espera, RESERVA); }

  // Segundos de som que ainda vão sobrar quando o próximo pedaço chegar, se ele vier na hora de costume.
  sobra() {
    const falta = Math.max(0, Math.min(...this.ritmo) + this.recebido - currentFrame);
    return (this.disponivel() - falta) / TAXA;
  }

  receber(amostras) {
    const n = amostras.length, tam = this.buf.length;
    if (!n || n > tam) return;
    // A espera acompanha a oscilação medida da rede: sobe na hora e desce devagar.
    // `ritmo` guarda, para cada pedaço, a hora em que o fluxo teria começado: a menor é a da entrega mais pontual.
    const comeco = currentFrame - this.recebido, tarde = this.ritmo.length ? (comeco - Math.min(...this.ritmo)) / TAXA : 0;
    if (tarde > OSCILACAO_MAX) this.ritmo = [];
    else if (tarde + 0.03 > this.espera) {
      this.espera = tarde + 0.03;
      this.estavelDesde = currentFrame;
    }
    this.ritmo.push(comeco);
    if (this.ritmo.length > RITMO) this.ritmo.shift();
    this.recebido += n;
    if (this.disponivel() + n > tam) this.pularPara(this.escrever + n - tam);
    for (let i = 0; i < n; i++) this.buf[(this.escrever + i) % tam] = amostras[i];
    this.escrever += n;
    if (this.disponivel() > TAXA * LIMITE_FILA) this.pularAtePausa();
  }

  temVoz(de) {
    const b = this.buf, tam = b.length;
    let soma = 0;
    for (let i = 0; i < QUADRO; i++) { const v = b[(de + i) % tam]; soma += v * v; }
    return soma > LIMIAR_VOZ * LIMIAR_VOZ * QUADRO;
  }

  pularPara(novo) {
    for (let p = this.ler; p + QUADRO <= novo; p += QUADRO) if (this.temVoz(p)) this.pulados += QUADRO;
    this.ler = novo;
    this.subir = RAMPA;
  }

  // Fila grande demais: descarta o trecho mais velho, mas termina numa pausa para não cortar palavra no meio.
  pularAtePausa() {
    const alvo = this.escrever - Math.round(TAXA * LIMITE_FILA / 2);
    let mudos = 0, destino = alvo;
    for (let p = alvo; p + QUADRO <= this.escrever - TAXA; p += QUADRO) {
      mudos = this.temVoz(p) ? 0 : mudos + 1;
      if (mudos >= PAUSA_MINIMA) { destino = p; break; }
    }
    this.pularPara(destino);
  }

  // Tira o silêncio da frente da fila. Devolve true quando há voz para tocar.
  acharVoz() {
    let p = this.ler, achou = false;
    while (p + QUADRO <= this.escrever && !(achou = this.temVoz(p))) p += QUADRO;
    const novo = Math.max(this.ler, p - PREPARO * QUADRO);
    this.silencioCortado += novo - this.ler;
    this.ler = novo;
    return achou;
  }

  // Distância em que a fala mais se parece com ela mesma: um período da voz, ou um múltiplo dele.
  periodo() {
    const b = this.buf, tam = b.length, l = this.ler;
    const semelhanca = (d, passo) => {
      let xy = 0, xx = 1e-9, yy = 1e-9;
      for (let i = 0; i < JANELA; i += passo) {
        const x = b[(l + i) % tam], y = b[(l + d + i) % tam];
        xy += x * y; xx += x * x; yy += y * y;
      }
      return xy / Math.sqrt(xx * yy);
    };
    let melhor = 0, distancia = PERIODO_MIN;
    for (let d = PERIODO_MIN; d <= PERIODO_MAX; d += 4) {
      const c = semelhanca(d, 4);
      if (c > melhor) { melhor = c; distancia = d; }
    }
    const centro = distancia;
    melhor = 0;
    for (let d = Math.max(PERIODO_MIN, centro - 3); d <= Math.min(PERIODO_MAX, centro + 3); d++) {
      const c = semelhanca(d, 2);
      if (c > melhor) { melhor = c; distancia = d; }
    }
    return { distancia, melhor };
  }

  // Prepara os próximos 10 ms de som. Devolve false quando não há o que tocar.
  gerar() {
    const b = this.buf, tam = b.length, s = this.saida;
    this.saidaLida = 0;
    this.saidaN = 0;
    if (!this.tocando) {
      if (!this.acharVoz() || this.sobra() < this.espera) return false;
      this.tocando = true;
      this.silencioSeguido = 0;
      this.divida = 0;
      this.estavelDesde = currentFrame;
      this.subir = RAMPA;
    }
    // Pausa: preserva o começo dela e, se houver atraso, pula o restante. Se falta folga, alonga a pausa para ganhar.
    while (this.disponivel() >= QUADRO && !this.temVoz(this.ler)) {
      if (this.silencioSeguido >= PAUSA_CERTA && this.alongado < ALONGA_MAX && this.sobra() < this.alvo() - 0.01) {
        for (let i = 0; i < QUADRO; i++) s[i] = this.alongado ? 0 : b[(this.ler + i) % tam] * (1 - i / QUADRO);
        this.alongado++;
        this.subir = RAMPA;
        this.saidaN = QUADRO;
        return true;
      }
      this.silencioSeguido++;
      if (this.silencioSeguido <= PAUSA_MINIMA || this.sobra() <= this.alvo()) {
        this.copiar();
        return true;
      }
      this.ler += QUADRO;
      this.silencioCortado += QUADRO;
    }
    if (this.disponivel() < QUADRO) return this.esgotar();
    this.silencioSeguido = this.alongado = 0;
    // Fala contínua com atraso: acelera aos poucos, até o limite.
    const excesso = this.sobra() - this.alvo() - FOLGA_LIVRE;
    this.velocidade = excesso > 0 ? Math.min(VELOCIDADE_MAX, 1 + excesso * 0.2) : 1;
    this.divida = this.velocidade === 1 ? 0 : this.divida + QUADRO * (this.velocidade - 1);
    if (this.divida >= PERIODO_MIN && !this.subir && this.disponivel() >= PERIODO_MAX + JANELA + QUADRO) {
      const { distancia, melhor } = this.periodo();
      if (melhor > 0.55 || this.divida > PERIODO_MAX) {
        for (let i = 0; i < QUADRO; i++) {
          const w = 0.5 - 0.5 * Math.cos(Math.PI * (i + 0.5) / QUADRO);
          s[i] = b[(this.ler + i) % tam] * (1 - w) + b[(this.ler + distancia + i) % tam] * w;
        }
        this.saidaN = QUADRO;
        this.ler += distancia + QUADRO;
        this.divida -= distancia;
        this.acelerado += distancia;
        return true;
      }
    }
    this.copiar();
    return true;
  }

  copiar() {
    const b = this.buf, tam = b.length, s = this.saida;
    for (let i = 0; i < QUADRO; i++) {
      s[i] = b[(this.ler + i) % tam];
      if (this.subir > 0) { s[i] *= 1 - this.subir / RAMPA; this.subir--; }
    }
    this.saidaN = QUADRO;
    this.ler += QUADRO;
    if (this.disponivel() < QUADRO) {  // a fila acaba aqui: baixa o volume e prepara a volta
      for (let i = 0; i < RAMPA; i++) s[QUADRO - 1 - i] *= i / RAMPA;
      this.subir = RAMPA;
    }
  }

  // Acabou a fila. No meio da fala isso é um corte: a espera cresce para o próximo trecho e demora mais a diminuir, para
  // um soluço que se repete na rede não virar um corte a cada minuto.
  esgotar() {
    this.tocando = false;
    if (this.silencioSeguido < 6) {
      this.cortes++;
      this.espera = Math.min(ESPERA_MAX, this.espera + 0.05);
      this.calma = Math.min(CALMA_MAX, this.calma * 2);
    }
    return false;
  }

  process(_, saidas) {
    const canal = saidas[0][0], n = canal.length;
    let k = 0;
    while (k < n) {
      if (this.saidaLida >= this.saidaN && !this.gerar()) break;
      const m = Math.min(n - k, this.saidaN - this.saidaLida);
      for (let i = 0; i < m; i++) canal[k + i] = this.saida[this.saidaLida + i];
      this.saidaLida += m;
      k += m;
    }
    for (; k < n; k++) canal[k] = 0;
    // Rede boa por um tempo: devolve aos poucos a espera que tinha crescido.
    if (this.tocando && currentFrame - this.estavelDesde > TAXA * this.calma) {
      this.espera = Math.max(ESPERA_MIN, this.espera * 0.8);
      this.estavelDesde = currentFrame;
    }
    this.avisarVoz(canal, n);
    if (++this.quadros % 94 === 0) {  // cerca de meio segundo
      this.port.postMessage({ folga: this.disponivel() / TAXA, cortes: this.cortes, espera: this.espera,
        velocidade: this.velocidade, pulados: this.pulados / TAXA, silencioCortado: this.silencioCortado / TAXA,
        acelerado: this.acelerado / TAXA });
    }
    return true;
  }

  // Avisa quando uma fala começa a sair e quando a anterior tinha acabado. Serve para medir o atraso real.
  avisarVoz(canal, n) {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += canal[i] * canal[i];
    if (soma <= LIMIAR_VOZ * LIMIAR_VOZ * n) return;
    if (this.ultimaVoz === null || currentFrame - this.ultimaVoz > TAXA * 0.8) {
      this.port.postMessage({ voz: currentTime, calou: this.ultimaVoz === null ? null : this.ultimaVoz / TAXA });
    }
    this.ultimaVoz = currentFrame;
  }
}

registerProcessor('tocador', Tocador);
