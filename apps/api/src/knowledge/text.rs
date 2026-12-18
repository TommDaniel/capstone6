//! Word-level helpers shared by the hashing embedder, the keyword bonus of the hybrid search and
//! the chunker: lowercase, accent folding, Portuguese stopwords and a light prefix stemmer.

/// Words that carry no meaning for retrieval (most frequent Portuguese function words + a few English).
const STOPWORDS: [&str; 64] = [
    "a", "o", "e", "as", "os", "de", "da", "do", "das", "dos", "em", "na", "no", "nas", "nos", "um", "uma", "uns",
    "umas", "para", "pra", "por", "com", "sem", "que", "se", "ao", "aos", "mais", "mas", "como", "ou", "ser", "sao",
    "foi", "tem", "ter", "isso", "esse", "essa", "este", "esta", "qual", "quais", "quando", "onde", "eu", "voce",
    "ele", "ela", "nao", "sim", "meu", "minha", "seu", "sua", "the", "of", "and", "to", "in", "is", "for", "on",
];

/// Prefix length of the light stemmer: "reembolsos" and "reembolso" become the same key.
const STEM_CHARS: usize = 6;

/// Folds the accents used in Portuguese so "política" and "politica" are the same word.
pub fn fold(character: char) -> char {
    match character {
        'á' | 'à' | 'â' | 'ã' | 'ä' => 'a',
        'é' | 'è' | 'ê' | 'ë' => 'e',
        'í' | 'ì' | 'î' | 'ï' => 'i',
        'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
        'ú' | 'ù' | 'û' | 'ü' => 'u',
        'ç' => 'c',
        other => other,
    }
}

/// Lowercased, accent-folded words (letters and digits only), in order, stopwords included.
pub fn words(text: &str) -> Vec<String> {
    text.to_lowercase()
        .chars()
        .map(fold)
        .collect::<String>()
        .split(|character: char| !character.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(str::to_owned)
        .collect()
}

/// The meaningful words, stemmed: no stopwords, no single letters.
pub fn keywords(text: &str) -> Vec<String> {
    words(text)
        .into_iter()
        .filter(|word| word.chars().count() > 1 && !STOPWORDS.contains(&word.as_str()))
        .map(|word| word.chars().take(STEM_CHARS).collect())
        .collect()
}

/// Share of the query's distinct keywords found in the text (0..1). The "keyword" half of the hybrid search.
pub fn keyword_coverage(query: &str, text: &str) -> f64 {
    let mut wanted = keywords(query);
    wanted.sort();
    wanted.dedup();

    if wanted.is_empty() {
        return 0.0;
    }

    let present = keywords(text);
    let found = wanted.iter().filter(|word| present.contains(word)).count();

    found as f64 / wanted.len() as f64
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn words_are_lowercased_and_accent_folded() {
        assert_eq!(
            words("Política de REEMBOLSO: 30 dias!"),
            vec!["politica", "de", "reembolso", "30", "dias"]
        );
    }

    #[test]
    fn keywords_drop_stopwords_and_stem() {
        assert_eq!(keywords("Qual é o prazo dos reembolsos?"), vec!["prazo", "reembo"]);
    }

    #[test]
    fn coverage_counts_distinct_query_keywords_found() {
        assert_eq!(
            keyword_coverage("prazo do reembolso", "O reembolso tem prazo de 30 dias."),
            1.0
        );
        assert_eq!(
            keyword_coverage("prazo do reembolso", "O prazo de entrega é curto."),
            0.5
        );
        assert_eq!(keyword_coverage("de o a", "qualquer coisa"), 0.0);
    }
}
