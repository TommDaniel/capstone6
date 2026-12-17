use laravel::db::{self, Transaction};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("run_steps", |table| {
            table.id();
            table.foreign_id("run_id").constrained().cascade_on_delete();
            table.integer("seq");
            table.string("kind").length(20);
            table.jsonb("payload").default("{}");
            table.integer("duration_ms").nullable();
            table.timestamp("created_at").default(db::raw!("CURRENT_TIMESTAMP"));

            table.unique(["run_id", "seq"]);
        })
        .await?;

    // The ledger is append-only: the database itself refuses to rewrite a step...
    tx.query(
        "CREATE FUNCTION run_steps_are_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN
             RAISE EXCEPTION 'run_steps is an append-only ledger: % is not allowed', TG_OP;
         END;
         $$",
    )
    .statement()
    .await?;

    tx.query(
        "CREATE TRIGGER run_steps_append_only BEFORE UPDATE OR DELETE ON run_steps
         FOR EACH ROW EXECUTE FUNCTION run_steps_are_append_only()",
    )
    .statement()
    .await?;

    Ok(())
}
