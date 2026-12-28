#pragma once

#include <string>

/// Where in a book a word stands, for looking it up in what the book was
/// prepared with.
struct WordPlace {
    /// The book's EPUB.
    std::string bookPath;
    int chapter = 0;
    /// The chapter's text, and the word's byte range in it.
    std::string text;
    int start = 0;
    int end = 0;
};
