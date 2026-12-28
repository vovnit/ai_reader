#include "LibraryView.hpp"

#include "../Common/Navigator.hpp"
#include "../../Services/BookImporter.hpp"
#include "../../Services/Paths.hpp"
#include "../../Support/Files.hpp"
#include "../Common/Bookworm.hpp"
#include "../Common/Theme.hpp"
#include "../Common/Widgets.hpp"
#include "../FilePicker/FilePickerView.hpp"
#include "../Reader/ReaderView.hpp"
#include "../Settings/SettingsView.hpp"
#include "../Words/WordsView.hpp"
#include "CoverView.hpp"
#include "GroupView.hpp"
#include "LibraryFeature.hpp"

namespace LibraryView {

namespace {

const int columns = 3;

/// A cover with a line or two under it and one button beside them.
GtkWidget* tile(GtkWidget* cover, const std::string& title, const std::string& detail, GtkWidget* more) {
    GtkWidget* caption = gtk_vbox_new(FALSE, 0);
    for (const auto& line : {"<b>" + Widgets::escape(title) + "</b>", Widgets::escape(detail)}) {
        GtkWidget* label = Widgets::markup(Widgets::small(line), 0, false);
        gtk_label_set_ellipsize(GTK_LABEL(label), PANGO_ELLIPSIZE_END);
        gtk_box_pack_start(GTK_BOX(caption), label, FALSE, FALSE, 0);
    }
    GtkWidget* foot = gtk_hbox_new(FALSE, 0);
    gtk_box_pack_start(GTK_BOX(foot), caption, TRUE, TRUE, Widgets::px(4));
    gtk_box_pack_end(GTK_BOX(foot), more, FALSE, FALSE, 0);

    // As wide as the cover, whatever the caption would like.
    GtkWidget* box = gtk_vbox_new(FALSE, Widgets::px(4));
    gtk_box_pack_start(GTK_BOX(box), cover, FALSE, FALSE, 0);
    gtk_box_pack_start(GTK_BOX(box), foot, FALSE, FALSE, 0);
    GtkWidget* centred = gtk_alignment_new(0.5, 0, 0, 0);
    gtk_container_add(GTK_CONTAINER(centred), box);
    return centred;
}

void remove(Navigator& navigator, LibraryFeature& feature, const Book& book) {
    if (!feature.isInCloud(book)) {
        Widgets::confirm(navigator.window(), "Remove “" + book.title + "”?",
                         "The book file is deleted. Words looked up in it are kept.", "Remove",
                         [&feature, book] { feature.remove(book); });
        return;
    }
    const std::string here = "From this device only";
    const std::string everywhere = "From this device and the sync folder";
    Widgets::picker(navigator, "Remove “" + book.title + "”", {here, everywhere}, "",
        [&feature, book, here](const std::string& choice) {
            if (choice == here) feature.remove(book);
            else feature.removeEverywhere(book);
        });
}

GtkWidget* bookTile(Env& env, Navigator& navigator, LibraryFeature& feature, const Book& book) {
    GtkWidget* cover = Widgets::contentButton(CoverView::create(book.title, book.path),
                                              [&env, &navigator, book] { ReaderView::open(env, navigator, book); });
    Theme::styleCover(cover);
    GtkWidget* more = Widgets::glyphButton("•••", [&navigator, &feature, book] {
        const std::string group = "Put in a group";
        Widgets::picker(navigator, book.title, {group, "Remove"}, "",
            [&navigator, &feature, book, group](const std::string& choice) {
                if (choice == group) GroupView::pick(navigator, feature, book);
                else remove(navigator, feature, book);
            });
    }, true);
    return tile(cover, book.title, book.author, more);
}

/// A book in the sync folder only: a tap on its broken outline fetches it.
GtkWidget* cloudTile(Navigator& navigator, LibraryFeature& feature, const std::string& name) {
    std::string title = Files::stem(name);
    bool downloading = feature.isDownloading(name);
    GtkWidget* cover = Widgets::contentButton(CoverView::blank(title), [&feature, name] {
        // Later, as the shelf is built anew and this button with it.
        Widgets::later([&feature, name] { feature.download(name); });
    });
    Theme::styleCover(cover);
    Theme::setDashed(cover);
    gtk_widget_set_sensitive(cover, !downloading);
    GtkWidget* remove = Widgets::glyphButton("✕", [&navigator, &feature, name, title] {
        Widgets::confirm(navigator.window(), "Delete “" + title + "” from the sync folder?",
                         "Devices that already have it keep their copy.", "Delete",
                         [&feature, name] { feature.removeRemote(name); });
    }, true);
    return tile(cover, title, downloading ? "Downloading…" : "Tap to download", remove);
}

/// Tiles in rows; a short last row leaves its places empty.
void shelve(GtkWidget* list, const std::vector<GtkWidget*>& tiles) {
    GtkWidget* row = nullptr;
    size_t places = (tiles.size() + columns - 1) / columns * columns;
    for (size_t i = 0; i < places; ++i) {
        if (i % columns == 0) {
            row = gtk_hbox_new(TRUE, Widgets::px(10));
            gtk_box_pack_start(GTK_BOX(list), row, FALSE, FALSE, Widgets::px(5));
        }
        GtkWidget* place = i < tiles.size() ? tiles[i] : gtk_vbox_new(FALSE, 0);
        gtk_box_pack_start(GTK_BOX(row), place, TRUE, TRUE, 0);
    }
}

/// The line above a group's books: its name, and the way to dissolve it.
GtkWidget* heading(Navigator& navigator, LibraryFeature& feature, const BookGroup& group, size_t count) {
    std::string text = "<b>" + Widgets::escape(group.name) + "</b>  "
        + Widgets::small(std::to_string(count) + (count == 1 ? " book" : " books"));
    GtkWidget* caption = Widgets::markup(text);
    GtkWidget* dissolve = Widgets::glyphButton("✕", [&navigator, &feature, group] {
        Widgets::confirm(navigator.window(), "Dissolve “" + group.name + "”?",
                         "The books stay on the shelf, on their own.", "Dissolve",
                         [&feature, group] { feature.dissolve(group); });
    }, true);
    GtkWidget* line = gtk_hbox_new(FALSE, Widgets::px(4));
    gtk_box_pack_start(GTK_BOX(line), caption, TRUE, TRUE, Widgets::px(4));
    gtk_box_pack_end(GTK_BOX(line), dissolve, FALSE, FALSE, 0);
    return line;
}

void addBook(Navigator& navigator, LibraryFeature& feature) {
    FilePickerView::open(navigator, "Add a book",
        [](const std::string& path) {
            return Files::extension(path) == "epub" || Files::extension(path) == "pdf" || BookImporter::reads(path);
        },
        [&navigator, &feature](const std::string& path) {
            std::string error = feature.add(path);
            if (!error.empty()) Widgets::alert(navigator.window(), "Couldn’t add the book", error);
        });
}

}  // namespace

void open(Env& env, Navigator& navigator) {
    auto* feature = new LibraryFeature(env);
    GtkWidget* list = gtk_vbox_new(FALSE, 0);
    gtk_container_set_border_width(GTK_CONTAINER(list), Widgets::px(8));

    auto render = [&env, &navigator, feature, list] {
        GList* children = gtk_container_get_children(GTK_CONTAINER(list));
        for (GList* child = children; child; child = child->next) gtk_widget_destroy(GTK_WIDGET(child->data));
        g_list_free(children);
        if (feature->books().empty() && feature->cloudBooks().empty()) {
            GtkWidget* worm = gtk_alignment_new(0, 0, 0, 0);
            gtk_container_add(GTK_CONTAINER(worm), Bookworm::create(0, 9));
            gtk_box_pack_start(GTK_BOX(list), worm, FALSE, FALSE, Widgets::px(12));
            gtk_box_pack_start(GTK_BOX(list), Widgets::markup(
                Widgets::big("<b>The bookworm is hungry.</b>") + "\n\nTap Add to pick a book on this device: <tt>.epub</tt>, "
                "<tt>.pdf</tt>, <tt>.fb2</tt>, <tt>.txt</tt> or <tt>.html</tt>. Or copy EPUBs into\n<tt>"
                + Widgets::escape(Paths::books()) + "</tt>\nand choose Refresh."), FALSE, FALSE, 0);
        }
        auto shelveBooks = [&](long long groupId) {
            std::vector<GtkWidget*> tiles;
            for (const auto& book : feature->booksIn(groupId)) tiles.push_back(bookTile(env, navigator, *feature, book));
            shelve(list, tiles);
        };
        // Each group under its name, then the books in none.
        for (const auto& group : feature->groups()) {
            gtk_box_pack_start(GTK_BOX(list), heading(navigator, *feature, group, feature->booksIn(group.id).size()), FALSE, FALSE, 0);
            shelveBooks(group.id);
            gtk_box_pack_start(GTK_BOX(list), Widgets::separator(), FALSE, FALSE, Widgets::px(4));
        }
        shelveBooks(0);
        // Then the books in the sync folder that are not here.
        if (!feature->cloudBooks().empty()) {
            gtk_box_pack_start(GTK_BOX(list), Widgets::markup("<b>In the sync folder</b>"), FALSE, FALSE, Widgets::px(6));
            std::vector<GtkWidget*> tiles;
            for (const auto& name : feature->cloudBooks()) tiles.push_back(cloudTile(navigator, *feature, name));
            shelve(list, tiles);
        }
        gtk_widget_show_all(list);
    };
    feature->onChange = render;
    feature->onFailure = [&navigator](const std::string& title, const std::string& message) {
        Widgets::alert(navigator.window(), title, message);
    };

    auto more = [&env, &navigator, feature] {
        const std::string refresh = "Refresh", settings = "Settings";
        Widgets::picker(navigator, "AIReader", {refresh, settings, "Exit"}, "",
            [&env, &navigator, feature, refresh, settings](const std::string& choice) {
                if (choice == refresh) feature->refresh();
                else if (choice == settings) SettingsView::open(env, navigator);
                else gtk_main_quit();
            });
    };
    std::vector<GtkWidget*> actions = {
        Widgets::glyphButton("•••", more, true),
        Widgets::button("Words", [&env, &navigator] { WordsView::open(env, navigator, 0); }),
        Widgets::button("Add", [&navigator, feature] { addBook(navigator, *feature); }),
    };
    GtkWidget* screen = Widgets::screen("Library", Widgets::scrolled(list), nullptr, actions);
    Widgets::own(screen, feature);
    // The folders may have changed while a book was open, and a book just
    // closed has a place worth sending on.
    Navigator::onReturn(screen, [feature] {
        feature->refresh();
        feature->sync();
    });
    navigator.push(screen);
}

}  // namespace LibraryView
