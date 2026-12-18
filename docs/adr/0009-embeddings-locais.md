# ADR 0009 — Embeddings locais (MiniLM multilíngue)

**Contexto.** O RAG e a memória hard precisam transformar texto em vetores (embeddings). O usuário
escolheu rodar um **modelo local**: `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`.

**Decisão.** Gerar embeddings **dentro da API Rust** com o crate `fastembed` (v8, runtime ONNX), que
oferece esse modelo pronto. Vetores de **384 dimensões** em `chunks.embedding vector(384)` (índice HNSW,
cosseno) e `memories.embedding vector(384)`. O modelo é baixado no *build* da imagem Docker e fica dentro
dela (não baixa a cada start, funciona offline).

**Por quê.**
- **Sem chave e sem custo** por embedding. Funciona offline depois do build.
- **Multilíngue:** nossos documentos e perguntas são em português. Esse modelo foi treinado para
  50+ idiomas e é pequeno e rápido em CPU.
- **Dentro da API** (e não um container Python à parte): um serviço a menos e sem rede entre
  "gerar vetor" e "salvar no banco".

## Como ficou de verdade (fase 3)

**Interface (padrão Strategy, duas implementações reais).** `trait Embedder` em
`apps/api/src/knowledge/embedder.rs`, escolhida pela variável `EMBEDDER`:

| Estratégia | Quando | O que faz |
|---|---|---|
| `FastEmbedEmbedder` | `EMBEDDER=fastembed` (padrão; Docker) | o modelo MiniLM via ONNX Runtime, na CPU |
| `HashingEmbedder` | `EMBEDDER=hashing` (testes e CI, sempre) | *feature hashing*: cada palavra-chave (minúscula, sem acento, sem *stopword*, radical de 6 letras) soma ±1 num dos 384 baldes (hash FNV-1a); o vetor é normalizado |

**Por quê o `HashingEmbedder` e não um "fake" com vetores fixos?** Ele dá **similaridade lexical de
verdade** (palavras em comum → cosseno alto; nenhuma em comum → ~0), sem modelo e sem rede. Assim os testes
de busca, deduplicação de fatos, recall automático e o A/B do RAG passam pelo **mesmo código e o mesmo SQL**
da produção, só com outro gerador de vetores. É determinístico: mesmo texto, mesmo vetor, mesmo snapshot.

**Carregamento preguiçoso e compartilhado.** O modelo é carregado **uma vez por processo**, no primeiro uso,
e guardado num `static Mutex<Option<TextEmbedding>>` (a sessão ONNX pede `&mut`, então as chamadas são
serializadas). A inferência é CPU pesada: roda em `tokio::task::spawn_blocking`, para não travar o runtime
assíncrono que atende HTTP e SSE. `api` e `worker` usam a mesma imagem e cada processo carrega o seu.

**Variante do modelo.** `EmbeddingModel::ParaphraseMLMiniLML12V2Q` (repositório
`Qdrant/paraphrase-multilingual-MiniLM-L12-v2-onnx-Q`): é o **mesmo modelo** exportado para ONNX com
quantização int8 estática. Mesma dimensão e mesmo espaço vetorial; o arquivo tem ~235 MB (contra ~470 MB
do fp32). Medido localmente: paráfrase "Deploys em produção são feitos nas sextas" × "O deploy de
produção acontece às sextas" = 0,95; frases sem relação ficam entre 0,05 e 0,2.

**Chunking.** ~500 tokens com sobreposição de ~50, contados em **palavras** (≈380 e ≈40) para não depender
de tokenizador: parágrafos inteiros sempre que cabem; parágrafo gigante é cortado em janelas. O fastembed
usa `max_length` 512 tokens, então o chunk inteiro entra no vetor.

**Docker.**
- Imagens: `rust:1-slim-trixie` (build) e `debian:trixie-slim` (runtime). **Por quê trixie:** o ONNX Runtime
  pré-compilado que o `ort` linka estaticamente exige glibc ≥ 2.38 e libstdc++ do GCC 13+ (bookworm tem
  glibc 2.36: o link falhava com `__isoc23_strtol`). O build instala `libstdc++-14-dev`; o runtime,
  `libstdc++6`.
- Features do crate: `hf-hub-rustls-tls`, `ort-download-binaries-rustls-tls`, `fancy-regex` (TLS em Rust
  puro, sem OpenSSL nem compilador C extra).
- O modelo é baixado no build pelo comando `api embeddings:warm` (rodando como o usuário não-root uid
  10001) para `/app/models` (`FASTEMBED_CACHE_DIR`). O download passa por um *cache mount* do BuildKit:
  rebuild depois de mudar o código só copia o modelo do cache, não baixa de novo.
- Fora do Docker: o modelo vai para `FASTEMBED_CACHE_DIR` ou `.fastembed_cache/` (ignorado no git), baixado
  no primeiro uso. `cargo test -- --ignored fastembed` roda o único teste que usa o modelo real.

**Consequências.** (+) RAG e memória sem custo, offline e reprodutíveis nos testes. (−) A imagem da API foi
de ~260 MB para ~740 MB (binário ~83 MB com o ONNX Runtime estático + modelo ~250 MB + base trixie).
(−) O primeiro embedding de cada processo leva ~1 s (carregar o modelo). (−) Qualidade menor que embeddings
grandes via API. Para o volume de um capstone é mais que suficiente.

**Plano B (não foi necessário).** Se o `fastembed` não compilasse, subiria um *sidecar* Python mínimo com
`sentence-transformers` (mesmo modelo, mesma dimensão), sem mudar o banco nem o resto do código (o
`Embedder` é uma interface).

**Alternativas.** Voyage/OpenAI embeddings via API (exigem chave e custo), embeddings via
OpenRouter (`/api/v1/embeddings`, também pago), só busca textual do Postgres (sem similaridade semântica),
o modelo fp32 (dobro do tamanho, ganho pequeno), o subsistema de busca do framework (`search.embed_with`),
que embute vetores por modelo Eloquent-like mas não cobre chunking nem a busca híbrida que precisamos.
