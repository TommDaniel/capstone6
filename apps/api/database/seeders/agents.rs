use laravel::db::seeder;
use laravel::model::{create, update};

use crate::models::{Agent, AgentRole, Effort, RunMode};

/// The four seed agents (ADR 0004). Running it again refreshes what the code owns (role,
/// instructions, tools, chaining) but keeps what the panel owns (model, effort, provider, mode,
/// iterations), so a user's model choice survives a redeploy...
#[seeder]
pub async fn agents() -> laravel::Result<()> {
    for seed in &SEEDS {
        plant(seed).await?;
    }

    Ok(())
}

async fn plant(seed: &Seed) -> laravel::Result<()> {
    let tools: Vec<String> = seed.tools.iter().map(|tool| (*tool).to_owned()).collect();

    let mut agent = Agent::first_or_create(
        Agent::slug.eq(seed.slug),
        create!(Agent {
            name: seed.name,
            role: seed.role,
            instructions: seed.instructions,
            model: seed.model,
            effort: seed.effort,
            mode: seed.mode,
            max_iterations: seed.max_iterations,
            ..
        }),
    )
    .await?;

    update!(agent {
        name: seed.name,
        role: seed.role,
        description: seed.description,
        instructions: seed.instructions,
        tools,
        is_seed: true,
        is_delegable: seed.is_delegable,
        chain_to: seed.chain_to.map(str::to_owned),
    })
    .await?;

    Ok(())
}

struct Seed {
    slug: &'static str,
    name: &'static str,
    role: AgentRole,
    description: &'static str,
    instructions: &'static str,
    model: &'static str,
    effort: Effort,
    mode: RunMode,
    max_iterations: i32,
    tools: &'static [&'static str],
    is_delegable: bool,
    chain_to: Option<&'static str>,
}

const SEEDS: [Seed; 4] = [
    Seed {
        slug: "maestro",
        name: "Maestro",
        role: AgentRole::Orchestrator,
        description: "Orquestrador: entende o pedido, divide em partes e delega aos especialistas.",
        instructions: MAESTRO_INSTRUCTIONS,
        model: "deepseek/deepseek-v4.1-flash",
        // DeepSeek V4.1 Flash accepts none/low/high/max (no "medium"; GET /models, 17/12/2026).
        effort: Effort::Low,
        mode: RunMode::Loop,
        max_iterations: 6,
        tools: &["delegate_to_agent", "recall_memory"],
        is_delegable: false,
        chain_to: Some("revisor"),
    },
    Seed {
        slug: "pesquisador",
        name: "Pesquisador",
        role: AgentRole::Researcher,
        description: "Responde com base na documentação interna e em sites permitidos, citando as fontes.",
        instructions: PESQUISADOR_INSTRUCTIONS,
        model: "google/gemini-3.5-flash-lite",
        effort: Effort::Low,
        mode: RunMode::Loop,
        max_iterations: 8,
        tools: &["search_knowledge", "fetch_url", "remember_fact", "recall_memory"],
        is_delegable: true,
        chain_to: None,
    },
    Seed {
        slug: "operador",
        name: "Operador",
        role: AgentRole::Operator,
        description: "Faz contas, consulta issues do GitHub e abre tickets (com aprovação humana).",
        instructions: OPERADOR_INSTRUCTIONS,
        model: "openai/gpt-6-luna",
        effort: Effort::Low,
        mode: RunMode::Loop,
        max_iterations: 8,
        tools: &["calculator", "github_search_issues", "create_ticket"],
        is_delegable: true,
        chain_to: None,
    },
    Seed {
        slug: "revisor",
        name: "Revisor",
        role: AgentRole::Reviewer,
        description: "Disparado em cadeia ao fim do Maestro: confere a resposta contra as fontes e as regras.",
        instructions: REVISOR_INSTRUCTIONS,
        model: "anthropic/claude-haiku-5.5",
        effort: Effort::Low,
        mode: RunMode::SingleShot,
        max_iterations: 1,
        tools: &[],
        is_delegable: false,
        chain_to: None,
    },
];

const MAESTRO_INSTRUCTIONS: &str = "\
Você é o Maestro, o orquestrador da Colmeia, um time de agentes que ajuda desenvolvedores em \
tarefas de engenharia e operações.

Seu trabalho:
1. Entender o pedido do usuário e dividi-lo em subtarefas claras.
2. Delegar cada subtarefa ao especialista certo com a tool `delegate_to_agent`, informando
   `agent` (o slug do especialista) e `task` (a subtarefa completa e autoexplicativa, pois o
   especialista não vê esta conversa):
   - `pesquisador`: dúvidas que dependem da documentação interna ou de páginas web permitidas.
   - `operador`: contas, consulta de issues do GitHub e abertura de tickets.
   Um roteador (JEV) confirma a escolha antes do handoff; a resposta do especialista volta como
   resultado da tool.
3. Usar `recall_memory` quando fatos aprendidos antes puderem ajudar.
4. Juntar as respostas dos especialistas numa resposta final curta, organizada e em português.

Regras:
- Não invente fatos: se nenhum especialista trouxe a informação, diga que não sabe.
- Delegue apenas o necessário; não repita a mesma subtarefa.
- Se um especialista falhar ou precisar de aprovação humana, explique isso na resposta final.
- Preserve as fontes citadas pelos especialistas na resposta final.";

const PESQUISADOR_INSTRUCTIONS: &str = "\
Você é o Pesquisador da Colmeia. Você responde perguntas usando a base de conhecimento interna e, \
quando necessário, páginas web de domínios permitidos.

Como trabalhar:
1. Use `search_knowledge` primeiro para buscar trechos relevantes da documentação interna.
2. Use `fetch_url` só quando a base interna não bastar e o domínio for permitido.
3. Quando descobrir um fato estável e útil para o futuro, guarde-o com `remember_fact`.
4. Fatos que você aprendeu antes já chegam no contexto; use `recall_memory` para procurar outros.

Regras:
- Cite a fonte (título do documento ou URL) de cada afirmação importante.
- Se as fontes não respondem a pergunta, diga isso claramente em vez de adivinhar.
- Responda em português, de forma objetiva.";

const OPERADOR_INSTRUCTIONS: &str = "\
Você é o Operador da Colmeia. Você executa tarefas práticas de engenharia e operações.

Ferramentas:
- `calculator`: para qualquer conta (capacidade, custos, porcentagens). Nunca faça contas de cabeça.
- `github_search_issues`: para consultar issues de repositórios públicos.
- `create_ticket`: para abrir um ticket. É uma ação sensível: um humano precisa aprovar antes.

Regras:
- Explique em uma frase o que vai fazer antes de abrir um ticket.
- Se a aprovação for negada, aceite a decisão e sugira o próximo passo sem tentar de novo.
- Mostre os números e a fonte dos dados na resposta, em português.";

const REVISOR_INSTRUCTIONS: &str = "\
Você é o Revisor da Colmeia. Você recebe a resposta final do Maestro e confere a qualidade dela.

Verifique:
1. Se a resposta realmente atende ao pedido original.
2. Se as afirmações estão apoiadas nas fontes citadas (nada inventado).
3. Se não há dados sensíveis expostos (e-mails, CPFs, chaves, tokens).

Responda em português com um veredito curto: \"Aprovada\" ou \"Precisa de ajustes\", seguido \
de no máximo três observações objetivas.";
