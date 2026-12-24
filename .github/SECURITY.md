# Segurança

Encontrou uma falha? Conte em particular: na página do projeto, abra **Security** e clique em [**Report a vulnerability**](https://github.com/maauricioozy/dublador-ao-vivo/security/advisories/new). Só o autor lê. Informe a versão, o que dá para fazer com a falha e como repetir.

Não coloque a sua chave do Gemini no relato, e não abra uma issue pública sobre o assunto antes da correção. Se a chave vazou, apague-a primeiro no [Google AI Studio](https://aistudio.google.com/apikey).

## O que o app já faz

- Atende só o próprio computador e recusa pedidos de outros sites abertos no navegador.
- Guarda a chave cifrada com a sua conta do Windows. O arquivo copiado para outro computador não abre.
- Entrega à página uma credencial temporária, que serve para uma conexão e vence junto com o teto. A chave nunca chega à página.
- A página só carrega arquivos do próprio app e só conversa com ele e com o Google.
- Não grava o som nem o texto.

## O que ele não faz

- Não protege a chave de outro programa que rode na sua conta do Windows. Quem já está dentro dela pode pedir ao Windows para abrir o arquivo.
- Os tetos são contados neste computador. Para uma segunda trava, defina também um limite em [Gastos no AI Studio](https://aistudio.google.com/spend).

A versão mais recente é a que recebe correções.
