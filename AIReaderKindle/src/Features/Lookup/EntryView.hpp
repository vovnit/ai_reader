#pragma once

#include "../../Domain/Dictionary/DictionaryLookup.hpp"

#include <gtk/gtk.h>

#include <string>
#include <vector>

class Navigator;

/// A dictionary entry as the dictionary has it: every article under the
/// headword, sense by sense, and which dictionary each came from. `here` is
/// the sense the word has in its place, shown in bold; "" when not known.
namespace EntryView {

void open(Navigator& navigator, const std::string& lemma, const std::vector<DictionaryLookup::Article>& articles, const std::string& here);

/// The articles alone, for a screen that shows them among other things.
GtkWidget* articles(const std::vector<DictionaryLookup::Article>& articles, const std::string& here = "");

}  // namespace EntryView
