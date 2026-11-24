# Roadmap — Ruff

Este documento organiza o estado atual e as próximas entregas planejadas para o **Ruff** — salas efêmeras e instantâneas sem necessidade de login — construídas com **React 19 + Cloudflare Workers + Hono + Durable Objects (`RoomDO` + SQLite)**.

---

## Estado Atual (Base já construída)

- **Salas efêmeras sem login (`MeetHomeView`, `GuestJoinView`, `NotFoundView`):** Criação e entrada instantânea por código ou link de convite, com modo de aprovação pelo host (`PendingJoinRequests` / `JoinRequestToasts`), remoção de membros (`REMOVE_MEMBER` / `KICKED`) e destruição automática da sala quando vazia.
- **Tempo real (`RoomDO` + SQLite):** WebSocket por sala com `INIT`, `NEW_MESSAGE`, `MESSAGE_EDITED`, `MESSAGES_DELETED` (em lote), `MESSAGE_PINNED`, `REACTION_UPDATED`, `USER_TYPING`, `USER_JOINED`/`USER_LEFT`, `USER_RENAMED`, paginação (`LOAD_OLDER` / `LOAD_UNTIL_MESSAGE`), mensagens de sistema (`SystemMessage`) e rate limiting por conexão.
- **Composer e Mensagens (`ChatComposer`, `MessageItem`):** Editor `contenteditable` com preview inline de formatação (`bold`, `italic`, `underline`, `strike`, `highlight`, `code`, `codeblock`), histórico de desfazer/refazer, emoji picker (`EmojiPickerPopover`), replies (`parent_id`), edição, pin, seleção múltipla e menu de contexto.
- **Imagens e Links:** Paste (`Ctrl+V`) de imagens com compressão (`imagePaste`), carrossel/lightbox (`ImageCarouselModal`) e unfurling assíncrono de URLs (`unfurl.ts` + `EmbedCard`).
- **Preferências e Feedback:** Temas claro/escuro (paleta Zinc + Sky), configurações flutuantes (`FloatingSettings`), alteração de nome ao vivo, chime sonoro de mensagens (`preferences.ts`) e badge dinâmico de não-lidas no favicon (`favicon.ts`).

---

## Milestone 1 — Mensagens de Áudio (Voice Notes)

Permitir gravar e enviar recados de voz diretamente no fluxo do chat.

- [ ] **Gravação no Composer (`ChatComposer.tsx`):** Botão de microfone com captura via `MediaRecorder`, indicador de duração ao vivo, opção de cancelar ou revisar antes de enviar.
- [ ] **Player inline (`MessageItem.tsx`):** Renderizar mensagens de áudio com play/pause, barra de progresso/waveform simples, duração total e velocidade de reprodução (`1x`, `1.5x`, `2x`).
- [ ] **Transporte e Storage (`RoomDO` / R2):** Definir limite de duração/tamanho, estender `ChatMessage` (`src/shared/types.ts`) para anexos de áudio e avaliar envio inline vs. bucket R2 (`ruff-assets`) para arquivos maiores.

---

## Milestone 2 — Chamadas de Áudio em Tempo Real (WebRTC)

Adicionar chamadas de voz dentro da sala aproveitando o WebSocket já existente no `RoomDO` para sinalização.

- [ ] **Sinalização no `RoomDO.ts` e `types.ts`:** Adicionar eventos WebSocket para entrar/sair da chamada (`CALL_JOIN`, `CALL_LEAVE`), estado de microfone (`CALL_MUTE`) e repasse de sinalização WebRTC (`RTC_OFFER`, `RTC_ANSWER`, `RTC_ICE_CANDIDATE`).
- [ ] **Cliente WebRTC (`useVoiceCall`):** Gerenciar `getUserMedia({ audio: true })`, conexões `RTCPeerConnection` (topologia P2P Mesh para salas pequenas) e reprodução dos streams remotos.
- [ ] **Controles na UI (`ChatHeader.tsx` / `RoomChatView.tsx` / `MembersPanel.tsx`):** Botão para entrar/sair da chamada, toggle de mudo, lista de participantes na call e indicador visual de quem está falando.
- [ ] **NAT Traversal e Escala:** Configurar servidores STUN públicos, suporte opcional a TURN (ex.: Cloudflare Calls / TURN) para redes restritas e avaliar SFU caso haja demanda para salas maiores.

---

## Milestone 3 — Compartilhamento de Tela (Screen Share)

Permitir que participantes compartilhem uma tela, janela ou aba durante uma chamada na sala.

- [ ] **Captura de tela (`getDisplayMedia`):** Integrar o stream de vídeo (e áudio da aba/sistema quando suportado pelo navegador) à sessão WebRTC existente, com tratamento de encerramento nativo pelo navegador.
- [ ] **Sinalização e Estado (`RoomDO` / `types.ts`):** Notificar a sala quando um participante inicia ou encerra o compartilhamento de tela.
- [ ] **Visualização na Sala (`RoomChatView.tsx`):** Exibir palco/painel recolhível ou destacado para a tela compartilhada com opção de tela cheia, mantendo o chat acessível ao lado ou abaixo.
- [ ] **Permissões do Host:** Permitir ao host encerrar o compartilhamento de outro participante ou restringir quem pode compartilhar quando necessário.

---

## Milestone 4 — Polimento, UX e Hardening

Melhorias contínuas de ergonomia, confiabilidade e desempenho em sessões longas.

- [ ] **Menções (`@nome`):** Autocomplete no `ChatComposer.tsx` usando os membros online na sala e destaque visual em `formatText.tsx`.
- [ ] **Notificações do navegador:** Suporte opt-in via Notification API quando a aba estiver em segundo plano.
- [ ] **Envio Otimista + Retry:** Exibir estado `sending` / `failed` com opção de reenvio caso o WebSocket oscile.
- [ ] **Virtualização do feed:** Windowing na lista de mensagens do `RoomChatView.tsx` para manter fluidez em históricos extensos com imagens e `EmbedCard`s.
- [ ] **Observabilidade:** Logs estruturados de erros de WebSocket/WebRTC no cliente e no `RoomDO`.
