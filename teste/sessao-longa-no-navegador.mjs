// Sessão longa em tempo real, no navegador de verdade, com a guia do Dublador escondida atrás da guia do vídeo:
//
//     node teste/sessao-longa-no-navegador.mjs [minutos=66] [gravacao|eco] [arquivo do registro]
//
// Com 66 minutos, passa da hora em que o serviço encerra cada conexão. 'gravacao' alterna fala e pausas; 'eco' é fala quase
// sem parar. A cada 5 minutos sai uma linha com o estado. Termina com erro se a dublagem parar antes da hora.
import { appendFileSync, writeFileSync } from 'node:fs';
import { dormir, montar } from './navegador.mjs';

const [minutos, modo, arquivo] = [Number(process.argv[2] || 66), process.argv[3] || 'gravacao', process.argv[4]];
if (arquivo) writeFileSync(arquivo, '');
function dizer(texto) {
  const linha = `${new Date().toLocaleTimeString('pt-BR')} ${texto}`;
  console.log(linha);
  if (arquivo) appendFileSync(arquivo, `${linha}\n`);
}

const m = await montar({ argumentos: ['--enable-precise-memory-info'] });
await m.cenario({ modo, aviso_em: 59 * 60 + 10, vida: 50 });
await m.tela.escolher('teto', '5');
await dormir(300);
let bem = await m.comecar();
await m.video.frente();
await m.video.rodar((eco) => {          // toca, faz uma pausa curta e, a cada 12 vezes, uma pausa que leva à espera
  const som = document.getElementById('som');
  let vezes = 0;
  som.addEventListener('ended', () => setTimeout(() => som.play(), ++vezes % 12 === 0 ? 14000 : eco ? 700 : 5600));
  document.getElementById('tocar').click();
}, modo === 'eco');
dizer(`começou: ${bem}, guia do Dublador: ${await m.tela.rodar(() => document.visibilityState)}`);

const inicio = Date.now(), fim = inicio + minutos * 60000;
while (bem && Date.now() < fim) {
  await dormir(Math.min(300000, minutos * 60000 / 4, fim - Date.now()));
  const { traducao, original, ...p } = await m.painel(), { video, dublagem } = await m.sons(), r = await m.registro();
  const memoria = await m.tela.rodar(() => [Math.round(performance.memory.usedJSHeapSize / 1e6), document.querySelectorAll('*').length]);
  const ha = (lista) => ((Date.now() - (lista.filter((s) => s[0] === 'fim').at(-1)?.[1] ?? inicio)) / 1000).toFixed(1);
  const contar = (nome) => r.eventos.filter((e) => e.evento === nome).length;
  bem = p.estado !== 'parado' && !p.aviso;
  dizer(`${Math.round((Date.now() - inicio) / 60000)} min | ${p.estado} | atraso ${p.atraso} s | gasto simulado US$ ${p.gasto} | folga ${p.folga} s | cortes ${p.cortes} | quedas ${p.quedas} | `
    + `fala perdida ${p.perdida} s | economia ${p.economia} | memória ${memoria[0]} MB, ${memoria[1]} elementos | última fala: vídeo há ${ha(video)} s, dublagem há ${ha(dublagem)} s | `
    + `conexões ${contar('pronta')}, avisos de encerramento ${contar('aviso')}, som enviado ${Math.round(r.segundos)} s | erros ${m.tela.erros.length}${p.aviso ? ` | ${p.aviso}` : ''}`);
}
await m.tela.clicar('botao');
await dormir(1000);
dizer(`${bem ? 'terminou sem cair' : 'PAROU ANTES DA HORA'}: ${JSON.stringify(await m.painel().then(({ estado, mes }) => ({ estado, mes })))} ${[...new Set(m.tela.erros)].slice(0, 3).join(' | ')}`);
await m.fechar();
process.exit(bem ? 0 : 1);
