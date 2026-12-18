use laravel::config::Section;

/// Everything the harness reads from the environment, in one place (REGRAS §4: keys only via env)...
#[derive(Clone, Debug, Section)]
pub struct HarnessSettings {
    /// `scripted` (tests/demo, no key) or `openrouter` (real models).
    #[env("LLM_PROVIDER", default = "scripted")]
    pub llm_provider: String,
    #[env("OPENROUTER_API_KEY")]
    pub openrouter_api_key: Option<String>,
    #[env("OPENROUTER_BASE_URL", default = "https://openrouter.ai/api/v1")]
    pub openrouter_base_url: String,
    #[env("OPENROUTER_APP_TITLE", default = "Colmeia")]
    pub openrouter_app_title: String,
    #[env("JEV_MODEL", default = "~typesafe/jev-latest")]
    pub jev_model: String,
    /// Below this probability the JEV choice is ignored and the Maestro's own LLM decides.
    #[env("JEV_MIN_CONFIDENCE", default = 0.5)]
    pub jev_min_confidence: f64,
    #[env("GITHUB_TOKEN")]
    pub github_token: Option<String>,
    #[env("FETCH_URL_ALLOWLIST", separator = ",")]
    pub fetch_url_allowlist: Vec<String>,
    #[env("RUN_MAX_TOKENS_OUT", default = 8000)]
    pub max_tokens_out: u32,
    #[env("RUN_MAX_SECONDS", default = 180)]
    pub max_seconds: u64,
    #[env("RUN_MAX_TOOL_CALLS", default = 16)]
    pub max_tool_calls: u32,
    #[env("TOOL_OUTPUT_MAX_CHARS", default = 4000)]
    pub tool_output_max_chars: usize,
    #[env("INPUT_MAX_CHARS", default = 8000)]
    pub input_max_chars: usize,
    /// `fastembed` (local MiniLM model, ADR 0009) or `hashing` (deterministic, tests/CI).
    #[env("EMBEDDER", default = "fastembed")]
    pub embedder: String,
    /// Soft memory: messages of earlier runs kept verbatim; older ones become an extractive summary.
    #[env("SOFT_MEMORY_WINDOW", default = 6)]
    pub soft_memory_window: usize,
}

impl HarnessSettings {
    pub fn current() -> HarnessSettings {
        laravel::config().section::<HarnessSettings>().clone()
    }

    pub fn is_scripted(&self) -> bool {
        self.llm_provider != "openrouter"
    }

    /// The allowlist with blanks removed, lowercased; empty env falls back to a safe default.
    pub fn allowed_domains(&self) -> Vec<String> {
        let domains: Vec<String> = self
            .fetch_url_allowlist
            .iter()
            .map(|domain| domain.trim().to_lowercase())
            .filter(|domain| !domain.is_empty())
            .collect();

        if domains.is_empty() {
            return DEFAULT_ALLOWLIST.iter().map(|domain| (*domain).to_owned()).collect();
        }

        domains
    }
}

const DEFAULT_ALLOWLIST: [&str; 5] = [
    "docs.rs",
    "developer.mozilla.org",
    "laravel.com",
    "github.com",
    "openrouter.ai",
];
