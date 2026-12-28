#pragma once

#include "Common/Screen.hpp"
#include "Domain/Dictionary/DictionaryLookup.hpp"

#include <string>
#include <vector>

/// The dictionary's own articles for a lemma, as the explanation drew on them.
/// `here` is the sense the word has in its place, shown in bold; "" when not
/// known.
class EntryView : public Screen {
public:
    EntryView(Navigator& navigator, const std::string& lemma, const std::vector<DictionaryLookup::Article>& articles, const std::string& here);

    /// The articles alone, for a screen that shows them among other things.
    static QWidget* articles(const std::vector<DictionaryLookup::Article>& articles, const std::string& here = "");
};
