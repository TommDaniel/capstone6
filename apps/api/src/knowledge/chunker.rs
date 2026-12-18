//! Splits a document into overlapping chunks for RAG (ADR 0009). Sizes are counted in words, a
//! cheap and tokenizer-free proxy: ~380 words ≈ 500 tokens and ~40 words ≈ 50 tokens of overlap
//! for Portuguese text. Paragraphs are kept whole whenever they fit, so a chunk rarely cuts an idea.

/// Upper bound of a chunk (≈ 500 tokens).
pub const MAX_WORDS: usize = 380;
/// Words repeated from the end of a chunk at the start of the next (≈ 50 tokens).
pub const OVERLAP_WORDS: usize = 40;
/// A paragraph longer than this is cut into pieces of this size (room left for the overlap).
const PIECE_WORDS: usize = MAX_WORDS - OVERLAP_WORDS;

pub fn chunk(text: &str) -> Vec<String> {
    let mut chunks = Vec::new();
    let mut current: Vec<String> = Vec::new();
    let mut current_words = 0;

    for piece in pieces(text) {
        let words = word_count(&piece);

        if current_words + words > MAX_WORDS && current_words > 0 {
            let done = current.join("\n\n");
            let tail = last_words(&done, OVERLAP_WORDS);
            current_words = word_count(&tail);
            current = vec![tail];
            chunks.push(done);
        }

        current_words += words;
        current.push(piece);
    }

    if !current.is_empty() {
        chunks.push(current.join("\n\n"));
    }

    chunks
}

/// Paragraphs (split on blank lines), each cut into `PIECE_WORDS` windows when too long.
fn pieces(text: &str) -> Vec<String> {
    text.split("\n\n")
        .map(|paragraph| paragraph.split_whitespace().collect::<Vec<_>>())
        .filter(|words| !words.is_empty())
        .flat_map(|words| {
            words
                .chunks(PIECE_WORDS)
                .map(|window| window.join(" "))
                .collect::<Vec<_>>()
        })
        .collect()
}

fn word_count(text: &str) -> usize {
    text.split_whitespace().count()
}

fn last_words(text: &str, count: usize) -> String {
    let words: Vec<&str> = text.split_whitespace().collect();

    words[words.len().saturating_sub(count)..].join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn numbered(from: usize, to: usize) -> String {
        (from..to).map(|n| format!("w{n}")).collect::<Vec<_>>().join(" ")
    }

    #[test]
    fn a_short_text_is_one_chunk_with_its_paragraphs() {
        let chunks = chunk("Primeiro parágrafo.\n\n\n\nSegundo   parágrafo.");

        assert_eq!(chunks, vec!["Primeiro parágrafo.\n\nSegundo parágrafo."]);
    }

    #[test]
    fn blank_text_has_no_chunks() {
        assert!(chunk(" \n\n \n").is_empty());
    }

    #[test]
    fn paragraphs_are_packed_and_never_split_when_they_fit() {
        let paragraph = numbered(0, 200);
        let text = [paragraph.clone(), paragraph.clone(), paragraph].join("\n\n");

        let chunks = chunk(&text);

        assert_eq!(chunks.len(), 3);
        assert!(chunks.iter().all(|chunk| word_count(chunk) <= MAX_WORDS));
        assert!(chunks[1].ends_with("w199"));
    }

    #[test]
    fn consecutive_chunks_overlap() {
        let text = [numbered(0, 300), numbered(300, 600)].join("\n\n");

        let chunks = chunk(&text);

        assert_eq!(chunks.len(), 2);
        assert!(chunks[1].starts_with("w260 w261"), "{}", &chunks[1][..40]);
        assert!(chunks[0].ends_with("w299"));
    }

    #[test]
    fn a_huge_paragraph_is_cut_into_bounded_windows() {
        let chunks = chunk(&numbered(0, 1000));

        assert_eq!(chunks.len(), 3);
        assert!(chunks.iter().all(|chunk| word_count(chunk) <= MAX_WORDS));
        assert!(chunks[2].ends_with("w999"));
    }
}
