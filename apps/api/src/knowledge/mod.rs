//! Memory and knowledge (ARQUITETURA §4, ADR 0009): embeddings, the RAG knowledge base and the
//! agents' long-term memory. The harness (tools, automatic recall) and the HTTP handlers share it.
//!
//! | File | What |
//! |---|---|
//! | `embedder.rs` | `Embedder` (Strategy): fastembed (real model) or hashing (tests) |
//! | `chunker.rs` | ~500-token chunks with ~50 of overlap, paragraph-aware |
//! | `documents.rs` | ingestion and hybrid search (cosine in pgvector + keyword bonus) |
//! | `memories.rs` | hard memory: mask → dedupe → store; recall by similarity |
//! | `text.rs` | words, keywords, accent folding |

pub mod chunker;
pub mod documents;
pub mod embedder;
pub mod memories;
pub mod text;

use std::sync::Arc;

pub use embedder::{Embedder, FastEmbedEmbedder, HashingEmbedder};

use crate::harness::settings::HarnessSettings;

/// The embedder chosen by `EMBEDDER` (`fastembed` by default, `hashing` in tests).
pub fn embedder() -> Arc<dyn Embedder> {
    embedder::from_name(&HarnessSettings::current().embedder)
}
