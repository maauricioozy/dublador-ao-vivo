// O app inteiro no navegador de verdade, com a captura real da guia e o serviço de tradução simulado. Cada teste provoca
// uma situação do dia a dia. Precisa do Edge ou do Chrome instalado e leva cerca de três minutos:
//
//     node --test teste/no-navegador.mjs
//
// Abre um navegador para cada quatro núcleos do processador, no máximo quatro. A variável JUNTOS muda esse número.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { ate, dormir, montar } from './navegador.mjs';

function caso(nome, opcoes, corpo) {
  test(nome, { timeout: 80000 }, async (t) => {
    const m = await montar(opcoes);
    try {
      await corpo(m, t);
    } catch (e) {
      t.diagnostic(`na tela: ${JSON.stringify(await m.painel().catch(String))}`);
      throw e;
    } finally {
      await m.fechar();
    }
  });
}
const segundos = (a, b) => (b - a) / 1000;
const JUNTOS = Number(process.env.JUNTOS) || Math.min(4, Math.max(1, Math.floor(availableParallelism() / 4)));

describe('Dublador no navegador', { concurrency: JUNTOS }, () => {
  caso('atraso: a tela mostra o mesmo que um medidor independente', {}, async (m, t) => {
    await m.comecar();
    await m.tocar();
    await dormir(18500);
    const { video, dublagem } = await m.sons(), p = await m.painel();
    const real = segundos(video.find((s) => s[0] === 'inicio')[1], dublagem.find((s) => s[0] === 'inicio')[1]);
    t.diagnostic(`fala até a voz: ${real.toFixed(2)} s; na tela: ${p.atraso} s; cortes: ${p.cortes}`);
    assert.ok(real > 1.6 && real < 2.3);
    assert.ok(Math.abs(p.atraso - real) < 0.25);
    assert.ok(p.cortes <= 1);
    assert.match(p.traducao, /^Bom dia a todos\. .*construir com ele\.$/);
    assert.deepEqual(m.tela.erros, []);
  });

  caso('uso real: a guia do Dublador fica escondida atrás da guia do vídeo', {}, async (m, t) => {
    await m.comecar();
    await m.video.frente();
    await dormir(300);
    assert.equal(await m.tela.rodar(() => document.visibilityState), 'hidden');
    await m.tocar();
    await dormir(18500);
    const { video, dublagem } = await m.sons(), p = await m.painel();
    const real = segundos(video.find((s) => s[0] === 'inicio')[1], dublagem.find((s) => s[0] === 'inicio')[1]);
    t.diagnostic(`fala até a voz: ${real.toFixed(2)} s; cortes: ${p.cortes}`);
    assert.ok(real > 1.6 && real < 2.3);
    assert.ok(p.cortes <= 1);
  });

  caso('programa local lento no começo: a fala espera guardada', {}, async (m) => {
    await m.tela.rodar(() => {       // o primeiro pedido fica preso até o teste soltar
      const original = window.fetch;
      window.fetch = async (...pedido) => { window.fetch = original; await new Promise((r) => { window.soltar = r; }); return original(...pedido); };
    });
    await m.tocar(true);
    await m.tela.clicar('botao');
    assert.ok(await m.chegar('conectando'));
    await dormir(3000);
    await m.tela.rodar(() => window.soltar());
    assert.ok(await m.chegar('dublando', 6000));
    await dormir(300);
    assert.ok((await m.registro()).segundos > 2.5, 'o que já tinha sido dito foi enviado');
    assert.equal((await m.painel()).perdida, 0);
  });

  caso('programa local que fecha e reabre: avisa, segue dublando e tira o aviso', {}, async (m) => {
    assert.ok(await m.comecar());
    await m.tocar(true);
    const avisou = async () => /não está respondendo/.test((await m.painel()).aviso);
    await m.tela.rodar(() => { window.original = window.fetch; window.fetch = () => Promise.reject(new TypeError()); });
    assert.ok(await ate(avisou, 13000));
    assert.equal(await m.estado(), 'dublando');
    await m.tela.rodar(() => { window.fetch = window.original; });
    assert.ok(await ate(async () => !await avisou(), 13000));
  });

  caso('conexão que cai a cada 7 s: volta sozinha e não perde fala', {}, async (m) => {
    await m.cenario({ cair_em: 7 });
    await m.comecar();
    await m.tocar(true);
    await dormir(22000);
    assert.ok(await m.chegar('dublando', 5000));
    const p = await m.painel();
    assert.ok(p.quedas >= 2);
    assert.equal(p.perdida, 0);
    assert.ok((await m.conexoes()).length >= 3);
  });

  caso('internet fora por 12 s: avisa, tenta e continua', {}, async (m, t) => {
    await m.comecar();
    await m.tocar(true);
    await dormir(5000);
    await m.cenario({ fora_ate: Date.now() / 1000 + 12 });
    assert.ok(await m.chegar('reconectando', 3000));
    await dormir(11500);
    const volta = Date.now();
    assert.ok(await m.chegar('dublando', 6000));
    t.diagnostic(`voltou ${segundos(volta, Date.now()).toFixed(1)} s depois da rede; fala perdida: ${(await m.painel()).perdida} s`);
    assert.ok((await m.painel()).perdida < 10);
  });

  caso('aviso de encerramento do serviço: a conexão nova assume, e a antiga termina a frase', {}, async (m) => {
    await m.cenario({ modo: 'eco', atraso: 5, aviso_em: 8, vida: 25 });      // 5 s: até onde a tradução real costuma atrasar
    await m.comecar();
    await m.tocar(true);
    await dormir(24000);
    const p = await m.painel(), fechadas = (await m.registro()).eventos.filter((e) => e.evento === 'fechou');
    assert.equal(p.estado, 'dublando');
    assert.deepEqual([p.quedas, p.perdida], [0, 0]);
    assert.ok(fechadas.length >= 1);
    assert.ok(fechadas.every((e) => e.falta === 0), 'nenhuma conexão fechou com fala por traduzir');
  });

  caso('guia do vídeo fechada: termina a frase e para com um recado', {}, async (m) => {
    await m.cenario({ modo: 'eco', atraso: 5 });
    await m.comecar();
    await m.tocar();
    await dormir(7000);
    await m.video.fechar();
    assert.ok(await m.chegar('parado', 12000));
    assert.equal((await m.painel()).aviso, 'O compartilhamento da guia terminou.');
    await dormir(300);
    assert.deepEqual((await m.registro()).eventos.filter((e) => e.evento === 'fechou').map((e) => e.falta), [0]);
  });

  caso('duas janelas: a segunda avisa e só assume se a pessoa pedir', {}, async (m) => {
    await m.comecar();
    await m.tocar(true);
    const outra = await m.navegador.pagina(m.app);
    await dormir(500);
    await outra.clicar('botao');
    assert.ok(await ate(() => outra.rodar(() => document.body.dataset.estado === 'parado' && !document.getElementById('assumir').hidden), 10000));
    await outra.clicar('assumir');
    assert.ok(await ate(() => outra.rodar(() => document.body.dataset.estado === 'dublando'), 10000));
    assert.ok(await m.chegar('parado', 14000));
    assert.equal((await m.painel()).aviso, 'A dublagem continuou em outra janela.');
  });

  caso('página parada por 9 s, como na suspensão: descarta o som velho e segue', {}, async (m) => {
    await m.comecar();
    await m.tocar(true);
    await dormir(5000);
    await m.tela.rodar(() => { for (const t = performance.now(); performance.now() - t < 9000;); });
    assert.ok(await m.chegar('dublando', 5000));
    await dormir(6000);
    const { dublagem } = await m.sons();
    assert.ok(Date.now() - dublagem.at(-1)[1] < 6000, 'a voz voltou');
  });

  caso('guia sem som e escolha cancelada: recado claro e nada fica ocupado', {}, async (m) => {
    await m.tela.rodar(() => { navigator.mediaDevices.getDisplayMedia = async () => new MediaStream(); });
    await m.tela.clicar('botao');
    await dormir(800);
    assert.match((await m.painel()).aviso, /A guia veio sem som/);
    await m.tela.rodar(() => { navigator.mediaDevices.getDisplayMedia = async () => { throw new DOMException('x', 'NotAllowedError'); }; });
    await m.tela.clicar('botao');
    await dormir(800);
    assert.match((await m.painel()).aviso, /Nenhuma guia foi escolhida/);
    assert.equal((await (await fetch(`${m.app}/api/config`)).json()).ocupado, false);
  });

  caso('recusas do serviço: cada uma com o seu recado, e o modelo anterior assume', {}, async (m) => {
    for (const [codigo, recado] of [[403, /recusou a chave configurada/], [404, /não tem acesso ao modelo/], [400, /não aceitou a tradução/]]) {
      await m.cenario({ token_erro: codigo });
      await m.tela.ir(m.app);
      await dormir(300);
      await m.tela.clicar('botao');
      assert.ok(await m.chegar('parado', 15000));
      await dormir(300);
      assert.match((await m.painel()).aviso, recado);
    }
    await m.cenario({ token_erro: null, sem_principal: true });
    await m.tela.ir(m.app);
    await dormir(300);
    assert.ok(await m.comecar());
    const p = await m.painel();
    assert.match(p.aviso, /Continuo com o modelo anterior/);
    assert.equal(p.quedas, 0);
    assert.match((await m.conexoes())[0].modelo, /3\.5/);
  });

  caso('vídeo parado: a dublagem espera sem gastar e volta com o som', {}, async (m) => {
    await m.comecar();
    await m.tocar();
    assert.ok(await m.chegar('espera', 30000));
    const antes = (await m.registro()).segundos;
    await dormir(4000);
    assert.ok((await m.registro()).segundos - antes < 0.5, 'nada foi enviado no silêncio');
    await m.tocar();
    await dormir(6000);
    const p = await m.painel();
    assert.equal(p.estado, 'dublando');
    assert.notEqual(p.economia, '00:00');
    assert.equal(p.quedas, 0);
    assert.equal((await m.conexoes()).length, 2);      // a fala que volta estreia a segunda
  });

  caso('teto da sessão: para antes de passar, com a última frase', { extra: ['--preco', '20'] }, async (m) => {
    await m.tela.escolher('teto', '0.25');
    await dormir(300);
    await m.comecar();
    await m.tocar(true);
    assert.ok(await m.chegar('parado', 35000));
    await dormir(400);
    const p = await m.painel();
    assert.match(p.aviso, /O teto desta sessão foi atingido/);
    assert.ok(p.gasto > 0.1 && p.gasto <= 0.25, `gastou US$ ${p.gasto}`);
  });

  caso('teto do mês: soma as sessões e não deixa começar outra', { extra: ['--preco', '20'] }, async (m) => {
    await m.tela.escolher('teto', '10');
    await m.tela.escolher('teto-mes', '2');
    await dormir(300);
    await m.tela.rodar(async () => {       // uma sessão anterior que gastou US$ 1,78
      const id = crypto.randomUUID(), mandar = (rota, d) => fetch(rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...d }) });
      await mandar('/api/token', {});
      await mandar('/api/parar', { entrada: 145, saida: 145 });
    });
    await m.tela.ir(m.app);
    await dormir(400);
    assert.equal((await m.painel()).mes, 1.78);
    await m.comecar();
    await m.tocar(true);
    assert.ok(await m.chegar('parado', 35000));
    await dormir(400);
    const p = await m.painel();
    assert.match(p.aviso, /O teto do mês foi atingido/);
    assert.ok(p.mes <= 2);
    await m.tela.clicar('botao');
    await dormir(400);
    assert.equal(await m.estado(), 'parado');
  });

  caso('voz fixa recusada: avisa e segue com a voz que imita quem fala', {}, async (m) => {
    await m.cenario({ recusar_voz: true });
    await m.tela.escolher('voz', 'feminina');
    await dormir(300);
    assert.ok(await m.comecar());
    const p = await m.painel();
    assert.match(p.aviso, /não aceitou a voz escolhida/);
    assert.equal(p.quedas, 0);
    assert.deepEqual((await m.conexoes()).map((c) => c.voz), [false]);
  });
});
