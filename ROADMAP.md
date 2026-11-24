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

## Milestone 1 — Mensagens de Áudio (Voice Notes) ✅

Gravação e envio de recados de voz efêmeros diretamente no fluxo do chat.

- [x] **Gravação no Composer (`ChatComposer.tsx` + `audioRecord.ts`):** Botão de microfone com captura via `MediaRecorder`, indicador de duração ao vivo, opção de descartar ou pré-visualizar antes de enviar.
- [x] **Player inline (`EmbedCard.tsx`):** Renderização de `VoiceNotePlayer` com waveform real decodificada via Web Audio API, animação de preenchimento em 60fps, botão 3D Play/Pause, duração e velocidade (`1x`, `1.5x`, `2x`).
- [x] **Transporte efêmero (`RoomDO.ts` / `types.ts`):** Envio via WebSocket dentro do payload de `SEND_MESSAGE` (`data:audio/...` até 450 KB / 90s) persistido apenas na tabela efêmera `messages.embeds_json` do `RoomDO` e apagado automaticamente quando a sala fecha.

---

## Milestone 2 — Compartilhamento de Tela Avulso (Screen Share)

Permitir que participantes compartilhem uma tela, janela ou aba **sem precisar iniciar uma chamada de áudio**.

- [ ] **Captura de tela (`getDisplayMedia`):** Captura de vídeo da tela/janela/aba (e áudio da aba/sistema quando disponível), totalmente independente do microfone, com tratamento de encerramento nativo pelo navegador (`track.onended`).
- [ ] **Sinalização WebRTC (`RoomDO.ts` / `types.ts`):** Eventos `SCREEN_SHARE_START`, `SCREEN_SHARE_STOP` e repasse ponto-a-ponto (`RTC_OFFER`, `RTC_ANSWER`, `RTC_ICE_CANDIDATE`) para que outros membros assistam em modo somente leitura (espectador).
- [ ] **Controles e Palco na Sala (`ChatHeader.tsx` / `RoomChatView.tsx`):** Botão de compartilhar/parar tela no header e palco recolhível/em tela cheia acima ou ao lado do chat.
- [ ] **Permissões do Host:** Permitir ao host encerrar o compartilhamento ativo na sala quando necessário.

---

## Milestone 3 — Chamadas de Áudio em Tempo Real (WebRTC)

Adicionar chamadas de voz dentro da sala aproveitando a mesma infraestrutura de sinalização WebRTC no `RoomDO`.

- [ ] **Sinalização no `RoomDO.ts` e `types.ts`:** Adicionar eventos WebSocket para entrar/sair da chamada (`CALL_JOIN`, `CALL_LEAVE`) e estado de microfone (`CALL_MUTE`).
- [ ] **Cliente WebRTC (`useVoiceCall`):** Gerenciar `getUserMedia({ audio: true })`, conexões `RTCPeerConnection` (topologia P2P Mesh para salas pequenas) e reprodução dos streams remotos, com suporte a coexistir com o compartilhamento de tela.
- [ ] **Controles na UI (`ChatHeader.tsx` / `RoomChatView.tsx` / `MembersPanel.tsx`):** Botão para entrar/sair da chamada, toggle de mudo, lista de participantes na call e indicador visual de quem está falando.
- [ ] **NAT Traversal e Escala:** Configurar servidores STUN públicos, suporte opcional a TURN (ex.: Cloudflare Calls / TURN) para redes restritas e avaliar SFU caso haja demanda para salas maiores.

---

## Milestone 4 — Polimento, UX e Hardening

Melhorias contínuas de ergonomia, confiabilidade e desempenho em sessões longas.

- [ ] **Menções (`@nome`):** Autocomplete no `ChatComposer.tsx` usando os membros online na sala e destaque visual em `formatText.tsx`.
- [ ] **Notificações do navegador:** Suporte opt-in via Notification API quando a aba estiver em segundo plano.
- [ ] **Envio Otimista + Retry:** Exibir estado `sending` / `failed` com opção de reenvio caso o WebSocket oscile.
- [ ] **Virtualização do feed:** Windowing na lista de mensagens do `RoomChatView.tsx` para manter fluidez em históricos extensos com imagens e `EmbedCard`s.
- [ ] **Observabilidade:** Logs estruturados de erros de WebSocket/WebRTC no cliente e no `RoomDO`.
