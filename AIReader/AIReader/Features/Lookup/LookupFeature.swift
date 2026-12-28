import ComposableArchitecture
import Foundation

/// One word lookup: what the book was prepared with for this very place, then
/// the cache, otherwise ask the explainer; and store the answer. The
/// dictionary's own entry for the lemma comes with it, so the reader can see
/// what the answer was drawn from; from here the word can be X-rayed in the
/// book or talked over with the model. When the model cannot be asked, the
/// dictionaries answer alone.
@Reducer
struct LookupFeature {
    @Reducer
    enum Path {
        case entry(DictionaryEntryFeature)
        case xray(XRayFeature)
        case chat(ChatFeature)
    }

    @ObservableState
    struct State: Equatable, Identifiable {
        let id: UUID
        let context: LookupContext
        /// What the model may search while explaining; none from a screen
        /// with no book open.
        let scope: ReadingScope
        var explanation: WordExplanation?
        /// The articles under the lemma; empty when the dictionary has no such
        /// headword, as after a guess. Without an explanation, what the
        /// dictionaries have for the word itself.
        var entry: [DictionaryLookup.Article] = []
        var errorMessage: String?
        var path = StackState<Path.State>()

        init(id: UUID, context: LookupContext, scope: ReadingScope = .none) {
            self.id = id
            self.context = context
            self.scope = scope
        }
    }

    enum Action {
        case task
        case explained(WordExplanation, entry: [DictionaryLookup.Article])
        case failed(String, entry: [DictionaryLookup.Article])
        case speakTapped(String)
        case doneTapped
        case entryTapped
        case xrayTapped
        case askTapped
        case path(StackActionOf<Path>)
        case delegate(Delegate)

        enum Delegate: Equatable {
            case jump(BookPosition)
        }
    }

    @Dependency(\.lookupCacheClient) var cache
    @Dependency(\.dictionaryClient) var dictionary
    @Dependency(\.dismiss) var dismiss
    @Dependency(\.preparedWordsClient) var preparedWords
    @Dependency(\.speechClient) var speech
    @Dependency(\.wordExplainerClient) var explainer

    var body: some ReducerOf<Self> {
        Reduce { state, action in
            switch action {
            case .task:
                guard state.explanation == nil else { return .none }
                let context = state.context
                let scope = state.scope
                return .run { send in
                    let cached = await cache.cached(context: context)
                    if let place = context.place, let prepared = await preparedWords.explanation(place: place) {
                        // The cache is also the list of words met: a prepared
                        // word joins it too.
                        if cached?.meaning != prepared.meaning {
                            await cache.save(context: context, explanation: prepared)
                        }
                        await send(.explained(prepared, entry: await dictionary.articles(lemma: prepared.headword)))
                        return
                    }
                    if let cached {
                        await send(.explained(cached, entry: await dictionary.articles(lemma: cached.lemma)))
                        return
                    }
                    do {
                        let explanation = try await explainer.explain(
                            word: context.word,
                            sentence: context.sentence,
                            scope: scope
                        )
                        await cache.save(context: context, explanation: explanation)
                        await send(.explained(explanation, entry: await dictionary.articles(lemma: explanation.lemma)))
                    } catch is CancellationError {
                    } catch {
                        // Offline, or the model unreachable: the dictionaries,
                        // a book's own glossary among them, are on the device.
                        let lookup = await dictionary.lookup(context.word)
                        await send(.failed(error.localizedDescription, entry: lookup.articles))
                    }
                }

            case let .explained(explanation, entry):
                state.explanation = explanation
                state.entry = entry
                state.errorMessage = nil
                return .none

            case let .failed(message, entry):
                state.errorMessage = message
                state.entry = entry
                return .none

            case let .speakTapped(text):
                speech.speak(text: text, language: state.context.language)
                return .none

            case .doneTapped:
                return .run { _ in await dismiss() }

            case .entryTapped:
                guard let explanation = state.explanation, !state.entry.isEmpty else { return .none }
                state.path.append(.entry(DictionaryEntryFeature.State(
                    lemma: explanation.lemma,
                    articles: state.entry,
                    sense: explanation.reference?.sense
                )))
                return .none

            case .xrayTapped:
                state.path.append(.xray(XRayFeature.State(term: state.context.word, scope: state.scope)))
                return .none

            case .askTapped:
                guard let explanation = state.explanation else { return .none }
                state.path.append(.chat(.aboutWord(state.context, explanation: explanation, scope: state.scope)))
                return .none

            case let .path(.element(id: _, action: .xray(.delegate(.jump(position))))):
                return .send(.delegate(.jump(position)))

            case let .path(.element(id: _, action: .xray(.delegate(.ask(chat))))):
                state.path.append(.chat(chat))
                return .none

            case .path, .delegate:
                return .none
            }
        }
        .forEach(\.path, action: \.path)
    }
}

extension LookupFeature.Path.State: Equatable {}
