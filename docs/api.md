# Ruff API Documentation

Documentação técnica da API HTTP e do protocolo WebSocket do **Ruff** (Cloudflare Workers + Hono + Durable Objects).

---

## 1. Visão Geral

- **Base URL (produção):** mesma origem do app web (`https://<seu-dominio>`).
- **Rotas HTTP:** prefixo `/api/*`
- **WebSocket:** `/ws/rooms/:roomId`
- **Persistência efêmera:** cada sala roda em uma instância isolada de `RoomDO` (Durable Object com SQLite). Quando todos os participantes desconectam, um alarme apaga mensagens, reações, solicitações e metadados após **30 minutos** (`EPHEMERAL_GRACE_MS`).

---

## 2. Autenticação e Sessão

O Ruff usa sessões efêmeras de convidado baseadas em **JWT (`HS256`, expiração de 24h)** armazenado no cookie `ruff_guest`:

- `HttpOnly: true`
- `SameSite: Lax`
- `Secure: true` (em HTTPS)
- `Path: /`

Payload do JWT:
```json
{
  "sub": "guest_<uuid>",
  "displayName": "Carlos",
  "roomIds": ["ABCD1234"],
  "isGuest": true,
  "exp": 1795830000
}
```

> **Nota para clientes nativos (ex.: Flutter):** atualmente a API lê o JWT exclusivamente do cookie `ruff_guest` e o gateway WebSocket exige o header `Origin` correspondente ao servidor.

---

## 3. Rate Limiting

### Rotas HTTP (por IP via `CF-Connecting-IP` / `X-Forwarded-For`)
Quando excedido, retorna `429 Too Many Requests` com header `Retry-After` e corpo `{ "error": "Too many requests. Please wait a moment." }`.

| Endpoint | Capacidade (burst) | Recarga |
|---|---|---|
| `POST /api/rooms/instant` | 5 req | 5 req/min |
| `GET /api/rooms/invite/:inviteCode` | 20 req | 20 req/min |
| `POST /api/rooms/join/:inviteCode/guest` | 10 req | 10 req/min |
| `GET /api/rooms/join/:inviteCode/status` | 45 req | 45 req/min |
| `PATCH /api/auth/guest/profile` | 10 req | 10 req/min |
| `POST /api/auth/guest/logout` | 10 req | 10 req/min |

### WebSocket (`RoomDO`, por `userId`)
| Categoria | Capacidade | Recarga | Eventos |
|---|---|---|---|
| `message` | 15 | 1.5/s | `SEND_MESSAGE` |
| `reaction` | 15 | 1.5/s | `ADD_REACTION`, `REMOVE_REACTION` |
| `search` | 5 | 0.5/s | `SEARCH_MESSAGES` |
| `rtc` | 60 | 15/s | `RTC_SIGNAL`, `PDF_PRESENTATION_PAGE`, `PDF_PRESENTATION_POINTER` |
| `general` | 20 | 2/s | Demais eventos de sala/chamada/edição |

---

## 4. Endpoints REST

### Auth (`/api/auth/*`)

#### `GET /api/auth/guest`
Retorna a sessão atual do cookie `ruff_guest`, ou `{ "guest": null }`.

**Resposta `200 OK`:**
```json
{
  "guest": {
    "id": "guest_...",
    "displayName": "Carlos",
    "roomIds": ["ABCD1234"],
    "isGuest": true
  }
}
```

#### `PATCH /api/auth/guest/profile`
Atualiza (ou cria) o `displayName` na sessão de convidado e renova o cookie `ruff_guest`.

**Body:**
```json
{
  "displayName": "Carlos"
}
```
- `displayName`: `1–40` caracteres.
- **Respostas:** `200 OK` (`{ guest }`), `400 Bad Request`, `429 Too Many Requests`.

#### `POST /api/auth/guest/logout`
Remove o cookie `ruff_guest`.

**Resposta `200 OK`:**
```json
{ "ok": true }
```

---

### Salas (`/api/rooms/*`)

#### `POST /api/rooms/instant`
Cria uma nova sala efêmera (sempre com aprovação de entrada ativada para convidados) e emite/atualiza o cookie `ruff_guest` adicionando o `invite_code` em `roomIds` (mantendo até os últimos 20 códigos).

**Body:**
```json
{
  "name": "Daily Sync",
  "displayName": "Carlos"
}
```
- `name`: `1–60` caracteres.
- `displayName`: `1–40` caracteres.

**Resposta `201 Created`:**
```json
{
  "room": {
    "id": "ABCD1234",
    "name": "Daily Sync",
    "type": "private_room",
    "workspace_id": null,
    "owner_id": "guest_...",
    "invite_code": "ABCD1234",
    "created_at": 1795740000000,
    "role": "owner"
  },
  "guest": {
    "id": "guest_...",
    "displayName": "Carlos",
    "roomIds": ["ABCD1234"],
    "isGuest": true
  }
}
```
- **Erros:** `400`, `429`, `500`.

#### `GET /api/rooms/invite/:inviteCode`
Consulta os metadados públicos de uma sala pelo código de convite.

**Resposta `200 OK`:**
```json
{
  "room": {
    "id": "ABCD1234",
    "name": "Daily Sync",
    "type": "private_room",
    "invite_code": "ABCD1234",
    "created_at": 1795740000000,
    "requireApproval": true
  }
}
```
- **Erros:** `400`, `404` (não encontrada ou expirada), `429`.

#### `POST /api/rooms/join/:inviteCode/guest`
Solicita entrada em uma sala (ou entra imediatamente se for o `owner` ou já tiver sido aprovado).

**Body:**
```json
{
  "displayName": "Maria"
}
```
- `displayName`: `1–40` caracteres.

**Respostas `200 OK`:**
- Aguardando aprovação do host:
  ```json
  {
    "status": "pending",
    "guestId": "guest_...",
    "room": {
      "id": "ABCD1234",
      "name": "Daily Sync",
      "type": "private_room",
      "invite_code": "ABCD1234",
      "created_at": 1795740000000,
      "requireApproval": true
    }
  }
  ```
- Entrada liberada (`status: "joined"`): retorna `{ status: "joined", room, guest }` e adiciona `inviteCode` ao cookie `ruff_guest`.
- **Erros:** `400`, `403` (usuário removido pelo host), `404`, `429` (limite de rate ou >50 pedidos pendentes na sala).

#### `GET /api/rooms/join/:inviteCode/status`
Polling para verificar se o pedido de entrada do convidado autenticado pelo cookie `ruff_guest` foi aprovado.

**Respostas `200 OK`:**
- Enquanto não aprovado: `{ "status": "pending" | "denied" | "none" }`
- Quando aprovado: `{ "status": "approved", "room": { ... }, "guest": { ... } }` (e atualiza o cookie `ruff_guest` incluindo `inviteCode`).
- **Erros:** `401 Unauthorized`, `404`, `429`.

#### `GET /api/rooms/:roomId/members`
Rota autenticada (exige `roomId` em `guest.roomIds`). A presença em tempo real é entregue via WebSocket (`INIT.onlineMembers`).

---

## 5. WebSocket Gateway (`/ws/rooms/:roomId`)

### Handshake e Limites
- Requer header `Upgrade: websocket` (senão `426`).
- Requer header `Origin` válido (`origin.origin === req.origin`, ou `localhost`/LAN HTTP privada em dev local; senão `403`).
- Requer cookie `ruff_guest` válido contendo `roomId` em `roomIds` (senão `401`).
- Máximo de **5 conexões simultâneas** por usuário na mesma sala (`429`).
- Tamanho máximo de mensagem texto recebida: **512.000 caracteres** (`MAX_WS_PAYLOAD_CHARS`).
- **Keepalive:** enviar texto literal `"ping"` retorna `"pong"` sem acordar o Durable Object.
- Se o usuário tiver sido expulso, o socket abre, envia `{ "type": "KICKED", ... }` e fecha com código `4003`.

---

## 6. Eventos WebSocket

Todos os eventos de aplicação são objetos JSON com a propriedade `type`.

### Cliente → Servidor (`WsClientEvent`)

| `type` | Campos principais | Observações |
|---|---|---|
| `SEND_MESSAGE` | `content`, `parentId?`, `forwardedFrom?`, `imageDataUrl?`, `audioDataUrl?`, `audioDuration?`, `files?` | `content` até 4000 chars (pode ser vazio se houver mídia/arquivo). `imageDataUrl` e `audioDataUrl` até 450.000 chars em `data:` válido. `files`: até 10 itens (`P2PFileMeta`). |
| `EDIT_MESSAGE` | `messageId`, `content` | Apenas o autor da mensagem; `content` `1–4000` chars. |
| `DELETE_MESSAGE` | `messageIds` | Array de até 50 IDs. Autor ou `owner`/`admin`. |
| `PIN_MESSAGE` | `messageId`, `pinned` | Apenas `owner`/`admin` (ou `dm`). |
| `ADD_REACTION` | `messageId`, `emoji` | `emoji` sem espaços, até 16 chars. |
| `REMOVE_REACTION` | `messageId`, `emoji` | Remove reação do próprio usuário. |
| `LOAD_OLDER` | `beforeCreatedAt`, `beforeId`, `limit?` | Paginação (`limit` `1–100`, padrão `40`). |
| `LOAD_UNTIL_MESSAGE` | `messageId`, `beforeCreatedAt?` | Carrega contexto até a mensagem alvo. |
| `SEARCH_MESSAGES` | `query`, `requestId` | `query` até `120` chars. |
| `UPDATE_DISPLAY_NAME` | `displayName` | Até `40` chars. |
| `RESPOND_JOIN_REQUEST` | `requestId`, `approved` | Apenas `owner`. |
| `REMOVE_MEMBER` | `userId` | Apenas `owner`. Expulsa e encerra mídia ativa do alvo. |
| `SCREEN_SHARE_START` | — | Bloqueado se houver outra apresentação de tela ou PDF ativa. |
| `SCREEN_SHARE_STOP` | — | Apresentador ou `owner`. |
| `PDF_PRESENTATION_START` | `id`, `fileName`, `fileSize`, `totalPages` | `totalPages` inteiro `1–2000`. |
| `PDF_PRESENTATION_PAGE` | `page` | Apenas apresentador atual. |
| `PDF_PRESENTATION_POINTER` | `x`, `y`, `active` | Coordenadas normalizadas `0..1`. Apenas apresentador atual. |
| `PDF_PRESENTATION_STOP` | — | Apresentador ou `owner`. |
| `CALL_JOIN` | `muted?`, `cameraOn?` | Entra na lista de participantes da chamada. |
| `CALL_LEAVE` | — | Sai da chamada. |
| `CALL_STATE_UPDATE` | `muted?`, `cameraOn?`, `speaking?` | Atualiza estado de áudio/vídeo na chamada. |
| `RTC_SIGNAL` | `targetUserId`, `signal`, `channel?` | `channel`: `"screen" \| "call" \| "file" \| "pdf"`. `signal`: `offer`/`answer` (`sdp`) ou `ice` (`candidate`). |
| `TYPING` | — | Cooldown de `2000ms` por usuário. |

### Servidor → Cliente (`WsServerEvent`)

- `INIT`: estado inicial (`messages`, `hasMore`, `pinnedMessages`, `onlineMembers`, `ownerId`, `pendingJoinRequests?` para o host, `screenShare`, `pdfPresentation`, `callParticipants`)
- `OLDER_MESSAGES`: `{ messages, hasMore, jumpToMessageId? }`
- `SEARCH_RESULTS`: `{ requestId, query, results, total }`
- `NEW_MESSAGE`: `{ message }`
- `MESSAGE_EDITED`: `{ messageId, content, updatedAt }`
- `MESSAGE_EMBEDS_UPDATED`: `{ messageId, embeds }` (enviado após *unfurl* assíncrono de links)
- `REACTION_UPDATED`: `{ messageId, reactions }`
- `MESSAGES_DELETED`: `{ messageIds }`
- `MESSAGE_PINNED`: `{ messageId, pinnedAt, pinnedMessages }`
- `USER_JOINED`: `{ member }`
- `USER_LEFT`: `{ userId, removed?, displayName? }`
- `KICKED`: `{ reason? }`
- `USER_RENAMED`: `{ userId, displayName }`
- `USER_TYPING`: `{ userId, displayName }`
- `JOIN_REQUEST`: `{ request }` (enviado ao host)
- `JOIN_REQUEST_RESOLVED`: `{ requestId, approved }` (enviado ao host)
- `SCREEN_SHARE_STARTED`: `{ screenShare }`
- `SCREEN_SHARE_STOPPED`: `{ presenterId, stoppedByHost? }`
- `PDF_PRESENTATION_STARTED`: `{ presentation }`
- `PDF_PRESENTATION_PAGE_UPDATED`: `{ page }`
- `PDF_PRESENTATION_POINTER_UPDATED`: `{ presenterId, x, y, active }`
- `PDF_PRESENTATION_STOPPED`: `{ presenterId, stoppedByHost? }`
- `CALL_PARTICIPANTS_UPDATED`: `{ participants }`
- `RTC_SIGNAL`: `{ fromUserId, signal, channel }`
- `ERROR`: `{ error, code?: "RATE_LIMIT" }`
