// Um dia inteiro de trabalho e conversas sorteadas, em relógio virtual. Fica em arquivo próprio para rodar junto com os outros testes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Mundo, conversa } from './mundo.mjs';

test('oito horas seguidas: troca de conexão antes do limite, sem cair e sem perder fala', async () => {
  const m = new Mundo();
  m.sessao.iniciar();
  await m.correr(8 * 3600, { voz: conversa });
  await m.correr(4, { voz: false });
  const b = m.balanco();
  assert.deepEqual([b.perdidos.length, b.repetidos, b.foraDeOrdem], [0, 0, 0]);
  assert.equal(b.ouvidos, b.ditos);
  assert.equal(m.fim, null);
  assert.deepEqual(m.nomes(), ['conectando', 'dublando']);
  assert.equal(m.eventos.filter((e) => e.tipo === 'troca').length, 8);
});

// ---------------------------------------------------------------------- conversas sorteadas

// Fala, pausas, trocas de voz e quedas em qualquer momento, para achar o que os testes escritos à mão não previram. As sementes
// são fixas, então cada rodada repete as mesmas conversas. SEMENTE e CONVERSAS, no ambiente, sorteiam outras.
const SEMENTE = Number(process.env.SEMENTE || 1), CONVERSAS = Number(process.env.CONVERSAS || 40);

// Cada falha começa com `true` e acaba com `false`.
const FALHAS = Object.values({
  'internet fora': (m, sim) => { m.rede = !sim; },
  'internet que some sem fechar as conexões': (m, sim) => { m.rede = !sim; m.sumir = sim; if (!sim) for (const c of m.conexoes) m.derrubar(c, 1006); },
  'conexão que abre e nunca responde': (m, sim) => { m.travar = sim; },
  'conexão aberta que para de responder': (m, sim) => { m.mudo = sim; },
});

function sorteador(a) {
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 2 ** 32;
  };
}

// Dez minutos com conexões curtas, para haver muitas trocas. Cada uma demora de 1,5 a 3,9 s para responder (o pior medido foi
// 3,4 s), então a nova pode começar a falar antes de a antiga terminar.
async function sortear(semente, comQuedas = false) {
  const r = sorteador(semente), entre = (de, ate) => de + (ate - de) * r(), aviso = entre(40, 400) * 1000, quedas = [];
  const m = new Mundo({ demora: () => entre(1500, 3900), aviso, vida: aviso + 60000, validade: (r() < 0.3 ? 6 : 62) * 60000 });
  const falar = (s, volume) => {
    const ciclo = entre(0.8, 6), fala = ciclo * entre(0.3, 1.05);
    return m.correr(s, { voz: (t) => t % ciclo < fala, volume });
  };
  m.sessao.iniciar();
  if (r() < 0.4) await m.correr(entre(0, 200), { voz: false });
  while (m.segundos() < 600) {
    const vez = r();
    if (vez < 0.55) await falar(entre(0.3, 40), r() < 0.3 ? 0.1 : undefined);     // às vezes com música, que não deixa pausa
    else if (vez < 0.7) await m.correr(entre(0.2, 7.9), { voz: false });
    else if (vez < 0.85) await m.correr(entre(7.5, 14), { voz: false });
    else if (vez < 0.93) await m.correr(entre(14, 260), { voz: false });
    else m.sessao.renovar();
    assert.ok(m.conexoes.filter((c) => c.readyState === 1).length <= 3, `semente ${semente}: conexões demais`);
    if (!comQuedas || r() > 0.25) continue;
    const falha = FALHAS[Math.floor(r() * FALHAS.length)], de = m.segundos();
    falha(m, true);
    if (r() < 0.7) await falar(entre(0.3, 25)); else await m.correr(entre(0.3, 25), { voz: false });
    falha(m, false);
    quedas.push([de, m.segundos()]);
  }
  return { m, quedas };
}

async function cada(f) { for (let s = SEMENTE; s < SEMENTE + CONVERSAS; s++) await f(s); }

test('conversas sorteadas: nada se perde, repete ou sai de ordem', () => cada(async (semente) => {
  const { m } = await sortear(semente);
  await m.correr(20, { voz: false });
  const b = m.balanco();
  assert.deepEqual([b.perdidos.length, b.repetidos, b.foraDeOrdem, m.fim, m.sessao.estado], [0, 0, 0, null, 'espera'], `semente ${semente}`);
}));

test('guia fechada em um momento sorteado: a última frase sai inteira', () => cada(async (semente) => {
  const { m } = await sortear(semente);
  m.sessao.encerrar();
  await m.correr(15, { voz: false });
  assert.deepEqual([m.balanco().perdidos.length, m.fim?.motivo], [0, 'fim'], `semente ${semente}`);
}));

test('quedas sorteadas: volta sempre, na ordem, toca tudo o que chegou e só perde fala perto da queda', () => cada(async (semente) => {
  const { m, quedas } = await sortear(semente, true);
  await m.correr(40, { voz: false });
  const longe = m.balanco().perdidos.filter((t) => !quedas.some(([de, ate]) => t > de - 8 && t < ate + 30));
  const novos = [...new Set(m.ouvidos)];     // o reenvio depois da queda repete até 3 s; fora isso, sempre em frente
  const trocados = novos.filter((n, i) => i && n < novos[i - 1]);
  assert.deepEqual([longe, trocados, m.ouvidos.length, m.fim, m.sessao.estado], [[], [], m.entregues, null, 'espera'], `semente ${semente}`);
}));
