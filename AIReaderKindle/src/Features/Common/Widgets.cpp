#include "Widgets.hpp"

#include "Pages.hpp"
#include "Theme.hpp"

#include <algorithm>
#include <cmath>

namespace Widgets {

namespace {

int wrapWidth_ = 560;
double scale_ = 1.0;
int fontPixels_ = 0;

void trampoline(GtkWidget*, gpointer data) {
    (*static_cast<Action*>(data))();
}

void freeAction(gpointer data, GClosure*) {
    delete static_cast<Action*>(data);
}

}  // namespace

void connect(GtkWidget* widget, const char* signal, Action action) {
    g_signal_connect_data(widget, signal, G_CALLBACK(trampoline), new Action(std::move(action)), freeAction, GConnectFlags(0));
}

void later(Action action) {
    g_idle_add([](gpointer data) -> gboolean {
        auto* stored = static_cast<Action*>(data);
        (*stored)();
        delete stored;
        return FALSE;  // one-shot
    }, new Action(std::move(action)));
}

void paintSettled(GtkWidget* widget) {
    static const char* const held = "aireader-paint-held";
    GdkWindow* window = gtk_widget_get_toplevel(widget)->window;
    if (!window || g_object_get_data(G_OBJECT(window), held)) return;
    g_object_set_data(G_OBJECT(window), held, window);
    // GTK paints straight after a layout, before any idle that would correct
    // it, so priorities alone cannot order this; only GTK's own freeze can.
    gdk_window_freeze_toplevel_updates_libgtk_only(window);
    // Below everything a layout queues, `Pages::showRow` included.
    g_idle_add_full(G_PRIORITY_LOW + 10, [](gpointer data) -> gboolean {
        g_object_set_data(G_OBJECT(data), held, nullptr);
        gdk_window_thaw_toplevel_updates_libgtk_only(GDK_WINDOW(data));
        return FALSE;  // one-shot
    }, g_object_ref(window), g_object_unref);
}

void clear(GtkWidget* container) {
    paintSettled(container);
    GList* children = gtk_container_get_children(GTK_CONTAINER(container));
    for (GList* child = children; child; child = child->next) gtk_widget_destroy(GTK_WIDGET(child->data));
    g_list_free(children);
}

double scale() { return scale_; }
void setScale(double scale) { scale_ = scale; }
int px(int desktopPixels) { return static_cast<int>(std::lround(desktopPixels * scale_)); }

int wrapWidth() { return wrapWidth_; }
void setWrapWidth(int width) { wrapWidth_ = width; }

int fontPixels() { return fontPixels_ > 0 ? fontPixels_ : px(15); }
void setFontPixels(int pixels) { fontPixels_ = pixels; }
std::string sized(double pixels, const std::string& markup) {
    return "<span font_desc=\"" + std::to_string(std::lround(pixels)) + "px\">" + markup + "</span>";
}
// The steps Pango's own <small> and <big> take.
std::string small(const std::string& markup) { return sized(fontPixels() / 1.2, markup); }
std::string big(const std::string& markup) { return sized(fontPixels() * 1.2, markup); }

GtkWidget* button(const std::string& text, Action action) {
    GtkWidget* widget = gtk_button_new_with_label(text.c_str());
    gtk_widget_set_size_request(widget, -1, px(40));
    gtk_button_set_focus_on_click(GTK_BUTTON(widget), FALSE);
    Theme::styleButton(widget);
    if (action) connect(widget, "clicked", std::move(action));
    return widget;
}

GtkWidget* glyphButton(const std::string& glyph, Action action, bool flat) {
    GtkWidget* widget = button("", std::move(action));
    Theme::styleKey(widget);
    // One sign is drawn large; a row of dots would not fit.
    double size = g_utf8_strlen(glyph.c_str(), -1) > 1 ? 0.9 : 1.45;
    std::string text = sized(fontPixels() * size, "<b>" + escape(glyph) + "</b>");
    gtk_label_set_markup(GTK_LABEL(gtk_bin_get_child(GTK_BIN(widget))), text.c_str());
    gtk_widget_set_size_request(widget, px(44), px(40));
    if (flat) gtk_button_set_relief(GTK_BUTTON(widget), GTK_RELIEF_NONE);
    return widget;
}

GtkWidget* contentButton(GtkWidget* content, Action action) {
    GtkWidget* widget = gtk_button_new();
    gtk_button_set_focus_on_click(GTK_BUTTON(widget), FALSE);
    gtk_container_add(GTK_CONTAINER(widget), content);
    Theme::styleButton(widget);
    Pages::swipeThrough(widget);
    connect(widget, "clicked", std::move(action));
    return widget;
}

GtkWidget* flatButton(GtkWidget* content, Action action) {
    GtkWidget* widget = contentButton(content, std::move(action));
    gtk_button_set_relief(GTK_BUTTON(widget), GTK_RELIEF_NONE);
    return widget;
}

GtkWidget* check(bool active, std::function<void(bool)> onToggle) {
    GtkWidget* widget = gtk_toggle_button_new();
    gtk_button_set_relief(GTK_BUTTON(widget), GTK_RELIEF_NONE);
    gtk_button_set_focus_on_click(GTK_BUTTON(widget), FALSE);
    gtk_widget_set_size_request(widget, px(44), px(44));
    gtk_toggle_button_set_active(GTK_TOGGLE_BUTTON(widget), active);
    Theme::styleCheck(widget);
    connect(widget, "toggled", [widget, onToggle = std::move(onToggle)] {
        onToggle(gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(widget)));
    });
    return widget;
}

namespace {

gboolean applyWrapWidth(gpointer data) {
    GtkWidget* label = GTK_WIDGET(data);
    int width = GPOINTER_TO_INT(g_object_get_data(G_OBJECT(label), "aireader-wrap-width"));
    gtk_widget_set_size_request(label, width, -1);
    g_object_unref(label);
    return FALSE;  // one-shot
}

/// GTK+ 2 wraps a label at the width it asked for, not the width it was
/// given, so a label asks for a little and then, once allocated, asks for
/// exactly what it got. That fills the row without ever growing the window.
void fitWrap(GtkWidget* label, GtkAllocation* allocation, gpointer) {
    int requested = -1;
    gtk_widget_get_size_request(label, &requested, nullptr);
    if (allocation->width <= 1 || allocation->width == requested) return;
    g_object_set_data(G_OBJECT(label), "aireader-wrap-width", GINT_TO_POINTER(allocation->width));
    g_object_ref(label);
    g_idle_add(applyWrapWidth, label);
}

}  // namespace

static GtkWidget* configureLabel(GtkWidget* widget, double xalign, bool wrap) {
    gtk_misc_set_alignment(GTK_MISC(widget), static_cast<gfloat>(xalign), 0.5);
    if (wrap) {
        gtk_label_set_line_wrap(GTK_LABEL(widget), TRUE);
        gtk_label_set_line_wrap_mode(GTK_LABEL(widget), PANGO_WRAP_WORD_CHAR);
        gtk_widget_set_size_request(widget, std::min(wrapWidth_, px(120)), -1);
        g_signal_connect(widget, "size-allocate", G_CALLBACK(fitWrap), nullptr);
    }
    return widget;
}

GtkWidget* label(const std::string& text, double xalign, bool wrap) {
    return configureLabel(gtk_label_new(text.c_str()), xalign, wrap);
}

GtkWidget* markup(const std::string& text, double xalign, bool wrap) {
    GtkWidget* widget = gtk_label_new(nullptr);
    gtk_label_set_markup(GTK_LABEL(widget), text.c_str());
    return configureLabel(widget, xalign, wrap);
}

std::string escape(const std::string& text) {
    gchar* escaped = g_markup_escape_text(text.c_str(), static_cast<gssize>(text.size()));
    std::string result = escaped;
    g_free(escaped);
    return result;
}

GtkWidget* scrolled(GtkWidget* child) { return Pages::create(child); }

std::string marked(const std::string& sentence, const std::string& word) {
    auto inWord = [&](size_t at) {
        if (at >= sentence.size()) return false;
        return g_unichar_isalnum(g_utf8_get_char(sentence.c_str() + at)) != FALSE;
    };
    for (size_t at = sentence.find(word); !word.empty() && at != std::string::npos; at = sentence.find(word, at + 1)) {
        size_t end = at + word.size();
        // Not the "la" inside "salade".
        size_t before = at == 0 ? sentence.size()
            : static_cast<size_t>(g_utf8_prev_char(sentence.c_str() + at) - sentence.c_str());
        if (inWord(before) || inWord(end)) continue;
        // No-break spaces, so the marker reaches past the letters.
        return escape(sentence.substr(0, at)) + "<span background=\"black\" foreground=\"white\">\u00a0"
            + escape(word) + "\u00a0</span>" + escape(sentence.substr(end));
    }
    return escape(sentence);
}

GtkWidget* separator() {
    GtkWidget* widget = gtk_hseparator_new();
    Theme::styleSeparator(widget);
    return widget;
}

GtkWidget* screen(const std::string& title, GtkWidget* body, Action onBack, const std::vector<GtkWidget*>& actions) {
    GtkWidget* header = gtk_hbox_new(FALSE, px(6));
    gtk_container_set_border_width(GTK_CONTAINER(header), px(4));
    GtkWidget* heading = markup(sized(fontPixels() * 1.45, "<b>" + escape(title) + "</b>"), 0, false);
    gtk_label_set_ellipsize(GTK_LABEL(heading), PANGO_ELLIPSIZE_END);
    gtk_misc_set_alignment(GTK_MISC(heading), 0, 0.5);
    if (onBack) gtk_box_pack_start(GTK_BOX(header), glyphButton("‹", std::move(onBack), true), FALSE, FALSE, 0);
    gtk_box_pack_start(GTK_BOX(header), heading, TRUE, TRUE, onBack ? 0 : px(8));
    for (GtkWidget* action : actions) gtk_box_pack_end(GTK_BOX(header), action, FALSE, FALSE, 0);

    GtkWidget* box = gtk_vbox_new(FALSE, 0);
    gtk_box_pack_start(GTK_BOX(box), header, FALSE, FALSE, 0);
    gtk_box_pack_start(GTK_BOX(box), separator(), FALSE, FALSE, 0);
    gtk_box_pack_start(GTK_BOX(box), body, TRUE, TRUE, 0);
    gtk_widget_show_all(box);
    return box;
}

GtkWidget* entry(const std::string& text, bool secret) {
    GtkWidget* widget = gtk_entry_new();
    gtk_widget_set_size_request(widget, -1, px(40));
    Theme::styleEntry(widget);
    gtk_entry_set_text(GTK_ENTRY(widget), text.c_str());
    if (secret) gtk_entry_set_visibility(GTK_ENTRY(widget), FALSE);
    return widget;
}

std::string entryText(GtkWidget* widget) {
    return gtk_entry_get_text(GTK_ENTRY(widget));
}

}  // namespace Widgets
