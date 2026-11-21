# Changelog

Todas as mudanças notáveis do **Ruff** serão documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/), e este projeto adere ao [Semantic Versioning](https://semver.org/lang/pt-BR/).

## [Unreleased]

- Planejamento da **v1** documentado em [ROADMAP.md](./ROADMAP.md).

## [0.1.0] - Base Inicial (MVP Funcional)

Versão inicial do **Ruff**, aplicação de mensageria em tempo real construída com React 19, Tailwind CSS v4, Motion, Cloudflare Workers, Hono, D1 e Durable Objects (`RoomDO` com SQLite).

### Adicionado

#### Infraestrutura & Backend (`src/worker`)
- **Roteamento e API REST (`Hono`):** Endpoints para autenticação (`routes/auth.ts`), amizades (`routes/friends.ts`), salas/DMs (`routes/rooms.ts`) e middleware de autenticação (`middleware/auth.ts`).
- **Persistência D1 (`schema.sql`):** Tabelas `users`, `friendships` (pares canônicos com status `pending`, `accepted`, `blocked`), `rooms` (suporte base a `private_room`, `dm`, `group`, `company_channel` e `workspace_id`) e `room_members` (`owner`, `admin`, `member`).
- **Tempo real com Durable Objects (`RoomDO.ts`):**
  - Storage SQLite por sala (`messages` e `reactions`) com migração segura de colunas (`pinned_at`, `forwarded_from`, `embeds_json`).
  - Keepalive zero-compute (`ping` -> `pong` via `setWebSocketAutoResponse`).
  - Eventos WebSocket completos: `INIT`, `NEW_MESSAGE`, `MESSAGE_EDITED`, `MESSAGES_DELETED`, `MESSAGE_PINNED`, `REACTION_UPDATED`, `MESSAGE_EMBEDS_UPDATED`, `USER_JOINED`, `USER_LEFT`, `USER_TYPING`, `OLDER_MESSAGES` e `SEARCH_RESULTS`.
  - Endpoint HTTP interno `/forward` para encaminhamento de mensagens entre salas.
- **Unfurling assíncrono de URLs (`lib/unfurl.ts`):** Extração de metadados OpenGraph, detecção de mídia direta (`image`, `video`, `audio`) e embeds em `iframe` para provedores como YouTube, Twitter, Spotify, Deezer, Vimeo, Twitch, Loom, SoundCloud, Apple Music, TikTok, Instagram, Figma e CodePen.

#### Chat & Experiência em Tempo Real (`src/client/components/chat`)
- **Feed de mensagens (`RoomChatView.tsx`, `MessageItem.tsx`):**
  - Agrupamento de cards de mensagens por minuto e separadores de data (`DateSeparator.tsx`).
  - Scroll inteligente com botão de retorno ao final e contador local de não-lidas enquanto navega no histórico.
  - Paginação incremental de mensagens antigas (`LOAD_OLDER`) e salto direto para mensagens (`LOAD_UNTIL_MESSAGE`).
  - Replies com preview (`ReplyPreview`), edição de mensagens, fixação (`PinnedMessageBanner.tsx`), encaminhamento (`ForwardMessagesModal`), reações com agrupamento e exclusão em lote (`SelectionActionBar.tsx`, `MessageContextMenu.tsx`).
  - Indicador de digitação (`TypingIndicator.tsx`) e painel de membros online (`MembersPanel.tsx`).
- **Composer (`ChatComposer.tsx` & `formatText.tsx`):**
  - Composer compacto com expansão automática e barra de formatação (`bold`, `italic`, `underline`, `strike`, `highlight`, `code`, `codeblock`).
  - Preview de formatação inline ao vivo durante a digitação.
- **Embeds & Exportação:**
  - `EmbedCard.tsx` para renderização de links OpenGraph, imagens, áudio/vídeo e players incorporados.
  - `ExportImageModal.tsx` para exportar mensagens como imagem (`html-to-image`).
- **Busca:** `SearchMessagesModal.tsx` integrada ao WebSocket do `RoomDO`.

#### Interface, Navegação e Temas (`src/client`)
- **Temas (`lib/theme.ts`):** Suporte a temas **Nordic Slate Light** e **Midnight Sapphire Dark**, inicializados antes da renderização do root.
- **Sidebar colapsável (`Sidebar.tsx`):** Sidebar flutuante com gradiente primário cobalto, botão de expansão no cabeçalho e atalho de teclado `Ctrl+\`.
- **Fluxos Sociais e Conta:** `LoginView.tsx`, `OnboardingView.tsx`, `FriendsView.tsx`, `Modals.tsx` (convite de membros e encaminhamento) e componentes base (`Avatar.tsx`, `ModalShell.tsx`, `Toast.tsx`).

### Ajustes e Correções
- **Vite Dev Proxy:** Supressão de erros benignos de socket (`ECONNABORTED`/`ECONNRESET`) no proxy WebSocket em desenvolvimento.
- **Design System & Contraste:** Refinamento contínuo de tokens de superfície, bordas e contraste entre temas claro/escuro em todos os modais, views de autenticação, amizades e componentes do chat.
