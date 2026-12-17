# ADR 0004 — Agentes mistos (sementes + dinâmicos)

**Contexto.** O enunciado pede ≥2 agentes "dinâmicos, hard-coded ou mistos — com trade-off documentado".

**Decisão.** **Misto.** Quatro agentes **semente** definidos no código (Maestro, Pesquisador,
Operador, Revisor) e gravados no banco por um *seeder*. O usuário pode **criar/editar agentes
dinâmicos** no painel (nome, instruções, modelo, effort, tools permitidas, modo, max_iterations).

**Trade-off.**
| | Hard-coded (sementes) | Dinâmicos (banco) |
|---|---|---|
| Previsibilidade | alta, versionada no git e coberta por testes de regressão | depende do que o usuário escrever |
| Flexibilidade | baixa (muda via deploy) | alta (muda em segundos pelo painel) |
| Segurança | tools e limites revisados em código | **limitados pelo servidor**: só tools do registro, teto rígido de iterações, tools sensíveis sempre com HITL, sem exceção configurável |

**Consequência.** O orquestrador (Maestro) delega para qualquer agente marcado como
"delegável", sejam sementes ou dinâmicos. Assim o usuário estende o time sem mexer em código.
