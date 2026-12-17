use laravel::db::Vector;
use laravel::model::{BelongsTo, HasMany, model};
use laravel::time::Timestamp;

/// A text ingested into the knowledge base (RAG)...
#[model]
pub struct Document {
    pub id: i64,
    pub title: String,
    pub source: String,
    pub content: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[has_many]
    #[serde(skip)]
    pub chunks: HasMany<Chunk>,
}

/// A searchable slice of a document with its 384-dimension embedding...
#[model]
pub struct Chunk {
    pub id: i64,
    pub document_id: i64,
    pub seq: i32,
    pub content: String,
    #[serde(skip)]
    pub embedding: Vector,
    #[default]
    pub created_at: Timestamp,

    #[belongs_to]
    #[serde(skip)]
    pub document: BelongsTo<Document>,
}
