use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("agents", |table| {
            table.id();
            table.string("slug").length(80).unique();
            table.string("name").length(80);
            table.string("role").length(20);
            table.text("description").default("");
            table.text("instructions");
            table.string("model").length(200);
            table.string("effort").length(10);
            table.jsonb("provider_prefs").default("{}");
            table.string("mode").length(20);
            table.integer("max_iterations");
            table.jsonb("tools").default("[]");
            table.boolean("is_seed").default(false);
            table.boolean("is_delegable").default(false);
            table.string("chain_to").length(80).nullable();
            table.timestamps();
        })
        .await
}
