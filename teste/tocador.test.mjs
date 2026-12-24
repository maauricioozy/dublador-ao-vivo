// Atraso, cortes e fala perdida do tocador, com a gravação de uma sessão real e com redes piores.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TAXA, comoChegou, falaContinua, lerWav, sorteio, tocar, trechos } from './bancada.mjs';

const VOZ = lerWav('portugues.wav');
const CHEGADAS = JSON.parse(readFileSync(new URL('chegadas.json', import.meta.url), 'utf8'));
const passou = (atraso) => { const r = tocar(comoChegou(VOZ, CHEGADAS, atraso)), t = trechos(r.som); return { ...r, primeira: t[0][0], ultima: t.at(-1)[1] }; };
const contar = (r) => `primeira voz ${r.primeira?.toFixed(2)} s, última ${r.ultima?.toFixed(2)} s, folga ${r.folga.toFixed(2)} s, cortes ${r.cortes}`;

test('rede medida: a primeira voz sai logo depois de chegar e nada se perde', (t) => {
  const r = passou();
  t.diagnostic(contar(r));
  assert.ok(r.primeira < 4.45, `a primeira voz saiu em ${r.primeira.toFixed(2)} s`);
  assert.ok(r.ultima < 18.1);
  assert.equal(r.cortes, 0);
  assert.equal(r.pulados, 0);
});

test('rede que oscila até 200 ms: no máximo um corte e nenhuma fala perdida', (t) => {
  const al = sorteio(7), r = passou((ms) => ms + al() * 200);
  t.diagnostic(contar(r));
  assert.ok(r.cortes <= 1);
  assert.equal(r.pulados, 0);
});

test('travada de 3 s: a fala inteira toca e o atraso é recuperado', (t) => {
  const r = passou((ms, i) => i >= 20 && i < 32 ? 11500 : ms);
  t.diagnostic(contar(r));
  assert.ok(r.cortes <= 1);
  assert.equal(r.pulados, 0);
  assert.ok(r.ultima < 19);
});

test('soluço de 250 ms a cada 50 s, por 5 minutos: a espera aprende e os cortes param', (t) => {
  const al = sorteio(), r = tocar(falaContinua(VOZ, 5, (i) => al() * 30 + (i % 200 === 77 ? 250 : 0)));
  t.diagnostic(`folga ${r.folga.toFixed(2)} s, cortes ${r.cortes}`);
  assert.ok(r.cortes <= 4);
  assert.equal(r.pulados, 0);
  assert.ok(r.folga < 0.45);
});

test('oito segundos que chegam de uma vez: acelera um pouco e não perde fala', () => {
  const fala = (s) => trechos(s, 0.05).reduce((n, [a, b]) => n + b - a, 0), n = TAXA / 4;
  const r = tocar(Array.from({ length: 32 }, (_, i) => [i, VOZ.slice(i * n, (i + 1) * n)]), { cauda: 10 });
  assert.equal(r.pulados, 0);
  const vezes = fala(VOZ.slice(0, 32 * n)) / fala(r.som);
  assert.ok(vezes > 1.05 && vezes < 1.3, `acelerou ${vezes.toFixed(2)} vezes`);
});

test('fila acima de 12 s: pula para uma pausa e conta a fala pulada', () => {
  const r = tocar(Array.from({ length: 5 }, (_, i) => [i, VOZ.slice(0, 4 * TAXA)]));
  assert.ok(r.pulados > 1 && r.pulados < 12, String(r.pulados));
});

test('o som nunca estala: sem salto maior que o da própria gravação', () => {
  const maior = (s) => s.reduce((m, v, i) => Math.max(m, i ? Math.abs(v - s[i - 1]) : 0), 0), al = sorteio(3);
  const r = passou((ms) => ms + al() * 300);
  assert.ok(r.som.every(Number.isFinite));
  assert.ok(maior(r.som) <= maior(VOZ) * 1.15, `${maior(r.som)} contra ${maior(VOZ)}`);
});

test('avisa quando a voz começa e quando a anterior tinha acabado', () => {
  const mudo = new Float32Array(3 * TAXA), pedaco = VOZ.slice(0, TAXA / 2);
  const inicio = trechos(VOZ)[0][0], fala = VOZ.slice(Math.round(inicio * TAXA), Math.round(inicio * TAXA) + pedaco.length);
  const { avisos } = tocar([[0, fala], [500, mudo], [5000, fala]]), vozes = avisos.filter((a) => a.voz !== undefined);
  assert.equal(vozes.length, 2);
  assert.equal(vozes[0].calou, null);
  assert.ok(vozes[1].voz - vozes[1].calou > 3);
});
