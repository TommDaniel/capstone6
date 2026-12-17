use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("approvals", |table| {
            table.id();
            table.foreign_id("run_id").constrained().cascade_on_delete();
            table.string("tool_call_id");
            table.string("tool_name").length(80);
            table.jsonb("arguments").default("{}");
            table.string("status").length(10).default("pending");
            table.text("reason").nullable();
            table.timestamp("decided_at").nullable();
            table.timestamps();

            table.index("status");
        })
        .await
}
