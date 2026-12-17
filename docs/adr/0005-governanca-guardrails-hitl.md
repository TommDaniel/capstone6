# ADR 0005 — Governança: guardrails, HITL e limites

**Contexto.** Critério: "guardrail ou HITL; limites explícitos". Fazemos os dois.

**Decisão.**
1. `GuardrailChain` (Chain of Responsibility) na entrada e na saída. Cada guardrail retorna
   `Pass | Mask(texto) | Block(motivo)`. Guardrails iniciais: tamanho, prompt injection
   (heurísticas), segredos, PII (e-mail/CPF/telefone), domínios de URL.
2. **HITL**: tools com `is_sensitive = true` (`create_ticket`) pausam o run em
   `awaiting_approval`. A decisão humana (aprovar/negar + motivo) vira step no ledger.
3. **Limites rígidos no servidor**: iterações ≤ 12, tokens de saída por run, tempo de parede,
   nº de tool calls, profundidade de handoff ≤ 2, tamanho de resultado de tool.

**Por quê guardrails determinísticos (regex/heurística) e não um LLM-juiz?** São rápidos,
gratuitos, testáveis e explicáveis. O **Revisor** (agente LLM em cadeia) faz a checagem
semântica que regex não pega. São duas camadas complementares.

**Limitação honesta.** Heurística de prompt injection pega casos comuns, não todos. Isso fica
documentado em "Limitações".
