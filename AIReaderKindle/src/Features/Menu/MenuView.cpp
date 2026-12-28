#include "MenuView.hpp"

#include "../../Domain/AI/ChatPrompt.hpp"
#include "../Chat/ChatView.hpp"
#include "../Common/Bookworm.hpp"
#include "../Common/Navigator.hpp"
#include "../Common/Widgets.hpp"
#include "../Contents/ContentsView.hpp"
#include "../Glossary/GlossaryView.hpp"
#include "../Reader/ReaderFeature.hpp"
#include "../Search/SearchView.hpp"
#include "../Words/WordsView.hpp"
#include "../XRay/XRayView.hpp"
#include "DisplayView.hpp"

#include <cmath>

namespace MenuView {

namespace {

/// How far the bookworm has got, in figures and in person.
GtkWidget* progress(const ReaderFeature& reader) {
    std::string percent = std::to_string(std::lround(reader.progress() * 100)) + "%";
    GtkWidget* line = gtk_hbox_new(FALSE, Widgets::px(16));
    GtkWidget* number = Widgets::markup(Widgets::sized(Widgets::px(40), "<b>" + percent + "</b>"), 0, false);
    gtk_box_pack_start(GTK_BOX(line), number, FALSE, FALSE, 0);
    gtk_box_pack_start(GTK_BOX(line), Bookworm::create(reader.progress(), 6), TRUE, TRUE, 0);
    return line;
}

}  // namespace

void open(Env& env, Navigator& navigator, ReaderFeature& reader, const ReaderLink& link) {
    GtkWidget* box = gtk_vbox_new(FALSE, Widgets::px(12));
    gtk_container_set_border_width(GTK_CONTAINER(box), Widgets::px(14));
    gtk_box_pack_start(GTK_BOX(box), progress(reader), FALSE, FALSE, 0);

    // Two to a row: every choice in sight at once, each wide enough to hit
    // without looking.
    GtkWidget* grid = gtk_table_new(4, 2, TRUE);
    gtk_table_set_row_spacings(GTK_TABLE(grid), Widgets::px(10));
    gtk_table_set_col_spacings(GTK_TABLE(grid), Widgets::px(10));
    gtk_box_pack_start(GTK_BOX(box), grid, FALSE, FALSE, 0);
    guint count = 0;
    auto add = [&](const std::string& label, const std::string& detail, Widgets::Action action) {
        GtkWidget* text = Widgets::markup("<b>" + Widgets::escape(label) + "</b>\n" + Widgets::small(Widgets::escape(detail)));
        gtk_misc_set_alignment(GTK_MISC(text), 0, 0.5);
        GtkWidget* button = Widgets::contentButton(text, std::move(action));
        gtk_widget_set_size_request(button, -1, Widgets::px(72));
        gtk_table_attach_defaults(GTK_TABLE(grid), button, count % 2, count % 2 + 1, count / 2, count / 2 + 1);
        ++count;
    };

    long long bookId = reader.book().id;
    std::string page = reader.pageText();
    // A search covers the group when the book is in one.
    auto group = reader.group();
    std::string covers = group
        ? "the " + std::to_string(reader.corpus()->books().size()) + " books of “" + group->name + "”"
        : "this book";
    ChatView::Seed pageSeed{
        ChatPrompt::pageContext(page),
        "Ask about this page — a sentence you can’t parse, a word’s role, what is going on.",
        link.scope,
    };

    add("Contents", std::to_string(reader.chapterCount()) + " chapters", [&navigator, &reader, link] { ContentsView::open(navigator, reader, link); });
    add("Lookups", "Words you have tapped", [&env, &navigator, bookId] { WordsView::open(env, navigator, bookId); });
    add("Search", group ? "All books of the group" : "Every page of the book", [&navigator, link, covers] { SearchView::open(navigator, link, covers); });
    add("X-ray", "Who is who, so far", [&env, &navigator, link] { XRayView::ask(env, navigator, link); });
    add("Ask about this page", "A chat with the model", [&env, &navigator, pageSeed] { ChatView::open(env, navigator, pageSeed); });
    add("Display", "Size, face, spacing", [&env, &navigator, &reader] { DisplayView::open(env, navigator, reader); });
    add("Offline glossary", "Lookups without Wi-Fi", [&env, &navigator, &reader] { GlossaryView::open(env, navigator, reader); });
    add("Close book", "Back to the library", [&navigator] { navigator.popToRoot(); });

    navigator.push(Widgets::screen(reader.book().title, Widgets::scrolled(box), [&navigator] { navigator.pop(); }));
}

}  // namespace MenuView
