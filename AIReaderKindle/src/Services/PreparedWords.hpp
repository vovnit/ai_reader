#pragma once

#include "../Domain/AI/WordExplanation.hpp"
#include "../Domain/Reading/WordPlace.hpp"

#include <optional>

/// The explanations a prepared book carries in its EPUB, read a chapter at a
/// time: `Domain/Reading/PreparedChapter.hpp` says how.
namespace PreparedWords {

/// Nothing when the book was not prepared or skips the word. Reads the EPUB,
/// so for a worker thread; safe from several at once.
std::optional<WordExplanation> explanation(const WordPlace& place);

}  // namespace PreparedWords
