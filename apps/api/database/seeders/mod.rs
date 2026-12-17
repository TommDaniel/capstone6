mod agents;

pub use agents::agents;

use laravel::db::seeder;

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    agents().await?;

    Ok(())
}
