// Sessão contra um serviço de mentira, em relógio virtual. Rode com: node --test teste/sessao.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Mundo, conversa } from './mundo.mjs';
import { paraBase64, lerPcm } from '../web/sessao.js';

const falha = (codigo) => async () => { throw Object.assign(new Error(codigo), { codigo }); };
async function abrir(opcoes) {
  const m = new Mundo(opcoes);
  m.sessao.iniciar();
  return m;
}
async function escoar(m, segundos = 4) { await m.correr(segundos, { voz: false }); }
function inteiro(m, perdidos = 0) {
  const b = m.balanco();
  assert.equal(b.repetidos, 0, 'nenhuma fala repetida');
  assert.equal(b.foraDeOrdem, 0, 'nenhuma fala fora de ordem');
  assert.ok(b.perdidos.length <= perdidos, `perdeu ${b.perdidos.length} blocos, aceitável ${perdidos}`);
  return b;
}

test('conversa normal chega inteira, na ordem, e o começo não se perde enquanto conecta', async () => {
  const m = await abrir();
  await m.correr(60, { voz: conversa });
  await escoar(m);
  inteiro(m);
  assert.deepEqual(m.nomes(), ['conectando', 'dublando']);
});

test('aviso de fim do serviço abre a conexão nova antes de fechar a antiga', async () => {
  const m = await abrir({ aviso: 60000, vida: 110000 });
  await m.correr(300, { voz: conversa });
  await escoar(m);
  inteiro(m);
  assert.deepEqual(m.nomes(), ['conectando', 'dublando']);
  assert.ok(m.eventos.filter((e) => e.tipo === 'troca').length >= 4);
});

test('fala sem nenhuma pausa também troca de conexão sem perda', async () => {
  const m = await abrir({ aviso: 60000, vida: 110000 });
  await m.correr(150);
  await escoar(m);
  inteiro(m);
  assert.ok(m.eventos.some((e) => e.tipo === 'troca'));
});

test('credencial perto de vencer é trocada antes', async () => {
  const m = await abrir({ validade: 120000 });
  await m.correr(400, { voz: conversa });
  await escoar(m);
  inteiro(m);
  assert.deepEqual(m.nomes(), ['conectando', 'dublando']);
});

test('conexão que cai de repente volta e repete só o que ainda não tinha sido traduzido', async () => {
  const m = await abrir();
  await m.correr(30);
  m.derrubar(m.conexoes.at(-1), 1006);
  await m.correr(30);
  await escoar(m, 6);
  const b = m.balanco();
  assert.equal(b.perdidos.length, 0);
  assert.ok(b.repetidos <= 12, `repetiu ${b.repetidos} blocos`);
  assert.deepEqual(m.nomes(), ['conectando', 'dublando', 'reconectando', 'dublando']);
});

for (const [segundos, perda] of [[3, 6], [30, 32], [300, 308]]) {
  test(`rede fora por ${segundos} s: a dublagem espera e volta sozinha`, async () => {
    const m = await abrir();
    await m.correr(30);
    m.rede = false;
    await m.correr(segundos);
    m.rede = true;
    await m.correr(30);
    await escoar(m, 8);
    assert.equal(m.fim, null);
    assert.equal(m.sessao.estado, 'dublando');
    const b = m.balanco();
    assert.ok(b.perdidos.length <= perda * 10, `perdeu ${b.perdidos.length / 10} s, aceitável ${perda} s`);
    assert.ok(b.perdidos.every((s) => s < 30 + segundos + 9), 'nada se perde depois da volta');
  });
}

test('o aviso de rede de volta do navegador antecipa a tentativa', async () => {
  const m = await abrir();
  await m.correr(30);
  m.rede = false;
  await m.correr(40);
  m.rede = true;
  m.sessao.tentarJa();
  await m.correr(1);
  assert.equal(m.sessao.estado, 'dublando');
});

test('rede que não volta: desiste depois de 10 minutos e diz por quê', async () => {
  const m = await abrir();
  await m.correr(30);
  m.rede = false;
  await m.correr(700);
  assert.equal(m.fim.motivo, 'rede');
  assert.ok(m.fim.em > 600 && m.fim.em < 680);
  assert.ok(m.credenciais.length < 110, 'não martela o serviço');
});

test('silêncio longo para de gastar e a fala seguinte volta inteira', async () => {
  const m = await abrir();
  await m.correr(30, { voz: conversa });
  const antes = m.gasto.entrada;
  await m.correr(1800, { voz: false });
  assert.equal(m.sessao.estado, 'espera');
  assert.ok(m.gasto.entrada - antes < 9.1, `meia hora de silêncio custou ${(m.gasto.entrada - antes).toFixed(1)} s`);
  await m.correr(30, { voz: conversa });
  await escoar(m);
  inteiro(m);
});

test('vídeo ainda parado não gasta nada, e a primeira fala sai inteira', async () => {
  const m = await abrir();
  await m.correr(600, { voz: false });
  assert.equal(m.gasto.entrada, 0);
  await m.correr(20);
  await escoar(m);
  inteiro(m);
});

test('a fala que começa abre um passo novo do serviço, sem silêncio na frente', async () => {
  const m = await abrir();
  await m.correr(5, { voz: false });
  await m.correr(20.3);             // termina no meio de um passo
  await m.correr(30, { voz: false });
  await m.correr(20);
  await escoar(m);
  inteiro(m);
  const { blocos } = m.conexoes[0], comecos = blocos.flatMap((voz, i) => voz && !blocos[i - 1] ? [i % 10] : []);
  assert.deepEqual(comecos, [1, 1]);      // o passo tem 10 blocos, e só o primeiro é silêncio
});

test('vídeo pausado por pouco tempo volta na mesma conexão', async () => {
  const m = await abrir();
  await m.correr(20, { voz: conversa });
  await m.correr(40, { voz: false });
  await m.correr(20, { voz: conversa });
  await escoar(m);
  inteiro(m);
  assert.equal(m.conexoes.length, 1);
});

test('serviço que continua mandando silêncio depois da pausa é desligado para não gastar', async () => {
  const m = await abrir();
  await m.correr(20, { voz: conversa });
  await m.correr(9, { voz: false });
  const ws = m.conexoes[0];
  for (let i = 0; i < 150; i++) { m.dizer(ws, { serverContent: { modelTurn: { parts: [{ inlineData: { data: Buffer.alloc(4800).toString('base64') } }] } } }); await m.tique({ voz: false }); }
  assert.equal(ws.readyState, 3);
  assert.equal(m.sessao.estado, 'espera');
});

test('música baixa e ruído de fundo não contam como silêncio', async () => {
  const m = await abrir();
  await m.correr(60, { voz: false, volume: 0.002 });
  assert.equal(m.sessao.estado, 'dublando');
});

test('computador suspenso por duas horas: descarta o som velho e volta em menos de 2 s', async () => {
  const m = await abrir();
  await m.correr(30, { voz: conversa });
  await escoar(m, 3);
  m.agora += 2 * 3600 * 1000;
  await m.correr(2, { voz: false });
  assert.equal(m.sessao.estado, 'dublando');
  await m.correr(30, { voz: conversa });
  await escoar(m);
  inteiro(m);
  assert.ok(m.eventos.some((e) => e.tipo === 'suspensao' && e.segundos > 7000));
  assert.ok(m.gasto.entrada < 72, 'o tempo suspenso não é gasto');
});

test('suspensão durante a espera não acorda a conexão à toa', async () => {
  const m = await abrir();
  await m.correr(10, { voz: conversa });
  await m.correr(20, { voz: false });
  m.agora += 3600 * 1000;
  await m.correr(20, { voz: false });
  assert.equal(m.sessao.estado, 'espera');
});

test('fim do compartilhamento deixa a última frase terminar', async () => {
  const m = await abrir();
  await m.correr(30);
  m.sessao.encerrar();
  for (let i = 0; i < 120 && !m.fim; i++) { await m.tique({ som: false }); m.sessao.bater(); }
  inteiro(m);
  assert.equal(m.fim.motivo, 'fim');
  assert.ok(m.fim.em < 40);
});

test('parar cala tudo na hora', async () => {
  const m = await abrir();
  await m.correr(20);
  m.sessao.parar();
  const ouvidos = m.ouvidos.length;
  await m.correr(10);
  assert.equal(m.ouvidos.length, ouvidos);
  assert.ok(m.conexoes.every((w) => w.readyState === 3));
});

test('parar enquanto a credencial chega não abre conexão', async () => {
  let soltar;
  const m = new Mundo({ credencial: () => new Promise((r) => { soltar = r; }) });
  m.sessao.iniciar();
  await m.tique();
  m.sessao.parar();
  soltar(m.novaCredencial());
  await m.correr(1);
  assert.equal(m.conexoes.length, 0);
});

test('credencial pedida antes é aproveitada; velha demais é trocada', async () => {
  const m = new Mundo();
  m.sessao.iniciar(m.novaCredencial());
  await m.correr(1);
  assert.equal(m.credenciais.filter((c) => !c.sobra).length, 0);
  const n = new Mundo();
  n.sessao.iniciar(n.novaCredencial({ vence: n.agora + 60000 }));
  await n.correr(1);
  assert.equal(n.credenciais.filter((c) => !c.sobra).length, 1);
});

for (const codigo of ['sem_chave', 'chave_recusada', 'limite_mes', 'ocupado']) {
  test(`${codigo}: para na hora, sem insistir`, async () => {
    const m = new Mundo({ credencial: falha(codigo) });
    m.sessao.iniciar();
    await m.correr(1);
    assert.equal(m.fim.motivo, codigo);
    assert.equal(m.credenciais.length, 1);
  });
}

test('cota esgotada: tenta poucas vezes, com calma', async () => {
  const m = new Mundo({ credencial: falha('cota') });
  m.sessao.iniciar();
  await m.correr(120);
  assert.equal(m.fim.motivo, 'cota');
  assert.equal(m.credenciais.length, 4);
});

test('modelo principal recusado: passa para o reserva e avisa', async () => {
  const m = new Mundo();
  m.recusar = 2;
  m.sessao.iniciar();
  await m.correr(20, { voz: conversa });
  await escoar(m);
  inteiro(m);
  assert.ok(m.eventos.some((e) => e.tipo === 'reserva'));
  assert.equal(m.credenciais.at(-1).reserva, true);
});

test('chave sem acesso ao modelo principal: usa o reserva', async () => {
  const m = new Mundo();
  m.credencial = async ({ reserva }) => { if (!reserva) throw Object.assign(new Error(), { codigo: 'modelo' }); return m.novaCredencial(); };
  m.sessao.iniciar();
  await m.correr(20, { voz: conversa });
  await escoar(m);
  inteiro(m);
  assert.ok(m.eventos.some((e) => e.tipo === 'reserva'));
});

test('trocar de voz no meio usa credencial nova e não perde fala', async () => {
  const m = await abrir();
  await m.correr(20, { voz: conversa });
  const antes = m.credenciais.length;
  m.sessao.renovar();
  await m.correr(20, { voz: conversa });
  await escoar(m);
  inteiro(m);
  assert.ok(m.credenciais.length > antes);
  assert.equal(m.eventos.filter((e) => e.tipo === 'troca').length, 1);
});

test('voz fixa recusada: continua no modelo principal, sem a voz', async () => {
  const m = new Mundo();
  m.recusarVoz = true;
  m.credencial = async ({ sem_voz }) => m.novaCredencial({ setup: { generationConfig: sem_voz ? {} : { speechConfig: {} } } });
  m.sessao.iniciar();
  await m.correr(20, { voz: conversa });
  await escoar(m);
  inteiro(m);
  assert.deepEqual(m.eventos.filter((e) => ['voz', 'reserva'].includes(e.tipo)).map((e) => e.tipo), ['voz']);
  assert.equal(m.credenciais.at(-1).reserva, false);
});

test('os dois modelos recusados: para e explica', async () => {
  const m = new Mundo();
  m.recusar = 99;
  m.sessao.iniciar();
  await m.correr(60, { voz: conversa });
  assert.equal(m.fim.motivo, 'recusado');
});

test('conexão que nunca responde é abandonada e a próxima funciona', async () => {
  const m = new Mundo();
  m.travar = true;
  m.sessao.iniciar();
  await m.correr(5, { voz: false, volume: 0.002 });
  m.travar = false;
  await m.correr(12, { voz: false, volume: 0.002 });
  await m.correr(20, { voz: conversa });
  await escoar(m);
  inteiro(m);
  assert.equal(m.sessao.estado, 'dublando');
});

test('conexão aberta que para de responder é trocada', async () => {
  const m = await abrir();
  await m.correr(20);
  m.mudo = true;
  await m.correr(27);
  m.mudo = false;
  await m.correr(10);
  assert.ok(m.eventos.some((e) => e.tipo === 'queda'));
  assert.equal(m.sessao.estado, 'dublando');
});

test('fala que não gera tradução não vira troca sem fim de conexões', async () => {
  const m = await abrir();
  await m.correr(5);
  m.mudo = true;
  await m.correr(1200);
  assert.ok(m.conexoes.length + m.eventos.filter((e) => e.tipo === 'queda').length < 24);
});

test('internet lenta demais: abandona a fila em vez de acumular atraso', async () => {
  const m = await abrir();
  await m.correr(10);
  m.conexoes[0].bufferedAmount = 300000;
  await m.correr(10);
  assert.equal(m.conexoes[0].readyState, 3);
  assert.equal(m.sessao.estado, 'dublando');
});

test('pedaço vazio do começo do fluxo não vira estalo', async () => {
  const m = await abrir();
  await m.correr(1, { voz: false });
  const antes = m.gasto.saida;
  m.sessao.aoAudio = () => assert.fail('não deveria tocar');
  m.dizer(m.conexoes[0], { serverContent: { modelTurn: { parts: [{ inlineData: { data: 'AAAAAA==' } }] } } });
  assert.equal(m.gasto.saida, antes);
});

test('conversão de som vai e volta sem mudar o valor', () => {
  const pcm = new Int16Array([0, 1, -1, 32767, -32768, 12345]);
  const { amostras } = lerPcm(paraBase64(pcm.buffer));
  assert.deepEqual([...amostras].map((x) => Math.round(x * 32768)), [...pcm]);
});
