use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema().ensure_vector_extension().await?;

    tx.schema()
        .create("memories", |table| {
            table.id();
            table.foreign_id("agent_id").constrained().cascade_on_delete();
            table.text("content");
            table.vector("embedding", 384).nullable();
            table
                .foreign_id("source_run_id")
                .nullable()
                .references("runs")
                .null_on_delete();
            table.timestamps();
        })
        .await
}
