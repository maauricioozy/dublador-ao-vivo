# Histórico de mudanças

## 3.1.0 (24/12/2026)

Ajustes feitos depois de medir o app ao vivo com o Gemini 4.

- A voz falha menos quando a internet oscila. Nas mesmas 13 sessões com o serviço do Google, os cortes por oscilação caíram de 13 para 3.
- A voz começa mais cedo na primeira fala e depois de um silêncio de 8 segundos ou mais: em cerca de 1,9 segundo, contra 2,4 antes.
- O fim da frase não some mais quando o app troca de conexão, quando a guia do vídeo é fechada nem quando o teto é atingido. Antes, o último segundo de fala podia ficar sem tradução.
- Mudar a voz duas vezes seguidas não come mais um pedaço da fala. O mesmo podia acontecer quando a internet caía logo depois de uma troca de conexão.
- A voz não estala mais quando a internet trava no meio de uma palavra e volta de uma vez.
- Se a internet cai e volta durante uma pausa longa, o play volta a dublar. Antes, o app podia encerrar dizendo que estava sem conexão.
- Com a internet caindo toda hora, o app continua enquanto a voz voltar. Antes, ele demorava cada vez mais para tentar de novo e encerrava aos 10 minutos.
- Quando a guia do vídeo é fechada logo depois de uma queda da internet, a última frase toca até o fim. Antes, ela podia perder mais de um segundo.
- Se o Google demora a responder no começo, a fala desses segundos fica guardada e entra na dublagem. Antes, ela se perdia.
- Se o programa local fecha e reabre no meio de uma dublagem, o gasto do mês continua certo e o aviso na tela some sozinho. Antes, parte do gasto podia ficar de fora ou entrar duas vezes.
- Depois de uma pausa de até 10 minutos, a dublagem volta sem esperar uma conexão nova.
- A página de custo e atraso mostra os tempos medidos: em uma conversa, a voz começa cerca de 2,4 segundos depois da fala e termina cerca de 5 segundos depois.
- O tipo de voz agora avisa que as vozes fixas começam mais tarde.
- Demonstração refeita com a voz do Gemini 4.

## 3.0.0 (23/12/2026)

Primeira versão pública. As anteriores foram de uso próprio.

- Dubla em português o som de uma guia do Chrome ou do Edge, com o Gemini Live Translate e a sua própria chave.
- Atraso, gasto da sessão e gasto do mês na tela, com um teto em dólar para cada um.
- Voz que imita quem fala, feminina fixa ou masculina fixa.
- Texto nos dois idiomas enquanto a conversa acontece.
- Para de enviar no silêncio e volta sozinho com a fala.
- Volta sozinho depois de queda de internet, de computador suspenso e do limite de uma hora por conexão.
- Chave cifrada no próprio computador, com troca e remoção pela tela.
- Página com o custo, a origem do atraso e a comparação com outros serviços.
