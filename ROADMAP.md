# Roadmap — Ruff v1

Este documento organiza as entregas planejadas para fechar a **v1** do Ruff com foco na experiência de chat em tempo real, confiabilidade e polimento de UX, aproveitando a arquitetura atual (React 19 + Cloudflare Workers + D1 + Durable Objects + R2).

---

## Estado Atual (Base já construída)

- **Tempo real (`RoomDO` + SQLite):** WebSocket por sala com `INIT`, `NEW_MESSAGE`, `EDIT_MESSAGE`, `MESSAGES_DELETED` (em lote), `MESSAGE_PINNED`, `REACTION_UPDATED`, `USER_TYPING`, `USER_JOINED`/`USER_LEFT`, paginação (`LOAD_OLDER` / `LOAD_UNTIL_MESSAGE`), busca (`SEARCH_MESSAGES`) e forward.
- **Composer e Mensagens:** Formatação rica com preview inline (`bold`, `italic`, `underline`, `strike`, `highlight`, `code`, `codeblock`), replies (`parent_id`), edição, pin, forward, seleção múltipla, menu de contexto e exportação de mensagem como imagem.
- **Mídia e Links:** Unfurling de URLs no worker (`unfurl.ts`) com `EmbedCard` para múltiplos provedores.
- **Navegação e Social:** Autenticação, onboarding, amizades (`FriendsView`), DMs, salas privadas e sidebar colapsável (`Ctrl+\`).

---

## Milestone 1 — Core Chat v1 (Essenciais)

Funcionalidades esperadas no uso diário de qualquer chat moderno.

### 1.1 Anexos e Upload de Mídia (R2)
- [ ] Habilitar binding `BUCKET` (`ruff-assets`) no `wrangler.jsonc` e tipar em `src/worker/env.ts`.
- [ ] Criar rotas de upload/serviço de mídia com validação de tipo, tamanho máximo e controle de acesso por sala.
- [ ] Suportar **paste (`Ctrl+V`)** de imagens, **drag-and-drop** e seletor de arquivo no `ChatComposer.tsx`.
- [ ] Exibir preview de anexos pendentes no composer e **lightbox** para visualização de imagens no feed.
- [ ] Estender `ChatMessage` (`src/shared/types.ts`) e tabela `messages` no `RoomDO` para persistir metadados de anexos.

### 1.2 Estado de Leitura e Não-Lidas
- [ ] Persistir marcador de leitura (`last_read_at` / `last_read_message_id`) por usuário e sala (D1 ou `RoomDO`).
- [ ] Exibir badge/contador de mensagens não lidas na `Sidebar.tsx` (com destaque para DMs e menções).
- [ ] Renderizar divisor visual de **"Novas mensagens"** dentro do `RoomChatView.tsx` ao abrir uma sala com pendências.
- [ ] Sincronizar estado de leitura ao chegar ao fim do scroll (`isNearBottomRef`).

### 1.3 Menções (`@username`)
- [ ] Adicionar popover de autocomplete ao digitar `@` no `ChatComposer.tsx`, usando membros da sala.
- [ ] Renderizar menções com destaque visual no `formatText.tsx` (diferenciando menção ao usuário atual).
- [ ] Flaggear menções na entrega de mensagens para priorizar notificações.

### 1.4 Notificações (In-App e Browser)
- [ ] Atualizar título da aba com contador de não-lidas (`(N) Ruff`) quando a janela estiver em segundo plano.
- [ ] Integrar Notification API do navegador (opt-in nas preferências) para DMs e `@menções`.
- [ ] Adicionar feedback sonoro sutil (com opção de silenciar).

---

## Milestone 2 — Polimento de UX no Chat (Quick Wins)

Melhorias de fluidez e ergonomia na interação diária.

- [ ] **Rascunhos por sala:** Persistir o texto digitado no `ChatComposer.tsx` por `roomId` (`localStorage`/memória) em vez de limpar ao trocar de sala.
- [ ] **Envio Otimista + Retry:** Mostrar mensagem imediatamente com estado `sending` / `failed` e botão de reenvio caso o WebSocket oscile.
- [ ] **Reação rápida & Emoji Picker:**
  - [ ] Barra rápida de reações no hover da mensagem (`MessageItem.tsx`).
  - [ ] Seletor de emojis e autocomplete por `:shortcode:` no `ChatComposer.tsx`.
- [ ] **Atalhos de teclado:**
  - [ ] `Seta para cima` no composer vazio para editar a própria última mensagem.
  - [ ] `Esc` para cancelar reply, edição ou modo de seleção (`selectMode`).
  - [ ] `Ctrl/Cmd + K` (Quick Switcher) para navegar rapidamente entre salas e DMs.

---

## Milestone 3 — Hardening, Performance e Escala

Garantir estabilidade e responsividade com salas longas e uso contínuo.

- [ ] **Virtualização do feed:** Adotar windowing/virtualização na lista de mensagens do `RoomChatView.tsx` para manter 60fps em históricos grandes com `EmbedCard`s.
- [ ] **Rate Limiting no `RoomDO`:** Limitar rajadas de `SEND_MESSAGE` e `TYPING` por conexão WebSocket e reforçar validação de payloads.
- [ ] **Presença Global:** Expor status online/ausente cross-room para alimentar `Sidebar.tsx` e `FriendsView.tsx` além do escopo individual de cada `RoomDO`.
- [ ] **Observabilidade básica:** Logs estruturados de erros de WebSocket/DO e métricas simples de reconexão no cliente (`useRoomSocket.ts`).

---

## Fora do Escopo da v1 (Backlog v1.1 / v2)

Itens já previstos na arquitetura ou desejáveis no futuro, mas que não devem travar o lançamento da v1:

- **Workspaces e `company_channel`:** Estrutura já preparada no `schema.sql` (`workspace_id`, `rooms.type`).
- **Threads em painel lateral:** Coberto na v1 pelo fluxo de replies (`parent_id` + `ReplyPreview`).
- **Mensagens de voz e chamadas (WebRTC):** Requer pipeline dedicado de áudio/mídia e sinalização.
- **Bots / Webhooks de sala:** Integrações externas por canal.
