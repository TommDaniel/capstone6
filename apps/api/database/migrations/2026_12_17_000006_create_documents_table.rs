use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("documents", |table| {
            table.id();
            table.string("title");
            table.string("source").length(500);
            table.text("content");
            table.timestamps();
        })
        .await
}
