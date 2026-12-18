//! `Embedder` (Strategy, ADR 0009): turns text into 384-dimension vectors for pgvector.
//!
//! | Strategy | When | What |
//! |---|---|---|
//! | `FastEmbedEmbedder` | `EMBEDDER=fastembed` (Docker, dev) | `paraphrase-multilingual-MiniLM-L12-v2` via ONNX, local |
//! | `HashingEmbedder` | `EMBEDDER=hashing` (tests, CI) | bag of words hashed into 384 buckets, no model, no network |
//!
//! Both are real: the hashing one gives true lexical similarity (shared words → higher cosine), so
//! the search, the deduplication and the A/B tests exercise the same code paths as production.

use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use fastembed::{EmbeddingModel, TextEmbedding, TextInitOptions};

use super::text;

/// Dimensions of `chunks.embedding` and `memories.embedding` (`vector(384)`).
pub const DIMENSIONS: usize = 384;

#[async_trait]
pub trait Embedder: Send + Sync {
    fn name(&self) -> &'static str;

    /// One unit-length vector of `DIMENSIONS` per text, in the same order.
    async fn embed(&self, texts: Vec<String>) -> laravel::Result<Vec<Vec<f32>>>;
}

/// The strategy named by `EMBEDDER` (anything but `hashing` means the real model).
pub fn from_name(name: &str) -> Arc<dyn Embedder> {
    if name == "hashing" {
        return Arc::new(HashingEmbedder);
    }

    Arc::new(FastEmbedEmbedder)
}

/// Embeds a single text (queries, facts).
pub async fn embed_one(embedder: &dyn Embedder, text: &str) -> laravel::Result<Vec<f32>> {
    embedder
        .embed(vec![text.to_owned()])
        .await?
        .pop()
        .ok_or_else(|| laravel::Error::msg("o embedder não devolveu vetor"))
}

/// Deterministic feature hashing: each stemmed keyword adds ±1 to one of 384 buckets (FNV-1a),
/// then the vector is L2-normalized. Same words → same direction; no shared words → cosine ≈ 0.
pub struct HashingEmbedder;

impl HashingEmbedder {
    pub fn vector(text: &str) -> Vec<f32> {
        let mut vector = vec![0.0_f32; DIMENSIONS];

        for word in text::keywords(text) {
            let hash = fnv1a(word.as_bytes());
            let bucket = (hash % DIMENSIONS as u64) as usize;
            let sign = if (hash >> 63) == 0 { 1.0 } else { -1.0 };
            vector[bucket] += sign;
        }

        normalize(vector)
    }
}

#[async_trait]
impl Embedder for HashingEmbedder {
    fn name(&self) -> &'static str {
        "hashing"
    }

    async fn embed(&self, texts: Vec<String>) -> laravel::Result<Vec<Vec<f32>>> {
        Ok(texts.iter().map(|text| Self::vector(text)).collect())
    }
}

fn fnv1a(bytes: &[u8]) -> u64 {
    bytes.iter().fold(0xcbf2_9ce4_8422_2325_u64, |hash, byte| {
        (hash ^ u64::from(*byte)).wrapping_mul(0x0100_0000_01b3)
    })
}

/// Unit length, so cosine similarity is a dot product. An empty text (no keywords) gets a fixed
/// unit vector instead of zeros: pgvector's cosine distance is undefined for a zero vector.
fn normalize(mut vector: Vec<f32>) -> Vec<f32> {
    let norm = vector.iter().map(|value| value * value).sum::<f32>().sqrt();

    if norm == 0.0 {
        vector[0] = 1.0;
        return vector;
    }

    vector.iter_mut().for_each(|value| *value /= norm);
    vector
}

/// The real model, loaded once per process on first use and shared (the ONNX session is not
/// `Sync`, so calls are serialized by a mutex). Inference is CPU-bound, so it runs on the
/// blocking pool and never stalls the async runtime. The model files come from
/// `FASTEMBED_CACHE_DIR` (baked into the Docker image at build time, ADR 0009).
pub struct FastEmbedEmbedder;

static MODEL: Mutex<Option<TextEmbedding>> = Mutex::new(None);

/// Quantized (int8) export of `paraphrase-multilingual-MiniLM-L12-v2`: same 384-d space, ~4× smaller.
const MODEL_VARIANT: EmbeddingModel = EmbeddingModel::ParaphraseMLMiniLML12V2Q;

impl FastEmbedEmbedder {
    /// Loads (downloading on the first run) the model. Used by `embeddings:warm` in the Docker build.
    pub fn warm() -> laravel::Result<()> {
        embed_blocking(vec!["aquecimento".to_owned()]).map(|_| ())
    }
}

#[async_trait]
impl Embedder for FastEmbedEmbedder {
    fn name(&self) -> &'static str {
        "fastembed"
    }

    async fn embed(&self, texts: Vec<String>) -> laravel::Result<Vec<Vec<f32>>> {
        tokio::task::spawn_blocking(move || embed_blocking(texts))
            .await
            .map_err(|error| laravel::Error::msg(format!("tarefa de embedding falhou: {error}")))?
    }
}

fn embed_blocking(texts: Vec<String>) -> laravel::Result<Vec<Vec<f32>>> {
    let mut guard = MODEL
        .lock()
        .map_err(|_| laravel::Error::msg("modelo de embeddings indisponível (mutex envenenado)"))?;

    if guard.is_none() {
        *guard = Some(load_model()?);
    }

    let model = guard
        .as_mut()
        .ok_or_else(|| laravel::Error::msg("modelo de embeddings não carregado"))?;

    model
        .embed(texts, None)
        .map(|vectors| vectors.into_iter().map(normalize).collect())
        .map_err(|error| laravel::Error::msg(format!("falha ao gerar embeddings: {error}")))
}

fn load_model() -> laravel::Result<TextEmbedding> {
    let options = TextInitOptions::new(MODEL_VARIANT).with_show_download_progress(false);

    TextEmbedding::try_new(options)
        .map_err(|error| laravel::Error::msg(format!("falha ao carregar o modelo de embeddings: {error}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cosine(a: &[f32], b: &[f32]) -> f32 {
        a.iter().zip(b).map(|(x, y)| x * y).sum()
    }

    #[test]
    fn hashing_vectors_are_unit_length_and_deterministic() {
        let first = HashingEmbedder::vector("O prazo de reembolso é de 30 dias");
        let again = HashingEmbedder::vector("O prazo de reembolso é de 30 dias");

        assert_eq!(first.len(), DIMENSIONS);
        assert_eq!(first, again);
        assert!((cosine(&first, &first) - 1.0).abs() < 1e-5);
    }

    #[test]
    fn shared_words_mean_higher_similarity() {
        let fact = HashingEmbedder::vector("O prazo de reembolso é de 30 dias corridos");
        let related = HashingEmbedder::vector("qual o prazo do reembolso?");
        let unrelated = HashingEmbedder::vector("como configurar o kubernetes no cluster");

        assert!(cosine(&fact, &related) > 0.4);
        assert!(cosine(&fact, &unrelated) < 0.2);
    }

    #[test]
    fn an_empty_text_still_has_a_direction() {
        let vector = HashingEmbedder::vector("de o a");

        assert_eq!(vector[0], 1.0);
    }

    /// Needs the real model (downloads ~250 MB on first run): `cargo test -- --ignored fastembed`.
    #[tokio::test]
    #[ignore = "downloads the ONNX model"]
    async fn fastembed_puts_paraphrases_closer_than_unrelated_text() {
        let vectors = FastEmbedEmbedder
            .embed(vec![
                "O prazo para pedir reembolso é de 30 dias.".into(),
                "Em quanto tempo posso solicitar a devolução do dinheiro?".into(),
                "O cluster Kubernetes roda na região de São Paulo.".into(),
            ])
            .await
            .unwrap();

        assert_eq!(vectors[0].len(), DIMENSIONS);
        assert!(cosine(&vectors[0], &vectors[1]) > cosine(&vectors[0], &vectors[2]));
    }

    #[tokio::test]
    async fn the_hashing_strategy_embeds_in_order() {
        let vectors = from_name("hashing")
            .embed(vec!["deploy".into(), "reembolso".into()])
            .await
            .unwrap();

        assert_eq!(vectors.len(), 2);
        assert_eq!(vectors[0], HashingEmbedder::vector("deploy"));
    }
}
