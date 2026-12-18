use laravel::db::Transaction;

/// Soft memory between runs (phase 3): a run may continue the conversation of an earlier run of the
/// same agent. The history is rebuilt from the ledger of that chain, so only the link is stored.
pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("runs", |table| {
            table
                .foreign_id("previous_run_id")
                .nullable()
                .references("runs")
                .null_on_delete();
        })
        .await
}
