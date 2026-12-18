# MusicByBruno 🎵

Bot de música para Discord desenvolvido em **TypeScript**, com **discord.js** e **discord-player**. Reproduz músicas, administra filas por servidor e oferece um painel interativo para controlar a sessão de voz.

## Funcionalidades

- **YouTube e YouTube Music** com busca por texto, links de vídeos e playlists.
- **Streaming SABR** com GoogleVideo 5 e renovação de tokens durante a reprodução.
- **Spotify com correspondência no YouTube** para faixas e playlists. O Spotify fornece os metadados e o áudio é obtido no YouTube.
- **SoundCloud** como fonte adicional de busca e reprodução.
- **Filas por servidor** com pausa, retomada, seleção de faixa, reprodução aleatória e limpeza.
- **Autoplay e repetição da faixa atual**.
- **Painel com botões e modais** para reprodução, volume e posição da música.
- **Autocomplete** para buscas e seleção de faixas da fila.
- **Letras** com Genius, Musixmatch e Lyrics.ovh, conforme disponibilidade e configuração.
- **Cache Spotify/YouTube** com limite de 500 entradas e expiração em 30 minutos.
- **Serviços de reprodução compartilhados** entre comandos e botões.

## Requisitos

- **Node.js 24**, preferencialmente `24.24.0`, versão fixada no projeto.
- **npm**, instalado com o Node.js.
- Um bot criado no [Discord Developer Portal](https://discord.com/developers/applications).
- Acesso à internet para Discord e os provedores de música.

O projeto inclui um executável local do Node nas dependências de desenvolvimento. Instale as dependências completas para desenvolver, compilar e testar. O pacote `ffmpeg-static` também faz parte da instalação e disponibiliza o FFmpeg para processamento de áudio nas plataformas suportadas.

## Instalação

Depois de clonar o repositório, execute na pasta do projeto.

```bash
npm ci
```

Crie um arquivo `.env` a partir de `.env.example` e preencha suas credenciais. Não envie o `.env` para o repositório.

### Variáveis de ambiente

| Variável | Uso |
| --- | --- |
| `BOT_TOKEN` | Token do bot do Discord. Obrigatório. |
| `GOOGLE_CSE_ID` | Identificador do mecanismo de pesquisa Google. Exigido pelo validador atual. |
| `GEMINI_API_KEY` | Chave Gemini. Exigida pelo validador atual. |
| `GOOGLE_API_KEY` | Chave da busca Google. Exigida pelo validador atual. |
| `SPOTIFY_CLIENT_ID` | Identificador da aplicação Spotify. |
| `SPOTIFY_CLIENT_SECRET` | Segredo da aplicação Spotify. |
| `SOUNDCLOUD_CLIENT_ID` | Identificador usado pelo extrator SoundCloud. |
| `GENIUS_API_KEY` | Chave opcional do provedor de letras Genius. |
| `MUSIXMATCH_API_KEY` | Chave opcional do provedor de letras Musixmatch. |
| `WEBHOOK_LOGS_URL` | Webhook opcional para erros. Deixe a variável ausente se não utilizar. |

As três variáveis Google/Gemini são obrigatórias na validação atual, mesmo quando você pretende usar apenas a reprodução de música. O fluxo atual do YouTube gera seus tokens de reprodução automaticamente.

### Discord

1. Crie a aplicação e o bot no Developer Portal e copie o token para `BOT_TOKEN`.
2. Ative **Server Members Intent** e **Message Content Intent**, solicitados pela configuração atual.
3. Convide o bot com os escopos `bot` e `applications.commands`.
4. Conceda acesso ao canal de texto, envio de mensagens, incorporação de links, conexão e fala no canal de voz.
5. Ajuste `commands.guilds` em `src/index.ts` com os IDs dos seus servidores. Remova essa opção para registrar os comandos globalmente.

O comando de região de voz também depende de **Gerenciar canais**. A disponibilidade de músicas depende do provedor, da região e de eventuais restrições do conteúdo.

## Execução

Desenvolvimento com TypeScript.

```bash
npm run dev
```

Reinício automático ao alterar arquivos.

```bash
npm run watch
```

Compilação e execução da versão JavaScript.

```bash
npm run build
npm start
```

Mantenha apenas uma instância usando o mesmo token durante os testes para evitar respostas concorrentes às interações.

## Comandos de música

Entre em um canal de voz antes de iniciar a reprodução.

| Comando | Função |
| --- | --- |
| `/music play` | Busca e reproduz faixa ou playlist. Opções `query`, `engine`, `volume` e `panel`. |
| `/music pause` | Pausa a faixa atual. |
| `/music resume` | Retoma a reprodução. |
| `/music stop` | Interrompe a sessão de reprodução. |
| `/music skip` | Pula uma ou mais faixas usando `amount`. |
| `/music queue` | Exibe a fila. |
| `/music select` | Seleciona uma faixa da fila por autocomplete. |
| `/music shuffle` | Embaralha as próximas faixas. |
| `/music clear` | Limpa as próximas faixas. |
| `/music volume` | Ajusta o volume usando `nivel`. |
| `/music repeat` | Ativa a repetição da faixa atual ou desliga a repetição. |
| `/music autoplay` | Ativa ou desativa músicas semelhantes ao fim da fila. |
| `/musicplayer` | Abre o painel com visibilidade privada ou pública. |
| `/lyrics` | Busca letras da faixa atual ou de uma consulta manual. |
| `/regiao` | Altera a região do canal de voz ou utiliza a seleção automática. |

Exemplos no Discord.

```text
/music play query: nome da música
/music play query: https://www.youtube.com/watch?v=ID_DO_VIDEO
/music play query: https://open.spotify.com/playlist/ID_DA_PLAYLIST
/music skip amount: 2
/music volume nivel: 80
/musicplayer visibility: public
/lyrics query: artista - música
```

O botão de pular ativa autoplay quando não há próximas faixas. O comando `/music skip` respeita o modo atual.

## Arquitetura

```text
src/
├── index.ts                  # Entrada da aplicação
├── music/
│   ├── player.ts             # Inicialização do player e extratores
│   ├── playback.ts           # Operações compartilhadas
│   └── play.ts               # Busca, fontes e inclusão de faixas
├── discord/
│   ├── base/                 # Registro de comandos e eventos
│   ├── commands/             # Comandos slash
│   ├── events/               # Eventos do Discord e do player
│   ├── responders/           # Interações de componentes
│   └── music/                # Opções, autocomplete, botões e modais
├── extractors/
│   ├── bridge/               # Correspondência Spotify/YouTube
│   ├── youtubeSmart/         # Busca, metadados e streaming
│   ├── YoutubeSmartExtractor.ts
│   └── HybridYoutubeBridge.ts
├── menus/                    # Embeds e componentes
├── auth/                     # Credenciais lidas do ambiente
├── settings/                 # Configuração e validação
├── functions/                # Funções auxiliares
└── types/                    # Tipos compartilhados

tests/                        # Testes de reprodução e inicialização
```

A inicialização espera os extratores carregarem antes do login no Discord. Comandos e botões usam serviços compartilhados. Os extratores concentram a integração com os provedores.

## Verificações

```bash
npm run check
npm test
```

`npm test` compila e verifica fila, pausa e retomada, respostas de botões, playlists, cache e ordem de inicialização. O login no Discord é simulado. Esses testes não substituem a validação do áudio em um canal de voz real.

## Dependências de reprodução

| Pacote | Versão declarada |
| --- | --- |
| `discord-player` | `7.2.0` |
| `@discord-player/extractor` | `7.2.0` |
| `discord-player-googlevideo` | `0.3.0` |
| `googlevideo` | `5.2.0` |
| `youtubei.js` | `18.3.0` |

O `package-lock.json` registra as versões resolvidas. Use `npm ci` para reproduzir a instalação. Mudanças nas APIs dos provedores podem exigir atualização dos extratores e novos testes de áudio.

## Licença e créditos

Distribuído sob a [licença MIT](LICENSE). A estrutura inicial deriva da base [Constatic](https://github.com/rinckodev/constatic), de rinckodev.
