use laravel::db::{self, Transaction};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema().ensure_vector_extension().await?;

    // `.index()` on a vector column builds an HNSW index with vector_cosine_ops on PostgreSQL...
    tx.schema()
        .create("chunks", |table| {
            table.id();
            table.foreign_id("document_id").constrained().cascade_on_delete();
            table.integer("seq");
            table.text("content");
            table.vector("embedding", 384).index();
            table.timestamp("created_at").default(db::raw!("CURRENT_TIMESTAMP"));

            table.unique(["document_id", "seq"]);
        })
        .await
}
