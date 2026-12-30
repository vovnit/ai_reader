#include "Pages.hpp"

#include "Swipe.hpp"
#include "Widgets.hpp"

#include <algorithm>
#include <string>
#include <vector>

namespace Pages {

namespace {

const char* const key = "aireader-pages";

struct State {
    GtkWidget* box;
    GtkWidget* viewport;
    GtkWidget* footer;
    GtkWidget* previous;
    GtkWidget* number;
    GtkWidget* next;
    guint pending = 0;

    ~State() { if (pending) g_source_remove(pending); }

    GtkAdjustment* adjustment() const { return gtk_viewport_get_vadjustment(GTK_VIEWPORT(viewport)); }
    GtkWidget* list() const { return gtk_bin_get_child(GTK_BIN(viewport)); }

    /// Where each page begins, in the list's own pixels.
    std::vector<int> starts() const {
        std::vector<int> result = {0};
        int height = viewport->allocation.height;
        GtkWidget* content = list();
        if (!content || height < 2) return result;
        int total = content->allocation.height;
        std::vector<GtkAllocation> rows;
        if (GTK_IS_VBOX(content)) {
            GList* children = gtk_container_get_children(GTK_CONTAINER(content));
            for (GList* child = children; child; child = child->next) rows.push_back(GTK_WIDGET(child->data)->allocation);
            g_list_free(children);
        }
        while (result.back() + height < total) {
            int start = result.back();
            // A row taller than the screen is read a screenful at a time,
            // a little of the last one kept in sight.
            int next = start + std::max(1, height - Widgets::px(32));
            for (const auto& row : rows) {
                if (row.y + row.height <= start + height) continue;
                if (row.y > start && row.y <= start + height) next = row.y;
                break;
            }
            result.push_back(next);
        }
        return result;
    }

    int current(const std::vector<int>& starts) const {
        double value = gtk_adjustment_get_value(adjustment());
        int page = 0;
        while (page + 1 < static_cast<int>(starts.size()) && std::min<double>(starts[page + 1], furthest()) <= value) ++page;
        return page;
    }

    double furthest() const {
        return std::max(0.0, gtk_adjustment_get_upper(adjustment()) - gtk_adjustment_get_page_size(adjustment()));
    }

    void show(double value) {
        gtk_adjustment_set_value(adjustment(), std::max(0.0, std::min(value, furthest())));
        update();
    }

    void turn(int by) {
        auto pages = starts();
        int page = std::max(0, std::min(current(pages) + by, static_cast<int>(pages.size()) - 1));
        show(pages[page]);
    }

    /// The footer is there only when the list does not fit without it.
    void update() {
        GtkWidget* content = list();
        if (!content) return;
        GtkRequisition wanted;
        gtk_widget_get_child_requisition(content, &wanted);
        bool fits = wanted.height <= box->allocation.height;
        if (fits) gtk_widget_hide(footer); else gtk_widget_show(footer);
        auto pages = starts();
        int page = current(pages);
        // Setting a label asks for another layout, which ends up back here.
        std::string text = std::to_string(page + 1) + " / " + std::to_string(pages.size());
        if (text != gtk_label_get_text(GTK_LABEL(number))) gtk_label_set_text(GTK_LABEL(number), text.c_str());
        gtk_widget_set_sensitive(previous, page > 0);
        gtk_widget_set_sensitive(next, page + 1 < static_cast<int>(pages.size()));
    }
};

State* stateOf(GtkWidget* pages) { return static_cast<State*>(g_object_get_data(G_OBJECT(pages), key)); }

/// Sizes change in the middle of a layout, when nothing may be shown or
/// hidden; the footer follows once it is over.
void resized(GtkWidget*, GtkAllocation*, gpointer data) {
    auto* state = static_cast<State*>(data);
    if (state->pending) return;
    state->pending = g_idle_add([](gpointer data) -> gboolean {
        auto* state = static_cast<State*>(data);
        state->pending = 0;
        state->update();
        return FALSE;  // one-shot
    }, state);
}

struct Row {
    GtkWidget* pages;
    GtkWidget* row;  // null for the end of the list
};

/// Runs after the layout, which is what gives rows their places.
void showLater(GtkWidget* pages, GtkWidget* row) {
    g_object_ref(pages);
    if (row) g_object_ref(row);
    g_idle_add_full(G_PRIORITY_LOW, [](gpointer data) -> gboolean {
        auto* wanted = static_cast<Row*>(data);
        State* state = stateOf(wanted->pages);
        if (state && state->list()) {
            auto starts = state->starts();
            int target = starts.back();
            if (wanted->row) {
                for (int start : starts) if (start <= wanted->row->allocation.y) target = start;
            }
            state->show(target);
        }
        if (wanted->row) g_object_unref(wanted->row);
        g_object_unref(wanted->pages);
        delete wanted;
        return FALSE;  // one-shot
    }, new Row{pages, row}, nullptr);
}

int turnOf(Swipe::Direction direction) {
    if (direction == Swipe::Direction::Left || direction == Swipe::Direction::Up) return 1;
    if (direction == Swipe::Direction::Right || direction == Swipe::Direction::Down) return -1;
    return 0;
}

}  // namespace

GtkWidget* create(GtkWidget* list) {
    auto* state = new State{};
    state->box = gtk_vbox_new(FALSE, 0);
    state->viewport = gtk_viewport_new(nullptr, nullptr);
    gtk_viewport_set_shadow_type(GTK_VIEWPORT(state->viewport), GTK_SHADOW_NONE);
    // Asks for next to nothing and is given what is left, rather than
    // asking for the size of the whole list, which would grow the window.
    gtk_widget_set_size_request(state->viewport, 1, 1);
    gtk_container_add(GTK_CONTAINER(state->viewport), list);

    state->previous = Widgets::glyphButton("‹", [state] { state->turn(-1); }, true);
    state->number = Widgets::label("", 0.5, false);
    gtk_misc_set_alignment(GTK_MISC(state->number), 0.5, 0.5);
    state->next = Widgets::glyphButton("›", [state] { state->turn(1); }, true);
    state->footer = gtk_hbox_new(FALSE, 0);
    for (GtkWidget* arrow : {state->previous, state->next}) gtk_widget_set_size_request(arrow, Widgets::px(120), Widgets::px(36));
    gtk_box_pack_start(GTK_BOX(state->footer), state->previous, FALSE, FALSE, 0);
    gtk_box_pack_start(GTK_BOX(state->footer), state->number, TRUE, TRUE, 0);
    gtk_box_pack_end(GTK_BOX(state->footer), state->next, FALSE, FALSE, 0);
    gtk_widget_show_all(state->footer);
    gtk_widget_hide(state->footer);
    gtk_widget_set_no_show_all(state->footer, TRUE);

    gtk_box_pack_start(GTK_BOX(state->box), state->viewport, TRUE, TRUE, 0);
    gtk_box_pack_start(GTK_BOX(state->box), state->footer, FALSE, FALSE, 0);
    g_object_set_data(G_OBJECT(state->box), key, state);
    Widgets::own(state->box, state);
    g_signal_connect(state->box, "size-allocate", G_CALLBACK(resized), state);
    g_signal_connect(state->viewport, "size-allocate", G_CALLBACK(resized), state);
    Swipe::connect(state->viewport, [state](const Swipe::Touch& touch) { state->turn(turnOf(touch.direction)); });
    return state->box;
}

void replace(GtkWidget* pages, GtkWidget* list) {
    State* state = stateOf(pages);
    Widgets::paintSettled(pages);
    if (GtkWidget* old = state->list()) gtk_widget_destroy(old);
    gtk_container_add(GTK_CONTAINER(state->viewport), list);
    gtk_adjustment_set_value(state->adjustment(), 0);
}

void showRow(GtkWidget* pages, GtkWidget* row) { showLater(pages, row); }
void showEnd(GtkWidget* pages) { showLater(pages, nullptr); }

void swipeThrough(GtkWidget* button) {
    Swipe::connect(button, [button](const Swipe::Touch& touch) {
        if (touch.direction == Swipe::Direction::None) return;
        GtkWidget* parent = button;
        while (parent && !stateOf(parent)) parent = gtk_widget_get_parent(parent);
        if (!parent) return;
        // A button released while the finger is outside it is not clicked.
        GTK_BUTTON(button)->in_button = FALSE;
        stateOf(parent)->turn(turnOf(touch.direction));
    });
}

}  // namespace Pages
