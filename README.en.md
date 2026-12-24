<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/cover-dark.png">
    <img src="docs/cover-light.png" alt="Dublador ao Vivo. The video speaks English. You hear Portuguese.">
  </picture>
</p>

Hear in Portuguese whatever is playing in a Chrome or Edge tab. It is for people who want to follow a class, a talk or a live stream in another language while it happens, with the voice 2 to 6 seconds behind the speaker.

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-0f7b6c?style=flat-square" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Windows%2011-141416?style=flat-square" alt="Windows 11">
  <a href="https://github.com/maauricioozy/dublador-ao-vivo/releases/latest"><img src="https://img.shields.io/github/v/release/maauricioozy/dublador-ao-vivo?style=flat-square&label=version&color=0f7b6c" alt="Latest version"></a>
  <a href="https://github.com/maauricioozy/dublador-ao-vivo/actions/workflows/testes.yml"><img src="https://img.shields.io/github/actions/workflow/status/maauricioozy/dublador-ao-vivo/testes.yml?branch=main&style=flat-square&label=tests&color=0f7b6c" alt="Test status"></a>
</p>

**[Download](https://github.com/maauricioozy/dublador-ao-vivo/releases/latest/download/dublador-ao-vivo.zip)** · **[Install](#install)** · **[How to use](#how-to-use)** · **[Português](README.md)**

<p align="center">
  <img src="docs/demo.gif" alt="A video in English starts playing. Two seconds later the voice in Portuguese comes in, and the text shows up in both languages.">
</p>

<p align="center"><a href="https://cdn.jsdelivr.net/gh/maauricioozy/dublador-ao-vivo@main/docs/demo.mp4">Listen to the same demo, with sound</a></p>

<p align="center"><sub>The screen, the translation and the timing come from the app, with a real Gemini session recorded and played back. Live, the voice started 1.8 to 2.6 seconds after the speech. The English video and the frame with the tabs were made for the demo.</sub></p>

> [!IMPORTANT]
> The app is free, the translation is not. It runs on your own key for Gemini, the Google service that translates, and costs about US$ 2.21 per hour of speech. [See the numbers](#shows-the-cost-and-stops-at-the-limit).

> [!NOTE]
> The screens are in Brazilian Portuguese, and so is the dubbed voice. This page explains every button in English.

## What it does

### Dubs while the video plays

The Portuguese voice takes the place of the original sound, and the text shows up in both languages. You choose between a voice that imitates the speaker, a female one and a male one, and you can keep a little of the video's sound in the background.

![Dublador while dubbing, with the delay, the cost of the session and of the month, the volumes, and the Portuguese text next to the English original.](docs/telas/dublando.png)

### Shows the cost and stops at the limit

The cost of the session and of the month stays on the screen the whole time, and the dubbing stops by itself at the amount you choose. The app comes with a limit of US$ 1 per session and US$ 10 per month.

![Notice that the monthly limit was reached, with the cost of the session, the cost of the month and the two limits.](docs/telas/teto.png)

| Dubbed speech | 10 min | 30 min | 1 hour | 2 hours |
|---|---|---|---|---|
| Estimated cost | US$ 0.37 | US$ 1.10 | US$ 2.21 | US$ 4.42 |

<sub>Based on [Google's price list](https://ai.google.dev/gemini-api/docs/pricing) on December 23, 2026.</sub>

### Does not pay for silence

After 8 seconds without sound, it stops sending, and the cost stops too. The dubbing comes back by itself when someone speaks again.

![Waiting screen, saying that the video is silent and nothing is being spent.](docs/telas/espera.png)

### Comes back by itself when the internet drops

The last few seconds of speech are kept and go into the translation when the connection returns. If any of it is lost, the screen says how many seconds.

![Reconnecting screen, saying that the last seconds of speech are safe.](docs/telas/reconectando.png)

### Keeps the key on your computer only

The key is the code that links the app to your Google account. Windows encrypts it, and not even the page in the browser gets to see it: each connection uses its own pass, which works only once.

![First-time screen, with the field to paste the Gemini key and the link to create one.](docs/telas/chave.png)

### Explains the cost and the delay

A page inside the app shows where the delay comes from and compares five voice translation services, with prices and sources. The comparison test is Google's own.

![Cost and delay page, with the 2.4 seconds until the voice starts broken down and the table of the five services.](docs/telas/custo.png)

## Install

You need Windows 11, Chrome or Edge, and a Google account to create a key for Gemini, the service that translates. You do not need an administrator password.

1. Download [dublador-ao-vivo.zip](https://github.com/maauricioozy/dublador-ao-vivo/releases/latest/download/dublador-ao-vivo.zip).
2. Right-click the file, open **Properties**, tick **Unblock** and click **OK**. Windows tends to stop programs that come from the internet without a paid digital signature, and this step tells it that you trust the file.
3. Right-click it again, choose **Extract All** and open the folder that appears.
4. Double-click **ABRIR-DUBLADOR** (open Dublador). Its screen opens in your browser.
5. The first time, click **Criar a chave no Google AI Studio** (create the key in Google AI Studio), copy the key, paste it on the screen and click **Guardar a chave** (save the key).

> [!NOTE]
> Dublador is written in Python, a free language. If it is missing, the shortcut tells you and asks whether it may install it: type `S` for yes or `N` for no. Without your yes, it only shows where to download it.

### Update and uninstall

- **Update:** click **Fechar aplicativo** (close the app), download the new version and repeat steps 1 to 4. The key, the settings and the cost of the month stay.
- **Uninstall:** under **Chave do Gemini** (Gemini key), click **Apagar deste computador** (delete from this computer). Then click **Fechar aplicativo** and delete the Dublador folder. To leave nothing behind, also delete the `.dublador-ao-vivo` folder, inside your user folder.

## How to use

1. Open the video in a browser tab.
2. In Dublador, click **Começar a dublar** (start dubbing), pick the tab with the video and leave **Also share tab audio** on.
3. The browser takes you to the video. Press play.

![Screen ready to start, with the Começar a dublar button, the two limits, the volumes and the type of voice.](docs/telas/parado.png)

| You want to | Do this |
|---|---|
| Stop | **Parar dublagem** (stop dubbing). Closing the tab with the video also stops it |
| Hear a little of the video's sound | Turn up **Som original** (original sound) |
| Change the voice | **Tipo de voz** (type of voice). It also works in the middle of the dubbing |
| Change the spending limit | **Parar em** (stop at) for the session, and **Teto do mês** (monthly limit) |
| Check gaps and drops | **Som e conexão** (sound and connection), at the bottom of the screen |
| Replace or delete the key | **Chave do Gemini** (Gemini key), at the bottom of the screen |
| Close everything | **Fechar aplicativo** (close the app) |

The Dublador tab has to stay open, but it can sit behind the others. If you close only that tab, the dubbing stops, and the program keeps waiting at no cost.

## Privacy

- The sound of the tab you pick goes from your browser straight to Google, which sends back the voice and the text. There is no server from this project in the way, no sign-up and no statistics.
- The browser asks for your permission every time you start, and only the tab you pick is heard.
- Dublador records neither the sound nor the text. The text leaves the screen when you start another dubbing or close the tab.
- The key, the settings and the cost live in the `.dublador-ao-vivo` folder, inside your user folder. The key is encrypted: copied to another computer, the file does not open.
- With billing turned on, Google states that it does not use the content to improve its products and keeps it for a limited time, to detect abuse. With billing off, it does use it and may show excerpts to reviewers. Do not use a key like that for confidential conversations. All of this is in the [terms of service](https://ai.google.dev/gemini-api/terms).
- If other people are talking in the tab, tell them that the sound goes through a translator.

## Limits

What it does not do:

- It does not remove the delay. The voice starts about 2 seconds after the speaker and, in continuous speech, ends 4 to 6 seconds later. Almost all of that belongs to the service, which needs to hear part of the sentence before translating.
- The fixed voices, female and male, start about 1.5 seconds later than the one that imitates the speaker.
- When two people are talking, the translation follows both, but the Portuguese voice does not change from one to the other.
- It only dubs into Brazilian Portuguese.
- It does not tell music from speech. Music with nobody talking counts as sound and is charged.
- When the internet drops, it keeps 6 seconds of speech. Anything beyond that is lost, and the text may repeat a passage when it comes back.
- The cost on the screen is an estimate, which came out 2% above the usage reported by Google in 13 test sessions. The official bill is Google's. As a second safety catch, set a monthly limit under [Spend in AI Studio](https://aistudio.google.com/spend).
- Copy-protected video may come without sound.
- Google asks for users to be 18 or older and for professional or business use. In the European Union, Switzerland and the United Kingdom, it requires billing to be turned on.

What was not tested:

- The tests with the Google service used synthetic voices in English, in clips of up to 20 seconds. Spontaneous speech, accents and slang were not tested.
- Fast speech, soft background music and two people taking turns were tested once each. Loud music and people talking at the same time were not.
- Google advertises more than 70 input languages. Only English was tested.
- The tests used Edge on Windows 11. Chrome has the same engine but was not tested, and neither was the window where you pick the tab. Windows 10, Mac and Linux were not tested either.
- Subscription services, video calls and a key without billing were not tested.
- A computer going to sleep in the middle of the dubbing was only tested in simulation.
- Installing Python through the shortcut was not tested on a brand-new computer.

## Common questions

<details>
<summary><b>Do I need to know how to code?</b></summary>

No. You download, extract, double-click and paste the key.
</details>

<details>
<summary><b>Why do I need a key?</b></summary>

The translation is done by a Google service, and each person uses their own account. With your own key, only you see your usage and decide how much to spend.
</details>

<details>
<summary><b>Can I use it without paying?</b></summary>

Yes, with limited usage. While billing is off in your account, Google does not charge. In return, it uses the content to improve its products and may show excerpts to reviewers. The screen shows the cost anyway, because the app does not know which plan you have.
</details>

<details>
<summary><b>Windows did not let me open the shortcut.</b></summary>

Step 2 was skipped. Delete the extracted folder, go back to the ZIP file, tick **Unblock** in **Properties** and extract it again.
</details>

<details>
<summary><b>I picked the tab and there was no sound.</b></summary>

In the window where you pick the tab, leave **Also share tab audio** on. Also check that the video is not muted.
</details>

<details>
<summary><b>Can the delay be shorter?</b></summary>

Hardly. Of the 2.4 seconds until the voice starts, 2.2 belong to the service. Dublador adds 0.2 to capture the sound, keep some slack against internet hiccups and play it. The **Custo e atraso** (cost and delay) link, at the bottom of the screen, shows the breakdown.
</details>

<details>
<summary><b>Does it work in video calls?</b></summary>

It hears any tab with sound, but calls were not tested. Only what you hear is translated. Your own voice reaches the other people as usual.
</details>

<details>
<summary><b>Something went wrong. What should I send?</b></summary>

[Report the problem](https://github.com/maauricioozy/dublador-ao-vivo/issues/new/choose) with the numbers under **Som e conexão** (sound and connection), at the bottom of the screen. You can write in English. Never send your key.
</details>

## For developers

Python 3.11 to 3.14 and plain JavaScript, with no libraries and no build step.

```text
ABRIR-DUBLADOR.cmd   finds Python and opens the app
abrir.py             goes back to the open window, or starts the server and calls the browser
servidor.py          local server: temporary credentials, cost and limits
chave.py             saves, reads and deletes the key
web/                 the screen, the sound capture, the connection to Google and the player
teste/               the tests, the fake service and the script that makes the images
docs/                the images on this page and the third-party licenses
```

The sound goes from the browser straight to Google, in 100 ms blocks, with a single-use credential issued by the local server. Google limits each connection to one hour, so the app opens the next one ahead of time and switches during a pause in the speech.

The service translates in 1-second steps, counted from the start of the connection, and only begins a step when the next bit of sound arrives. That explains two choices in `web/sessao.js`. Speech that follows a silence goes to a fresh connection that was already open, so the voice comes out sooner. A connection that has finished listening keeps receiving silence until it stops talking, so the end of the sentence is not lost.

### Run from source

```powershell
git clone https://github.com/maauricioozy/dublador-ao-vivo
cd dublador-ao-vivo
python teste/simulador.py
```

The simulator is the real app connected to a fake service that replays a real session. It needs no key and costs nothing. To use your own key, run `python abrir.py`. The `DUBLADOR_DADOS` variable changes the folder for the key, the settings and the cost.

### Tests

```powershell
python teste/testar_servidor.py
node --test teste/sessao.test.mjs teste/sessao-longa.test.mjs teste/tocador.test.mjs
python teste/abrir_do_zero.py
node --test teste/no-navegador.mjs
```

The `.mjs` files need Node and were run on version 26, without installing any package.

The first one covers the key, the credentials, the limits, the cost and the protection against other sites. The second simulates drops, connection switches, silence, eight hours in a row and 120 random conversations, and measures delay, gaps and clicks. The third opens and closes the app under a made-up user. The fourth dubs in a browser without a window and causes the failures on purpose. None of them costs anything or shows up on your screen, and the first three run on GitHub at every change.

The GIF, the video and the photos show the real app connected to the simulator, and `node teste/gravar_demonstracao.mjs` makes all of them again. The frame with the tabs is drawn by the script. The English speech is synthetic, and the Portuguese voice came from a real Gemini session.

Want to improve something? Start with [CONTRIBUTING.md](.github/CONTRIBUTING.md). Found a security problem? See [SECURITY.md](.github/SECURITY.md).

## License and credits

Open source under the [MIT license](LICENSE): use it, change it and share it, keeping the copyright notice. The typefaces are Hanken Grotesk and B612, and the English speech in the demo uses a free voice from Flite. Authors, links and full licenses are in [LICENCAS-DE-TERCEIROS.md](docs/LICENCAS-DE-TERCEIROS.md). This project is not affiliated with Google.

Made by Maurício Ribeiro.

<!-- outros-projetos -->
## Other projects

All free and open source. The apps speak Portuguese.

<table>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/caneta-de-tela"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/caneta-de-tela/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/caneta-de-tela/main/docs/cover-light.png" alt="Caneta de tela: Draw, explain and copy anything on your screen."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/voz-local"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/voz-local/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/voz-local/main/docs/cover-light.png" alt="Voz Local: Speak. The text shows up where your cursor is."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/limites-das-ias"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/limites-das-ias/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/limites-das-ias/main/docs/cover-light.png" alt="Limites das IAs: How much is left on Claude, Codex and Antigravity."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/pagina-inteira"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/pagina-inteira/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/pagina-inteira/main/docs/cover-light.png" alt="Página Inteira: The whole page in one single image."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/vigia-de-sites"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/vigia-de-sites/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/vigia-de-sites/main/docs/cover-light.png" alt="Vigia de Sites: Site down? You find out before your customers."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/kanban-atividades"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/kanban-atividades/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/kanban-atividades/main/docs/cover-light.png" alt="Kanban de atividades: Everything you need to do, on one single board."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/invictus-prospect-template"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/invictus-prospect-template/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/invictus-prospect-template/main/docs/cover-light.png" alt="Prospecção B2B (Invictus): A list of local businesses, ready to call."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/negativacao-ia"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/negativacao-ia/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/negativacao-ia/main/docs/cover-light.png" alt="Negativação IA: Wasteful search terms leave your ads with your ok."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/agent-skills-ptbr"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/agent-skills-ptbr/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/agent-skills-ptbr/main/docs/cover-light.png" alt="Skills em português: Ready-made methods that help your agent work better."></picture></a></td>
</tr>
</table>
<!-- fim-outros-projetos -->
