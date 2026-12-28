#include "EntryView.hpp"

#include "../Common/Navigator.hpp"
#include "../Common/Widgets.hpp"

namespace EntryView {

GtkWidget* articles(const std::vector<DictionaryLookup::Article>& articles, const std::string& here) {
    GtkWidget* box = gtk_vbox_new(FALSE, Widgets::px(10));
    auto add = [&](GtkWidget* widget) { gtk_box_pack_start(GTK_BOX(box), widget, FALSE, FALSE, 0); };

    for (size_t i = 0; i < articles.size(); ++i) {
        const auto& article = articles[i];
        if (i > 0) add(Widgets::separator());
        std::string head = "<b>" + Widgets::escape(article.lemma) + "</b>";
        if (!article.partOfSpeech.empty()) head += "  " + Widgets::small(Widgets::escape(article.partOfSpeech));
        add(Widgets::markup(head));
        for (size_t n = 0; n < article.senses.size(); ++n) {
            std::string sense = std::to_string(n + 1) + ".  " + article.senses[n];
            add(article.senses[n] == here ? Widgets::markup("<b>" + Widgets::escape(sense) + "</b>") : Widgets::label(sense));
        }
        if (!article.source.empty()) add(Widgets::markup(Widgets::small(Widgets::escape(article.source))));
    }
    return box;
}

void open(Navigator& navigator, const std::string& lemma, const std::vector<DictionaryLookup::Article>& entry, const std::string& here) {
    GtkWidget* box = articles(entry, here);
    gtk_container_set_border_width(GTK_CONTAINER(box), Widgets::px(12));
    navigator.push(Widgets::screen(lemma, Widgets::scrolled(box), [&navigator] { navigator.pop(); }));
}

}  // namespace EntryView
