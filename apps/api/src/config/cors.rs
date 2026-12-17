use laravel::config;
use laravel::config::cors::{Allowed, Cors};
use laravel::time::ToSpan;

/// The panel (apps/web) runs on another origin, so only it may call the API from a browser...
#[config::section]
fn cors() -> Cors {
    Cors {
        paths: vec!["api/*".to_owned()],
        methods: Allowed::Any,
        origins: Allowed::only(["http://localhost:3000", "http://127.0.0.1:3000"]),
        origin_patterns: Vec::new(),
        headers: Allowed::Any,
        exposed_headers: Vec::new(),
        max_age: Some(600.seconds().into()),
        credentials: false,
    }
}
