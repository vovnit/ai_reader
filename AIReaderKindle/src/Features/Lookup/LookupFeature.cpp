#include "LookupFeature.hpp"

#include "../../Services/ChatApi.hpp"
#include "../../Services/DictionaryDatabase.hpp"
#include "../../Services/PreparedWords.hpp"
#include "../../Services/WordExplainer.hpp"
#include "../../Support/Async.hpp"

LookupFeature::LookupFeature(Env& env, LookupContext context, ReadingScope scope)
    : env_(env), context_(std::move(context)), scope_(std::move(scope)) {}

void LookupFeature::start() {
    if (explanation_) return;
    // Read here rather than on a thread: it is one file on the device, kept
    // for the chapter's next words.
    auto prepared = context_.place ? PreparedWords::explanation(*context_.place) : std::nullopt;
    if (!prepared) return ask();
    explained(*prepared, DictionaryDatabase::shared().articlesFor(prepared->headword(), env_.packs.enabled()));
}

void LookupFeature::ask() {
    ToolRunner::Tools tools{scope_, env_.packs.enabled(), env_.settings.webSearch()};
    if (auto cached = env_.lookups.cached(context_)) {
        explanation_ = cached;
        entry_ = DictionaryDatabase::shared().articlesFor(cached->lemma, tools.packs);
        if (onChange) onChange();
        return;
    }

    struct Answer {
        std::optional<WordExplanation> explanation;
        std::vector<DictionaryLookup::Article> entry;
        std::string error;
    };
    AiSettings settings = env_.settings.ai();
    LookupContext context = context_;
    Async::run<Answer>(
        [context, settings, tools] {
            Answer answer;
            try {
                answer.explanation = WordExplainer::explain(context.word, context.sentence, settings, tools);
                answer.entry = DictionaryDatabase::shared().articlesFor(answer.explanation->lemma, tools.packs);
            } catch (const std::exception& failure) {
                answer.error = failure.what();
                // Offline, or the model unreachable: the dictionaries, a
                // book's own glossary among them, are on the device.
                answer.entry = DictionaryDatabase::shared().lookup(context.word, tools.packs).articles;
            }
            return answer;
        },
        [this](Answer answer) {
            if (answer.explanation) return explained(*answer.explanation, std::move(answer.entry));
            error_ = answer.error;
            entry_ = std::move(answer.entry);
            if (onChange) onChange();
        },
        alive_);
}

void LookupFeature::explained(const WordExplanation& explanation, std::vector<DictionaryLookup::Article> entry) {
    // The cache is also the list of words met: a prepared word joins it too,
    // but looking at it again does not make it new.
    auto cached = env_.lookups.cached(context_);
    if (!cached || cached->meaning != explanation.meaning) env_.lookups.save(context_, explanation);
    explanation_ = explanation;
    entry_ = std::move(entry);
    if (onChange) onChange();
}
