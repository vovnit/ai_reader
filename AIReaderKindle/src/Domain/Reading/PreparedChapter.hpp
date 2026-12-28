#pragma once

#include "../AI/WordExplanation.hpp"

#include <optional>
#include <string>
#include <utility>
#include <vector>

/// What a prepared book says about the words of one chapter: each entry is
/// an expression of one to four words with its meaning, at its own place, so
/// the same word elsewhere can mean something else. The files are made by the
/// web app's `tools/prepare.mjs` and travel inside the EPUB. The reader of
/// them is the other apps' `PreparedChapter`, rule for rule.
///
/// A place is a paragraph and a range in its letters. The apps count
/// characters differently, keep spaces differently and split words
/// differently, but they agree on a paragraph's letters and digits.
class PreparedChapter {
public:
    /// Where a chapter's file is in the EPUB.
    static std::string path(int chapter);
    /// Nothing when the JSON is not such a file.
    static std::optional<PreparedChapter> parse(const std::string& json);

    /// The explanation for the word at bytes `start`..`end` of the chapter's
    /// text, or nothing when the file has none.
    std::optional<WordExplanation> explanation(const std::string& text, int start, int end) const;

private:
    struct Entry {
        /// The letters each part of the expression covers.
        std::vector<std::pair<int, int>> at;
        WordExplanation explanation;
    };
    struct Paragraph {
        std::string letters;
        std::vector<Entry> entries;
    };
    std::vector<Paragraph> paragraphs_;
};
