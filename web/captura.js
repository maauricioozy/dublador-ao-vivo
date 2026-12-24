// Captura o som da aba: mistura os canais em mono e entrega blocos de 100 ms, em PCM de 16 bits a 16 kHz.
// 100 ms é o tamanho que a documentação do modelo de tradução recomenda.
//
// Os blocos saem sempre, mesmo quando a aba não está tocando nada. É essa batida constante que move o relógio da sessão:
// ela vem da linha de áudio e não sofre a economia de energia que o Chrome aplica às abas em segundo plano.
const AMOSTRAS = 1600;

class CapturaPcm extends AudioWorkletProcessor {
  constructor() {
    super();
    this.novo();
  }

  novo() {
    this.bloco = new Int16Array(AMOSTRAS);
    this.n = 0;
    this.soma = 0;
  }

  process(entradas) {
    const canais = entradas[0] || [], total = canais.length, tamanho = total ? canais[0].length : 128;
    for (let i = 0; i < tamanho; i++) {
      let s = 0;
      for (let c = 0; c < total; c++) s += canais[c][i];
      if (total > 1) s /= total;
      s = s < -1 ? -1 : s > 1 ? 1 : s;
      this.soma += s * s;
      this.bloco[this.n++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      if (this.n === AMOSTRAS) {
        const pcm = this.bloco.buffer;
        this.port.postMessage({ pcm, volume: Math.sqrt(this.soma / AMOSTRAS) }, [pcm]);
        this.novo();
      }
    }
    return true;
  }
}

registerProcessor('captura-pcm', CapturaPcm);
