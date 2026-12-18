use laravel::console::{Console, command};

use crate::knowledge::FastEmbedEmbedder;

/// Download (if needed) and load the local embedding model, so the Docker image ships with it (ADR 0009)...
#[command("embeddings:warm")]
async fn embeddings_warm(console: &mut Console) -> laravel::Result<()> {
    tokio::task::spawn_blocking(FastEmbedEmbedder::warm)
        .await
        .map_err(|error| laravel::Error::msg(error.to_string()))??;

    console.line("Modelo de embeddings pronto (paraphrase-multilingual-MiniLM-L12-v2, 384d).");

    Ok(())
}
