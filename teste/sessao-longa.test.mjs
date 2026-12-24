// Um dia inteiro de trabalho em relógio virtual. Fica em arquivo próprio para rodar junto com os outros testes.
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
