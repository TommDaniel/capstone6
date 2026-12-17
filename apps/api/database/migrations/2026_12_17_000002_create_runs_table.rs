use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("runs", |table| {
            table.id();
            // The ledger must outlive any agent edit, so an agent with runs can't be deleted...
            table.foreign_id("agent_id").constrained().restrict_on_delete();
            table
                .foreign_id("parent_run_id")
                .nullable()
                .references("runs")
                .null_on_delete();
            table.string("trigger").length(20).default("manual");
            table.string("mode").length(20);
            table.string("status").length(20).default("queued");
            table.text("input");
            table.text("output").nullable();
            table.text("error").nullable();
            table.string("limit_hit").length(20).nullable();
            table.integer("iterations").default(0);
            table.integer("tokens_in").default(0);
            table.integer("tokens_out").default(0);
            table.decimal("cost_usd", 12, 6).default(0);
            table.timestamp("started_at").nullable();
            table.timestamp("finished_at").nullable();
            table.timestamps();

            table.index("status");
            table.index(["agent_id", "created_at"]);
        })
        .await
}
