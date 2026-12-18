use laravel::Application;
use laravel::foundation::ApplicationBuilder;

/// Create a fresh application for tests, reading `.env.testing` or `.env` with the overrides below.
pub fn create() -> Application {
    configure().create()
}

/// Tests run against `colmeia_test` (never the dev database), with the four seed agents in place...
pub fn configure() -> ApplicationBuilder {
    let database_url = std::env::var("TEST_DATABASE_URL")
        .unwrap_or_else(|_| "postgres://colmeia:colmeia@127.0.0.1:5432/colmeia_test".to_owned());

    crate::configure()
        .for_testing(env!("CARGO_MANIFEST_DIR"))
        .with_envs([
            ("APP_ENV", "testing"),
            ("APP_DEBUG", "true"),
            ("BCRYPT_ROUNDS", "4"),
            ("BROADCAST_CONNECTION", "discard"),
            ("CACHE_STORE", "memory"),
            ("EMBEDDER", "hashing"),
            ("FEATURE_STORE", "memory"),
            (
                "FETCH_URL_ALLOWLIST",
                "docs.rs,developer.mozilla.org,laravel.com,github.com,openrouter.ai",
            ),
            ("LLM_PROVIDER", "scripted"),
            ("MAIL_MAILER", "log"),
            ("OTEL_SDK_DISABLED", "true"),
            ("QUEUE_CONNECTION", "sync"),
            ("SEARCH_ENGINE", "database"),
            ("SESSION_DRIVER", "memory"),
            ("SMS_SENDER", "log"),
            ("WORKFLOW_STORE", "memory"),
        ])
        .with_env("DATABASE_URL", database_url)
        .refresh_database()
        .seed_once(crate::seeders::agents)
}
