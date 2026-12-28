#include "PreparedWords.hpp"

#include "../Domain/Reading/PreparedChapter.hpp"
#include "../Support/ZipArchive.hpp"

#include <mutex>

namespace PreparedWords {

namespace {

std::optional<PreparedChapter> read(const WordPlace& place) {
    auto archive = ZipArchive::open(place.bookPath);
    auto json = archive ? archive->contents(PreparedChapter::path(place.chapter)) : std::nullopt;
    return json ? PreparedChapter::parse(*json) : std::nullopt;
}

}  // namespace

std::optional<WordExplanation> explanation(const WordPlace& place) {
    // The chapter last asked about, so only its first word waits for the
    // file. A failure is not kept: the book may be being copied over.
    static std::mutex mutex;
    static std::string path;
    static int number = -1;
    static std::optional<PreparedChapter> chapter;

    std::lock_guard<std::mutex> lock(mutex);
    if (!chapter || path != place.bookPath || number != place.chapter) {
        chapter = read(place);
        path = place.bookPath;
        number = place.chapter;
    }
    return chapter ? chapter->explanation(place.text, place.start, place.end) : std::nullopt;
}

}  // namespace PreparedWords
