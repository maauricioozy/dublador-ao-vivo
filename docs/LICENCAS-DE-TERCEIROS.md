# Licenças de terceiros

O Dublador é escrito com o que já vem no Python e no navegador, sem nenhuma biblioteca. O repositório inclui só duas fontes e uma voz sintética, cada uma com a própria licença.

| Item | Para que serve | Autoria | Licença |
|---|---|---|---|
| [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk), em `web/hanken.woff2` | Letras da tela | The Hanken Grotesk Project Authors | [SIL OFL 1.1](../web/Hanken-OFL.txt) |
| [B612](https://github.com/polarsys/b612), em `web/b612.woff2` | Letras dos textos traduzidos | The B612 Project Authors | [SIL OFL 1.1](../web/B612-OFL.txt) |
| [Flite](https://github.com/festvox/flite), voz `slt`, em `teste/ingles.wav` | Fala em inglês do vídeo de demonstração | Carnegie Mellon University | Livre, texto abaixo |

As duas fontes estão no formato WOFF2, só com as letras usadas em português e em outros idiomas de alfabeto latino. O aviso de autoria e a licença completa de cada uma ficam no arquivo da última coluna, que também vai no ZIP de cada versão.

A voz em português da demonstração, em `teste/portugues.wav`, foi gerada pelo Gemini Live Translate a partir de uma fala sintética em inglês. Os [termos do Google](https://ai.google.dev/gemini-api/terms) não reivindicam a propriedade do que o serviço gera.

## O que não está no repositório

- **Python** ([licença PSF](https://docs.python.org/3/license.html)), que você instala à parte. O atalho pode chamar o instalador do Windows para baixar do site oficial, se você aceitar.
- **Gemini Live Translate**, serviço do Google usado com a sua chave e sob os [termos dele](https://ai.google.dev/gemini-api/terms). Este projeto não tem ligação com o Google.
- **Node.js** e **ffmpeg**, usados só por quem roda os testes ou refaz as imagens.

## Flite

Vale para a fala em inglês da demonstração, no arquivo `teste/ingles.wav` e no som de `docs/demo.mp4`.

```text
                  Language Technologies Institute
                     Carnegie Mellon University
                      Copyright (c) 1999-2017
                        All Rights Reserved.

  Permission is hereby granted, free of charge, to use and distribute
  this software and its documentation without restriction, including
  without limitation the rights to use, copy, modify, merge, publish,
  distribute, sublicense, and/or sell copies of this work, and to
  permit persons to whom this work is furnished to do so, subject to
  the following conditions:
   1. The code must retain the above copyright notice, this list of
      conditions and the following disclaimer.
   2. Any modifications must be clearly marked as such.
   3. Original authors' names are not deleted.
   4. The authors' names are not used to endorse or promote products
      derived from this software without specific prior written
      permission.

  CARNEGIE MELLON UNIVERSITY AND THE CONTRIBUTORS TO THIS WORK
  DISCLAIM ALL WARRANTIES WITH REGARD TO THIS SOFTWARE, INCLUDING
  ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS, IN NO EVENT
  SHALL CARNEGIE MELLON UNIVERSITY NOR THE CONTRIBUTORS BE LIABLE
  FOR ANY SPECIAL, INDIRECT OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
  WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN
  AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION,
  ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
  THIS SOFTWARE.
```
