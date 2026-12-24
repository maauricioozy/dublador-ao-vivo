// Roda o tocador.js de verdade num relógio simulado: as chegadas entram na hora marcada e o som que sairia da caixa volta
// num vetor, para medir atraso, cortes e fala perdida sem navegador e sem placa de som.
import { readFileSync } from 'node:fs';

export const TAXA = 24000;
const CODIGO = readFileSync(new URL('../web/tocador.js', import.meta.url), 'utf8');

export function lerWav(arquivo) {
  const w = readFileSync(new URL(arquivo, import.meta.url)), inicio = w.indexOf('data') + 8;
  return Float32Array.from({ length: (w.length - inicio) >> 1 }, (_, i) => w.readInt16LE(inicio + 2 * i) / 32768);
}

// Trechos com voz, em segundos: [[começo, fim], ...]. Silêncios menores que `pausa` não separam trechos.
export function trechos(som, pausa = 0.3) {
  const passo = TAXA / 100, lista = [];
  for (let i = 0; i + passo <= som.length; i += passo) {
    let soma = 0;
    for (let k = 0; k < passo; k++) soma += som[i + k] ** 2;
    if (Math.sqrt(soma / passo) <= 0.005) continue;
    const de = i / TAXA, ate = (i + passo) / TAXA;
    if (lista.length && de - lista.at(-1)[1] < pausa) lista.at(-1)[1] = ate; else lista.push([de, ate]);
  }
  return lista;
}

// eventos: [[instante em ms, amostras], ...]
export function tocar(eventos, { cauda = 3, codigo = CODIGO } = {}) {
  const avisos = [], port = { postMessage: (m) => avisos.push(m) }, ctx = { currentFrame: 0, currentTime: 0 };
  let Tocador;
  class AudioWorkletProcessor { constructor() { this.port = port; } }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'ctx', `with (ctx) { ${codigo} }`)(AudioWorkletProcessor, (_, c) => { Tocador = c; }, ctx);
  const t = new Tocador(), fila = eventos.map(([ms, som]) => ({ quadro: Math.round(ms * TAXA / 1000), som })).sort((a, b) => a.quadro - b.quadro);
  const som = new Float32Array(Math.ceil((fila.at(-1).quadro + fila.at(-1).som.length + cauda * TAXA) / 128) * 128);
  let folga = 0, tocando = 0;
  for (let q = 0, i = 0; q < som.length; q += 128) {
    ctx.currentFrame = q;
    ctx.currentTime = q / TAXA;
    while (i < fila.length && fila[i].quadro <= q) port.onmessage({ data: fila[i++].som.slice() });
    t.process([], [[som.subarray(q, q + 128)]]);
    if (t.tocando) { folga += t.disponivel() / TAXA; tocando++; }
  }
  return { som, avisos, cortes: t.cortes, pulados: t.pulados / TAXA, espera: t.espera, folga: folga / Math.max(1, tocando) };
}

// Reparte uma gravação pelos pedaços e horários medidos numa conversa real com o serviço.
export function comoChegou(som, chegadas, atraso = (ms) => ms) {
  let lido = 0;
  return chegadas.map(([ms, n], i) => [atraso(ms, i), som.slice(lido, lido += n)]);
}

// Refaz uma sessão de `sessoes-reais.json`, que guarda só números: quantos ms cada pedaço de 250 ms atrasou e quantos quadros
// de 10 ms de pausa e de fala se alternam. No lugar da voz vai um tom, porque o tocador só quer saber onde há som.
export function sessaoReal({ atrasos, falas }) {
  const voz = falas.flatMap((n, i) => new Array(n).fill(i % 2)), quadro = TAXA / 100;
  return atrasos.map((tarde, i) => [i * 250 + tarde,
    Float32Array.from({ length: TAXA / 4 }, (_, k) => voz[i * 25 + Math.floor(k / quadro)] ? 0.1 * Math.sin(k * Math.PI / 80) : 0)]);
}

// Fala sem fim no ritmo do serviço: um pedaço de 250 ms por vez, com o atraso extra que `atraso(i)` disser.
export function falaContinua(som, minutos, atraso) {
  const n = TAXA / 4;
  let ultimo = 0;
  return Array.from({ length: minutos * 240 }, (_, i) => {
    ultimo = Math.max(ultimo, i * 250 + atraso(i));
    return [ultimo, Float32Array.from({ length: n }, (_, k) => som[(i * n + k) % som.length])];
  });
}

export function sorteio(semente = 11) {
  return () => (semente = semente * 16807 % 2147483647) / 2147483647;
}
