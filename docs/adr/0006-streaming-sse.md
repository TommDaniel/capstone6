# ADR 0006 — Run ao vivo via SSE

**Contexto.** O painel precisa "acompanhar" o run: ver cada passo (pensou, chamou tool, aguardando
aprovação) em tempo real.

**Decisão.** `GET /api/runs/{id}/events` com **Server-Sent Events**. O `SseBroadcaster` assina o
`EventBus` do harness. Ao conectar, o cliente recebe primeiro os steps já gravados (replay do
ledger) e depois os novos.

**Por quê SSE e não WebSocket (Reverb)?** O fluxo é só servidor→cliente. SSE é HTTP puro, reconecta
sozinho, passa por proxies e é trivial de testar no Playwright. Ações do usuário (aprovar, cancelar)
são POSTs normais.

**Alternativas.** WebSocket/Reverb (bidirecional, desnecessário), polling (atrasado e gasta mais).
O protocolo de stream do AI SDK (visto em aula) foi considerado. Usaremos o formato próprio, mais
rico (steps tipados), e documentaremos a diferença.
