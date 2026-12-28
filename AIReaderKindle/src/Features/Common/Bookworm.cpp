#include "Bookworm.hpp"

#include "Widgets.hpp"

#include <algorithm>

namespace Bookworm {

namespace {

void dot(cairo_t* cr, double x, double y, double radius) {
    cairo_new_sub_path(cr);
    cairo_arc(cr, x, y, radius, 0, 2 * G_PI);
    cairo_fill(cr);
}

struct Worm {
    double progress;
    int size;
};

gboolean expose(GtkWidget* widget, GdkEventExpose* event, gpointer data) {
    auto* worm = static_cast<Worm*>(data);
    cairo_t* cr = gdk_cairo_create(event->window);
    gdk_cairo_region(cr, event->region);
    cairo_clip(cr);
    const GtkAllocation& box = widget->allocation;
    draw(cr, box.x, box.y + box.height - worm->size, box.width, worm->size, worm->progress, true);
    cairo_destroy(cr);
    return TRUE;
}

}  // namespace

void draw(cairo_t* cr, double x, double ground, double width, double size, double progress, bool arched) {
    const int segments = 5;
    // Stretched out flat, or drawn together with its back up.
    const double step = size * (arched ? 1.25 : 1.6);
    const double lift[segments] = {0, 0.9, 1.3, 0.8, 0.3};
    const double body = size * 1.6 * segments;
    double head = x + body + (width - body - size * 2) * std::max(0.0, std::min(1.0, progress));
    double y = ground - size;

    cairo_save(cr);
    cairo_set_source_rgb(cr, 0, 0, 0);
    double tail = head - step * (segments - 1);
    cairo_rectangle(cr, x, ground - size * 0.25, std::max(0.0, tail - x), size * 0.25);
    cairo_fill(cr);
    for (double crumb = head + size * 3.2; crumb <= x + width - size * 0.3; crumb += size * 2.4) {
        dot(cr, crumb, ground - size * 0.3, size * 0.3);
    }

    for (int i = 0; i < segments; ++i) {
        dot(cr, tail + step * i, y - (arched ? lift[i] * size : 0), size * (i == segments - 1 ? 1.35 : 1));
    }
    // The head: a feeler, and an eye on the page ahead.
    double headY = y - (arched ? lift[segments - 1] * size : 0);
    cairo_set_line_width(cr, size * 0.35);
    cairo_set_line_cap(cr, CAIRO_LINE_CAP_ROUND);
    cairo_move_to(cr, head + size * 0.2, headY - size);
    cairo_line_to(cr, head + size * 0.7, headY - size * 2.1);
    cairo_stroke(cr);
    cairo_set_source_rgb(cr, 1, 1, 1);
    dot(cr, head + size * 0.4, headY - size * 0.25, size * 0.55);
    cairo_set_source_rgb(cr, 0, 0, 0);
    dot(cr, head + size * 0.6, headY - size * 0.25, size * 0.25);
    cairo_restore(cr);
}

GtkWidget* create(double progress, int desktopSize) {
    int size = Widgets::px(desktopSize);
    GtkWidget* widget = gtk_label_new(nullptr);  // draws on its parent's window
    gtk_widget_set_size_request(widget, size * 14, size * 7);
    auto* worm = new Worm{progress, size};
    Widgets::own(widget, worm);
    g_signal_connect(widget, "expose-event", G_CALLBACK(expose), worm);
    return widget;
}

}  // namespace Bookworm
