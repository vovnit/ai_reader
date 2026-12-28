import Foundation

/// Where in a book a word stands, for looking it up in what the book was
/// prepared with.
struct WordPlace: Equatable, Sendable {
    /// The book's folder.
    var folder: String
    var chapter: Int
    /// The chapter's text, and the word's range in it, in UTF-16 units.
    var text: String
    var range: NSRange
}

/// What a prepared book says about the words of one chapter: each entry is an
/// expression of one to four words with its meaning, at its own place, so the
/// same word elsewhere can mean something else. The files are made by the web
/// app's `tools/prepare.mjs` and travel inside the EPUB. The reader of them is
/// the other apps' `PreparedChapter`, rule for rule.
///
/// A place is a paragraph and a range in its letters. The apps count
/// characters differently, keep spaces differently and split words
/// differently, but they agree on a paragraph's letters and digits.
struct PreparedChapter: Decodable, Sendable {
    struct Paragraph: Decodable, Sendable {
        let letters: String
        let entries: [Entry]
    }

    struct Entry: Decodable, Sendable {
        /// The letters each part of the expression covers, from and to.
        let at: [[Int]]
        let lemma: String
        let form_note: String
        let meaning: String
        let dictionary: DictionaryReference?
    }

    let paragraphs: [Paragraph]

    /// Where a chapter's file is in the EPUB.
    static func path(_ chapter: Int) -> String {
        "META-INF/aireader-words/\(chapter).json"
    }

    /// The explanation for the word at a range of the chapter's text, or nil
    /// when the file has none.
    func explanation(in text: String, at range: NSRange) -> WordExplanation? {
        guard let word = Range(range, in: text), !word.isEmpty else { return nil }
        // The HTML import keeps a line break as U+2028, where the other apps
        // end the paragraph.
        let start = text[..<word.lowerBound].lastIndex(where: \.isNewline).map(text.index(after:)) ?? text.startIndex
        let end = text[word.lowerBound...].firstIndex(where: \.isNewline) ?? text.endIndex
        let letters = Self.letters(of: text[start..<end])
        let alike = paragraphs.filter { $0.letters == letters }
        guard !letters.isEmpty, !alike.isEmpty else { return nil }
        // “— Oui.” may stand in a chapter many times; the first here is the
        // first there.
        let before = alike.count > 1
            ? text[..<start].split(whereSeparator: \.isNewline).count { Self.letters(of: $0) == letters }
            : 0
        let from = Self.letters(of: text[start..<word.lowerBound]).unicodeScalars.count
        let to = from + Self.letters(of: text[word]).unicodeScalars.count
        let entry = alike[min(before, alike.count - 1)].entries.first { entry in
            entry.at.contains { $0.count == 2 && $0[0] < to && from < $0[1] }
        }
        // Written from the book itself, not guessed for want of a dictionary
        // entry.
        return entry.map {
            WordExplanation(
                lemma: $0.lemma,
                formNote: $0.form_note,
                meaning: $0.meaning,
                guessed: false,
                confidence: 1,
                reference: $0.dictionary
            )
        }
    }

    /// A text's letters and digits alone.
    private static func letters(of text: Substring) -> String {
        var letters = String.UnicodeScalarView()
        for scalar in text.unicodeScalars {
            switch scalar.properties.generalCategory {
            case .uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter,
                 .decimalNumber, .letterNumber, .otherNumber:
                letters.append(scalar)
            default:
                break
            }
        }
        return String(letters)
    }
}
