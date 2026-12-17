use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("tickets", |table| {
            table.id();
            table.string("title");
            table.text("body");
            table.string("priority").length(10).default("medium");
            table
                .foreign_id("created_by_run_id")
                .nullable()
                .references("runs")
                .null_on_delete();
            table.timestamps();
        })
        .await
}
