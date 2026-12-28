import ComposableArchitecture
import Foundation

/// The explanations a prepared book carries in its EPUB, unpacked with it and
/// read a chapter at a time: `PreparedChapter` says how.
@DependencyClient
struct PreparedWordsClient: Sendable {
    /// Nil when the book was not prepared or skips the word.
    var explanation: @Sendable (_ place: WordPlace) async -> WordExplanation? = { _ in nil }
}

extension PreparedWordsClient: DependencyKey {
    static var liveValue: Self {
        let reader = PreparedWordsReader()
        return Self(explanation: { await reader.explanation(at: $0) })
    }

    static let testValue = Self()
}

/// Keeps the chapter last asked about, so only its first word waits for the
/// file.
private actor PreparedWordsReader {
    private var file: URL?
    private var chapter: PreparedChapter?

    func explanation(at place: WordPlace) -> WordExplanation? {
        let wanted = BookStorage.directory(named: place.folder).appending(path: PreparedChapter.path(place.chapter))
        if file != wanted {
            file = wanted
            chapter = (try? Data(contentsOf: wanted)).flatMap { try? JSONDecoder().decode(PreparedChapter.self, from: $0) }
        }
        return chapter?.explanation(in: place.text, at: place.range)
    }
}

extension DependencyValues {
    var preparedWordsClient: PreparedWordsClient {
        get { self[PreparedWordsClient.self] }
        set { self[PreparedWordsClient.self] = newValue }
    }
}
