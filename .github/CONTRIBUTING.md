# Como contribuir

Toda ajuda vale: contar o que não funcionou, sugerir uma ideia, corrigir um texto ou escrever código.

## Contar um problema ou dar uma ideia

Abra uma [issue](https://github.com/maauricioozy/dublador-ao-vivo/issues/new/choose) e escolha o formulário. Escreva com as suas palavras. Um print ajuda, desde que você cubra nomes e dados pessoais. Nunca cole a sua chave do Gemini. Falha de segurança tem um caminho próprio, em [SECURITY.md](SECURITY.md).

## Mudar o código

1. Faça um fork e crie um ramo.
2. Abra o simulador com `python teste/simulador.py`. É o app de verdade com um serviço de mentira: não precisa de chave, de internet nem de dinheiro.
3. Rode os testes sem navegador. Os `.mjs` pedem o Node, e aqui foi usado o 26:

   ```powershell
   python teste/testar_servidor.py
   node --test teste/sessao.test.mjs teste/sessao-longa.test.mjs teste/tocador.test.mjs
   ```

4. Se a mudança mexe na tela, na captura ou na conexão, rode também `node --test teste/no-navegador.mjs`. Ele usa o Edge ou o Chrome sem abrir janela.
5. Se mexe no jeito de abrir o app, rode `python teste/abrir_do_zero.py`.
6. Abra o pull request contando o que muda para quem usa.

Para o Dublador continuar simples:

- Nenhuma biblioteca: Python e JavaScript puros, sem etapa de build. Quem baixa só precisa do Python.
- A chave não vai para a página, para mensagens de erro nem para registros.
- Todo gasto passa pelos tetos, inclusive o da última frase.
- Mudança no tocador ou na conexão vem com o número de antes e o de depois. Os testes medem atraso, cortes e fala perdida.
- As cores ficam no começo de `web/estilo.css`. Use as variáveis de lá.

Ao participar, você concorda com o [código de conduta](CODE_OF_CONDUCT.md).
