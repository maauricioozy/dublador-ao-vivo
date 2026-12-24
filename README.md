<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/capa-escuro.png">
    <img src="docs/capa-claro.png" alt="Dublador ao Vivo. O vídeo fala inglês. Você ouve em português.">
  </picture>
</p>

Ouça em português o que está tocando em uma guia do Chrome ou do Edge. É para quem quer acompanhar uma aula, uma palestra ou uma transmissão em outro idioma enquanto ela acontece, com a voz de 2 a 6 segundos atrás de quem fala.

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-0f7b6c?style=flat-square" alt="Licença MIT"></a>
  <img src="https://img.shields.io/badge/Windows%2011-141416?style=flat-square" alt="Windows 11">
  <a href="https://github.com/maauricioozy/dublador-ao-vivo/releases/latest"><img src="https://img.shields.io/github/v/release/maauricioozy/dublador-ao-vivo?style=flat-square&label=vers%C3%A3o&color=0f7b6c" alt="Versão mais recente"></a>
  <a href="https://github.com/maauricioozy/dublador-ao-vivo/actions/workflows/testes.yml"><img src="https://img.shields.io/github/actions/workflow/status/maauricioozy/dublador-ao-vivo/testes.yml?branch=main&style=flat-square&label=testes&color=0f7b6c" alt="Situação dos testes"></a>
</p>

**[Baixar](https://github.com/maauricioozy/dublador-ao-vivo/releases/latest/download/dublador-ao-vivo.zip)** · **[Instalar](#instalar)** · **[Como usar](#como-usar)** · **[English](README.en.md)**

<p align="center">
  <img src="docs/demo.gif" alt="Um vídeo em inglês começa a tocar. Dois segundos depois, a voz em português entra, e o texto aparece nos dois idiomas.">
</p>

<p align="center"><a href="https://cdn.jsdelivr.net/gh/maauricioozy/dublador-ao-vivo@main/docs/demo.mp4">Ouça a mesma demonstração, com som</a></p>

<p align="center"><sub>A tela, a tradução e os tempos são do app, com uma sessão real do Gemini gravada e repetida. Ao vivo, a voz começou de 1,8 a 2,6 segundos depois da fala. O vídeo em inglês e a moldura das guias foram feitos para a demonstração.</sub></p>

> **O app é grátis, a tradução não.** Ela usa a sua própria chave do Gemini, o serviço do Google que traduz, e custa cerca de US$ 2,21 por hora de fala. [Veja os valores](#mostra-o-gasto-e-para-no-limite).

## O que ele faz

### Dubla enquanto o vídeo roda

A voz em português entra no lugar do som original, e o texto aparece nos dois idiomas. Você escolhe entre uma voz que imita quem fala, uma feminina e uma masculina, e pode deixar um pouco do som do vídeo no fundo.

![Tela do Dublador durante a dublagem, com o atraso, o gasto da sessão e do mês, os volumes e o texto em português ao lado do original em inglês.](docs/telas/dublando.png)

### Mostra o gasto e para no limite

O gasto da sessão e o do mês ficam na tela o tempo todo, e a dublagem para sozinha no valor que você escolher. O app já vem com um teto de US$ 1 por sessão e de US$ 10 por mês.

![Aviso de que o teto do mês foi atingido, com o gasto da sessão, o do mês e os dois tetos.](docs/telas/teto.png)

| Fala dublada | 10 min | 30 min | 1 hora | 2 horas |
|---|---|---|---|---|
| Gasto estimado | US$ 0,37 | US$ 1,10 | US$ 2,21 | US$ 4,42 |

<sub>Pela [tabela do Google](https://ai.google.dev/gemini-api/docs/pricing) de 23/12/2026.</sub>

### Não paga pelo silêncio

Depois de 8 segundos sem som, o envio para e a conta para junto. A dublagem volta sozinha com a próxima fala.

![Tela em espera, com o recado de que o vídeo está em silêncio e nada está sendo gasto.](docs/telas/espera.png)

### Volta sozinho quando a internet cai

Os últimos segundos de fala ficam guardados e entram na tradução quando a conexão volta. Se algum trecho se perder, a tela diz quantos segundos foram.

![Tela reconectando, com o recado de que a fala dos últimos segundos está guardada.](docs/telas/reconectando.png)

### Guarda a chave só no seu computador

A chave é o código que liga o app à sua conta do Google. Ela fica cifrada pelo Windows, e nem a página do navegador a recebe: cada conexão usa uma credencial própria, que serve uma vez só.

![Tela da primeira vez, com o campo para colar a chave do Gemini e o link para criar uma.](docs/telas/chave.png)

### Explica o custo e o atraso

Uma página do app mostra de onde vem o atraso e compara cinco serviços de tradução por voz, com preço e fonte. O teste é do próprio Google.

![Página de custo e atraso, com a divisão dos 2,4 segundos até a voz começar e a tabela dos cinco serviços.](docs/telas/custo.png)

## Instalar

Você precisa do Windows 11, do Chrome ou do Edge e de uma conta do Google, para criar a chave do Gemini, o serviço que traduz. Não precisa de senha de administrador.

1. Baixe o [dublador-ao-vivo.zip](https://github.com/maauricioozy/dublador-ao-vivo/releases/latest/download/dublador-ao-vivo.zip).
2. Clique com o botão direito no arquivo, abra **Propriedades**, marque **Desbloquear** e clique em **OK**. O Windows costuma barrar programa que vem da internet sem assinatura digital paga, e este passo avisa que você confia no arquivo.
3. Clique com o botão direito de novo, escolha **Extrair Tudo** e abra a pasta que aparecer.
4. Dê dois cliques em **ABRIR-DUBLADOR**. A tela dele abre no seu navegador.
5. Na primeira vez, clique em **Criar a chave no Google AI Studio**, copie a chave, cole na tela e clique em **Guardar a chave**.

> **E se faltar o Python?** É a linguagem em que o Dublador foi escrito. O atalho avisa e pergunta se pode instalar. Sem o seu sim, ele só mostra onde baixar.

### Atualizar e desinstalar

- **Atualizar:** clique em **Fechar aplicativo**, baixe a versão nova e repita os passos de 1 a 4. A chave, os ajustes e o gasto do mês continuam.
- **Desinstalar:** em **Chave do Gemini**, clique em **Apagar deste computador**. Depois clique em **Fechar aplicativo** e apague a pasta do Dublador. Para não sobrar nada, apague também a pasta `.dublador-ao-vivo`, dentro da pasta do seu usuário.

## Como usar

1. Abra o vídeo em uma guia do navegador.
2. No Dublador, clique em **Começar a dublar**, escolha a guia do vídeo e deixe marcado **Compartilhar também o áudio da guia**.
3. O navegador leva você até o vídeo. Dê o play.

![Tela pronta para começar, com o botão Começar a dublar, os dois tetos, os volumes e o tipo de voz.](docs/telas/parado.png)

| Você quer | Faça assim |
|---|---|
| Parar | **Parar dublagem**. Fechar a guia do vídeo também para |
| Ouvir um pouco do som do vídeo | Suba o **Som original** |
| Trocar a voz | **Tipo de voz**. Vale também no meio da dublagem |
| Mudar o limite de gasto | **Parar em**, para a sessão, e **Teto do mês** |
| Conferir cortes e quedas | **Som e conexão**, no pé da tela |
| Trocar ou apagar a chave | **Chave do Gemini**, no pé da tela |
| Fechar tudo | **Fechar aplicativo** |

A guia do Dublador precisa continuar aberta, mas pode ficar atrás das outras. Se você fechar só a guia, a dublagem para, e o programa fica esperando sem gastar.

## Privacidade

- O som da guia escolhida vai do seu navegador direto para o Google, que devolve a voz e o texto. Não há servidor deste projeto no caminho, cadastro nem estatística.
- O navegador pede a sua permissão a cada início, e só a guia escolhida é ouvida.
- O Dublador não grava o som nem o texto. O texto some da tela quando você começa outra dublagem ou fecha a guia.
- A chave, os ajustes e o gasto ficam na pasta `.dublador-ao-vivo`, dentro da pasta do seu usuário. A chave vai cifrada: o arquivo copiado para outro computador não abre.
- Com cobrança ativada, o Google declara que não usa o conteúdo para melhorar os produtos dele e guarda por um tempo limitado, para detectar abuso. Sem cobrança ativada, ele usa e pode mostrar trechos a revisores. Não leve conversa sigilosa para uma chave assim. Tudo isso está nos [termos do serviço](https://ai.google.dev/gemini-api/terms).
- Se a guia tem outras pessoas conversando, avise que o som passa por um tradutor.

## Limites

O que ele não faz:

- Não elimina o atraso. A voz começa cerca de 2 segundos depois da fala e, em fala corrida, termina de 4 a 6 segundos depois. Quase todo esse tempo é do serviço, que precisa ouvir um pedaço da frase antes de traduzir.
- As vozes fixas, feminina e masculina, começam cerca de 1,5 segundo mais tarde do que a que imita quem fala.
- Com duas pessoas conversando, a tradução acompanha as duas, mas a voz em português não muda de uma para a outra.
- Só dubla para o português do Brasil.
- Não separa música de fala. Música sem ninguém falando conta como som e é cobrada.
- Em uma queda de internet, guarda 6 segundos de fala. O que passar disso se perde, e o texto pode repetir um trecho na volta.
- O gasto na tela é uma estimativa, que ficou 2% acima do consumo informado pelo Google em 13 sessões de teste. A conta oficial é a dele. Como segunda trava, defina um limite mensal em [Gastos no AI Studio](https://aistudio.google.com/spend).
- Vídeo com proteção contra cópia pode vir sem som.
- O Google pede 18 anos ou mais e uso profissional ou de negócio. Na União Europeia, na Suíça e no Reino Unido, exige a cobrança ativada.

O que não foi testado:

- Os testes com o serviço do Google usaram vozes sintéticas em inglês, em trechos de até 20 segundos. Fala espontânea, sotaque e gíria não foram testados.
- Fala rápida, música baixa de fundo e duas pessoas se revezando foram testadas uma vez cada. Música alta e pessoas falando ao mesmo tempo, não.
- O Google anuncia mais de 70 idiomas de entrada. Só o inglês foi testado.
- Os testes usaram o Edge no Windows 11. O Chrome tem o mesmo motor, mas não foi testado, nem a janela em que você escolhe a guia. Windows 10, Mac e Linux também não.
- Serviços de assinatura, chamadas de vídeo e chave sem cobrança ativada não foram testados.
- Computador suspenso no meio da dublagem só foi testado em simulação.
- A instalação do Python pelo atalho não foi testada em um computador zerado.

## Perguntas comuns

<details>
<summary><b>Preciso saber programar?</b></summary>

Não. É baixar, extrair, dar dois cliques e colar a chave.
</details>

<details>
<summary><b>Por que eu preciso de uma chave?</b></summary>

Quem traduz é um serviço do Google, e cada pessoa usa a própria conta. Com a sua chave, só você vê o seu uso e decide quanto gastar.
</details>

<details>
<summary><b>Dá para usar sem pagar?</b></summary>

Dá, com uso limitado. Enquanto a cobrança não está ativada na sua conta, o Google não cobra. Em troca, aproveita o conteúdo para melhorar os produtos dele e pode mostrar trechos a revisores. A tela mostra o gasto do mesmo jeito, porque o app não sabe qual é o seu plano.
</details>

<details>
<summary><b>O Windows não deixou abrir o atalho.</b></summary>

Faltou o passo 2. Apague a pasta extraída, volte ao arquivo ZIP, marque **Desbloquear** em **Propriedades** e extraia de novo.
</details>

<details>
<summary><b>Escolhi a guia e veio sem som.</b></summary>

Na janela de escolha, deixe marcado **Compartilhar também o áudio da guia**. Confira também se o vídeo não está no mudo.
</details>

<details>
<summary><b>Dá para diminuir o atraso?</b></summary>

Quase nada. Dos 2,4 segundos até a voz começar, 2,2 são do serviço, e o Dublador soma 0,2 para capturar, guardar uma folga contra soluços da internet e tocar. O link **Custo e atraso**, no pé da tela, mostra a conta.
</details>

<details>
<summary><b>Funciona em chamada de vídeo?</b></summary>

Ele ouve qualquer guia com som, mas chamadas não foram testadas. Só o que você escuta é traduzido. A sua voz chega às outras pessoas como sempre.
</details>

<details>
<summary><b>Algo deu errado. O que eu envio?</b></summary>

[Conte o problema](https://github.com/maauricioozy/dublador-ao-vivo/issues/new/choose) com os números de **Som e conexão**, no pé da tela. Nunca envie a sua chave.
</details>

## Para quem programa

Python de 3.11 a 3.14 e JavaScript puro, sem biblioteca e sem etapa de build.

```text
ABRIR-DUBLADOR.cmd   acha o Python e abre o app
abrir.py             volta para a janela já aberta ou liga o servidor e chama o navegador
servidor.py          servidor local: credenciais temporárias, gasto e tetos
chave.py             guarda, lê e apaga a chave
web/                 a tela, a captura do som, a conexão com o Google e o tocador
teste/               os testes, o serviço de mentira e o roteiro das imagens
docs/                as imagens desta página e as licenças de terceiros
```

O som vai do navegador direto para o Google, em blocos de 100 ms, com uma credencial de uso único que o servidor local emite. O Google limita cada conexão a uma hora, então o app abre a seguinte antes e faz a troca em uma pausa da fala.

O serviço traduz em passos de 1 segundo, contados do começo da conexão, e só começa um passo quando chega o som seguinte. Isso explica duas escolhas em `web/sessao.js`. A fala que vem depois de um silêncio estreia uma conexão que já estava aberta, e a voz sai antes. A conexão que terminou de ouvir continua recebendo silêncio até calar, e o fim da frase não se perde.

### Rodar do código

```powershell
git clone https://github.com/maauricioozy/dublador-ao-vivo
cd dublador-ao-vivo
python teste/simulador.py
```

O simulador é o app de verdade ligado a um serviço de mentira, que repete uma sessão real. Não precisa de chave nem gasta. Para usar a sua chave, rode `python abrir.py`. A variável `DUBLADOR_DADOS` troca a pasta da chave, dos ajustes e do gasto.

### Testes

```powershell
python teste/testar_servidor.py
node --test teste/sessao.test.mjs teste/sessao-longa.test.mjs teste/tocador.test.mjs
python teste/abrir_do_zero.py
node --test teste/no-navegador.mjs
```

Os `.mjs` pedem o Node e foram rodados no 26, sem instalar nenhum pacote.

O primeiro passa por chave, credenciais, tetos, gasto e proteção contra outros sites. O segundo simula quedas, trocas de conexão, silêncio, oito horas seguidas e 120 conversas sorteadas, e mede atraso, cortes e estalos. O terceiro abre e fecha o app em um usuário inventado. O quarto dubla em um navegador sem janela e provoca as falhas. Nenhum deles gasta nem aparece na sua tela, e os três primeiros rodam no GitHub a cada mudança.

O GIF, o vídeo e as fotos mostram o app de verdade ligado ao simulador, e `node teste/gravar_demonstracao.mjs` refaz todos. A moldura com as guias é desenhada pelo roteiro. A fala em inglês é sintética, e a voz em português saiu de uma sessão real do Gemini.

Quer melhorar alguma coisa? Comece pelo [CONTRIBUTING.md](.github/CONTRIBUTING.md). Achou uma falha de segurança? Veja o [SECURITY.md](.github/SECURITY.md).

## Licença e créditos

Código aberto sob a [licença MIT](LICENSE): use, mude e distribua, mantendo o aviso de autoria. As letras são a Hanken Grotesk e a B612, e a fala em inglês da demonstração usa uma voz livre do Flite. Autores, links e licenças completas estão em [LICENCAS-DE-TERCEIROS.md](docs/LICENCAS-DE-TERCEIROS.md). Este projeto não tem ligação com o Google.

Feito por Maurício Ribeiro.

<!-- outros-projetos -->
## Outros projetos

Todos de graça, em português e com o código aberto.

<table>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/caneta-de-tela"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/caneta-de-tela/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/caneta-de-tela/main/docs/capa-claro.png" alt="Caneta de tela: Risque, explique e copie qualquer coisa da tela."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/voz-local"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/voz-local/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/voz-local/main/docs/capa-claro.png" alt="Voz Local: Fale. O texto aparece onde o cursor está."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/limites-das-ias"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/limites-das-ias/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/limites-das-ias/main/docs/capa-claro.png" alt="Limites das IAs: Quanto ainda resta no Claude, no Codex e no Antigravity."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/pagina-inteira"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/pagina-inteira/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/pagina-inteira/main/docs/capa-claro.png" alt="Página Inteira: A página toda em uma imagem só."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/vigia-de-sites"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/vigia-de-sites/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/vigia-de-sites/main/docs/capa-claro.png" alt="Vigia de Sites: Seu site caiu? Você fica sabendo antes do cliente."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/kanban-atividades"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/kanban-atividades/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/kanban-atividades/main/docs/capa-claro.png" alt="Kanban de atividades: Tudo o que você precisa fazer, em um quadro só."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/invictus-prospect-template"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/invictus-prospect-template/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/invictus-prospect-template/main/docs/capa-claro.png" alt="Prospecção B2B (Invictus): Uma lista de empresas da cidade pronta para ligar."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/negativacao-ia"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/negativacao-ia/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/negativacao-ia/main/docs/capa-claro.png" alt="Negativação IA: O termo que só gasta sai da campanha com o seu ok."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/agent-skills-ptbr"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/agent-skills-ptbr/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/agent-skills-ptbr/main/docs/capa-claro.png" alt="Skills em português: Métodos prontos para o seu agente trabalhar melhor."></picture></a></td>
</tr>
</table>
<!-- fim-outros-projetos -->
