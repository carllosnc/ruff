# Segurança do Ruff (`SECURITY.md`)

Este documento registra as proteções de segurança já implementadas no Ruff e os itens que ainda faltam antes de um lançamento em produção.

---

## O que já está implementado

### 1. Autenticação e Sessão
* **Cookie HTTP-only com JWT assinado (`HS256`)** em [auth.ts](file:///d:/Projects/own/ruff/src/worker/routes/auth.ts) e [auth.ts (middleware)](file:///d:/Projects/own/ruff/src/worker/middleware/auth.ts):
  * Cookie `ruff_session` configurado com `httpOnly: true`, `sameSite: "Lax"`, `secure: true` em HTTPS e expiração de 7 dias (`maxAge`).
* **Validação de URL de avatar** em `PATCH /api/me/profile` ([auth.ts](file:///d:/Projects/own/ruff/src/worker/routes/auth.ts)):
  * Aceita apenas protocolos `http:` / `https:` e limita o tamanho a 500 caracteres.

### 2. Autorização e Isolamento de Salas
* **Verificação de membro da sala** antes de abrir WebSocket ([index.ts](file:///d:/Projects/own/ruff/src/worker/index.ts)) e nas rotas `/api/rooms/:roomId/*` ([rooms.ts](file:///d:/Projects/own/ruff/src/worker/routes/rooms.ts)).
* **Validação de `Origin` no handshake WebSocket (anti-CSWSH)** em [index.ts](file:///d:/Projects/own/ruff/src/worker/index.ts):
  * Rejeita upgrades de origens externas com `403`, permitindo apenas same-origin (e `localhost` / `127.0.0.1` em desenvolvimento local).
* **Permissões por autoria e cargo (`role`)** em [RoomDO.ts](file:///d:/Projects/own/ruff/src/worker/durable-objects/RoomDO.ts):
  * `EDIT_MESSAGE`: apenas o autor pode editar a própria mensagem.
  * `DELETE_MESSAGE`: apenas o autor ou usuários com cargo `owner` / `admin` podem apagar mensagens.
  * `PIN_MESSAGE`: em salas privadas/grupos, apenas `owner` ou `admin` podem fixar/desafixar; em DMs ambos os participantes podem fixar.

### 3. Anti-Flood e Rate Limiting (Durable Object)
Implementado em memória por `userId` dentro de cada instância de [RoomDO.ts](file:///d:/Projects/own/ruff/src/worker/durable-objects/RoomDO.ts) (com limpeza de estado ao desconectar o último socket):
* **Limite de conexões simultâneas:** máximo de **5 sockets ativos** por usuário na mesma sala (`429 Too Many Requests`).
* **Tamanho máximo de payload WebSocket:** rejeita mensagens brutas acima de **16 KB** antes do `JSON.parse`.
* **Token bucket por tipo de evento:**
  * `SEND_MESSAGE`: burst de **5 mensagens**, recarga de **1 msg/s**.
  * `ADD_REACTION` / `REMOVE_REACTION`: burst de **15 ações**, recarga de **1,5 ação/s**.
  * `SEARCH_MESSAGES`: burst de **5 buscas**, recarga de **0,5 busca/s** (1 a cada 2s).
  * `EDIT_MESSAGE` / `DELETE_MESSAGE` / `PIN_MESSAGE` / `LOAD_OLDER` / `LOAD_UNTIL_MESSAGE`: burst de **20 ações**, recarga de **2 ações/s**.
* **Throttle de digitação (`TYPING`):** máximo de **1 evento a cada 2 segundos** por usuário (eventos extras são descartados silenciosamente).

### 4. Validação de Entrada, SQLi, XSS e SSRF
* **SQL Injection:** todas as queries no D1 e no SQLite da `RoomDO` usam prepared statements com parâmetros posicionais (`?`), inclusive com `ESCAPE '\\'` em buscas `LIKE`.
* **XSS no Chat:** a renderização em [formatText.tsx](file:///d:/Projects/own/ruff/src/client/lib/formatText.tsx) usa apenas nós React (sem `dangerouslySetInnerHTML`) e links `http(s)` com `rel="noopener noreferrer"`.
* **Integridade de mensagens e reações** em [RoomDO.ts](file:///d:/Projects/own/ruff/src/worker/durable-objects/RoomDO.ts):
  * Conteúdo limitado a `1–4000` caracteres; `forwardedFrom` limitado a `80` caracteres; exclusão limitada a `50` IDs; paginação limitada a `100` itens; encaminhamento limitado a `20` itens.
  * `parentId` em respostas é validado contra a tabela `messages` antes de ser salvo.
  * `ADD_REACTION` verifica se `messageId` existe e rejeita emojis vazios, maiores que 16 caracteres ou com espaços.
* **Proteção contra SSRF no Link Unfurling** ([unfurl.ts](file:///d:/Projects/own/ruff/src/worker/lib/unfurl.ts)):
  * Bloqueia `localhost`, `.local`, `.internal` e faixas privadas IPv4/IPv6.
  * Usa `redirect: "manual"` com até 4 redirecionamentos, revalidando cada destino com `isSafePublicUrl` antes de seguir.
  * Timeout de `5000ms` e parsing em streaming via `HTMLRewriter`.

---

## O que ainda falta (Pré-Produção)

### Crítico
- [ ] **Autenticação real (substituir login dev-only):** `POST /api/auth/login` em [auth.ts](file:///d:/Projects/own/ruff/src/worker/routes/auth.ts) atualmente emite sessão apenas pelo e-mail, sem senha, Magic Link, OTP ou OAuth.
- [ ] **Rate limiting nas rotas HTTP (`/api/*`):** aplicar Cloudflare Rate Limiting / WAF (especialmente em `/api/auth/login`, `/api/rooms/join/:inviteCode`, `/api/rooms/:roomId/forward` e `/api/friends/*`).

### Importante
- [ ] **Verificação de origem em `POST /api/rooms/:roomId/forward`:** hoje o endpoint confia no `content` e `forwardedFrom` enviados pelo cliente sem verificar se as mensagens existem em uma sala acessível ao usuário.
- [ ] **Headers de segurança HTTP / CSP:** configurar `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` e `X-Frame-Options` nas respostas servidas pelo Worker.
- [ ] **Moderação de sala:** bloqueio/banimento e remoção de membros (`kick`/`ban`), além de denúncia ou silenciamento (`mute`) em salas privadas.
- [ ] **Segurança de anexos (Milestone 1 / R2):** quando o upload para Cloudflare R2 for implementado, validar tipo MIME real (magic bytes), tamanho máximo de arquivo, Content-Disposition seguro e evitar servir HTML/SVG executável no mesmo domínio.
- [ ] **Revogação de sessão / rotação de segredos:** suporte a invalidação de tokens antes dos 7 dias (ex.: logout global ou troca de conta comprometida).
- [ ] **Auditoria e logs de abuso:** registrar eventos de rate limit excedido, tentativas de acesso negadas (`403`/`429`) e falhas de validação para monitoramento.
