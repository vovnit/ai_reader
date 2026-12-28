#include "PreparedChapter.hpp"

#include "../../Support/Text.hpp"

#include <glib.h>

#include <algorithm>

namespace {

/// A text's letters and digits alone.
std::string lettersOf(const std::string& text) {
    std::string letters;
    for (const char* p = text.c_str(); *p; p = g_utf8_next_char(p)) {
        if (g_unichar_isalnum(g_utf8_get_char(p))) letters.append(p, g_utf8_next_char(p) - p);
    }
    return letters;
}

int letterCount(const std::string& text) {
    return static_cast<int>(g_utf8_strlen(lettersOf(text).c_str(), -1));
}

}  // namespace

std::string PreparedChapter::path(int chapter) {
    return "META-INF/aireader-words/" + std::to_string(chapter) + ".json";
}

std::optional<PreparedChapter> PreparedChapter::parse(const std::string& text) {
    auto json = Json::parse(text);
    if (!json || !json->at("paragraphs").isArray()) return std::nullopt;
    PreparedChapter chapter;
    for (const auto& item : json->at("paragraphs").items()) {
        Paragraph paragraph{item.at("letters").string(), {}};
        for (const auto& given : item.at("entries").items()) {
            Entry entry;
            for (const auto& range : given.at("at").items()) {
                entry.at.push_back({static_cast<int>(range.at(0).number()), static_cast<int>(range.at(1).number())});
            }
            // Written from the book itself, not guessed for want of a
            // dictionary entry.
            entry.explanation = {given.at("lemma").string(), given.at("form_note").string(), given.at("meaning").string(), false, 1};
            const Json& dictionary = given.at("dictionary");
            if (dictionary.isObject()) {
                entry.explanation.reference = DictionaryReference{dictionary.at("word").string(), dictionary.at("sense").string()};
            }
            paragraph.entries.push_back(std::move(entry));
        }
        chapter.paragraphs_.push_back(std::move(paragraph));
    }
    return chapter;
}

std::optional<WordExplanation> PreparedChapter::explanation(const std::string& text, int start, int end) const {
    if (start < 0 || end <= start || end > static_cast<int>(text.size())) return std::nullopt;
    size_t newline = start > 0 ? text.rfind('\n', start - 1) : std::string::npos;
    size_t paragraphStart = newline == std::string::npos ? 0 : newline + 1;
    size_t paragraphEnd = std::min(text.find('\n', start), text.size());
    std::string letters = lettersOf(text.substr(paragraphStart, paragraphEnd - paragraphStart));
    if (letters.empty()) return std::nullopt;

    std::vector<const Paragraph*> alike;
    for (const auto& paragraph : paragraphs_) {
        if (paragraph.letters == letters) alike.push_back(&paragraph);
    }
    if (alike.empty()) return std::nullopt;
    // “— Oui.” may stand in a chapter many times; the first here is the
    // first there.
    size_t before = 0;
    if (alike.size() > 1) {
        for (const auto& paragraph : Text::split(text.substr(0, paragraphStart), '\n')) {
            if (lettersOf(paragraph) == letters) ++before;
        }
    }
    int from = letterCount(text.substr(paragraphStart, start - paragraphStart));
    int to = from + letterCount(text.substr(start, end - start));
    for (const auto& entry : alike[std::min(before, alike.size() - 1)]->entries) {
        for (const auto& [first, last] : entry.at) {
            if (first < to && from < last) return entry.explanation;
        }
    }
    return std::nullopt;
}
