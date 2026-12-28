#include "PageStrip.hpp"

#include "../Common/Bookworm.hpp"
#include "../Common/Widgets.hpp"
#include "ReaderFeature.hpp"

#include <cmath>
#include <string>

namespace PageStrip {

namespace {

void chevron(cairo_t* cr, double x, double y, double size) {
    cairo_move_to(cr, x - size / 2, y - std::fabs(size));
    cairo_line_to(cr, x + size / 2, y);
    cairo_line_to(cr, x - size / 2, y + std::fabs(size));
    cairo_stroke(cr);
}

}  // namespace

int height() { return Widgets::px(26); }

void draw(cairo_t* cr, GtkWidget* widget, const ReaderFeature& reader, int width, int pageHeight) {
    using Widgets::px;
    bool loaded = reader.status() == ReaderFeature::Status::Loaded && reader.pageCount() > 0;
    double middle = pageHeight - height() / 2.0;
    cairo_save(cr);
    cairo_set_source_rgb(cr, 0, 0, 0);
    cairo_set_line_width(cr, px(2));
    cairo_set_line_cap(cr, CAIRO_LINE_CAP_ROUND);
    cairo_set_line_join(cr, CAIRO_LINE_JOIN_ROUND);
    if (loaded) {
        chevron(cr, px(18), middle, -px(5));
        chevron(cr, width - px(18), middle, px(5));
    }

    // Three lines, the menu sign everyone knows.
    double left = px(44);
    for (int i = -1; i <= 1; ++i) {
        cairo_move_to(cr, left, middle + i * px(4));
        cairo_line_to(cr, left + px(12), middle + i * px(4));
    }
    cairo_stroke(cr);
    left += px(20);

    std::string text = loaded
        ? "Chapter " + std::to_string(reader.chapterIndex() + 1) + " · "
            + std::to_string(reader.pageIndex() + 1) + "/" + std::to_string(reader.pageCount())
        : reader.book().title;
    PangoLayout* layout = gtk_widget_create_pango_layout(widget, nullptr);
    pango_layout_set_markup(layout, Widgets::sized(px(11), Widgets::escape(text)).c_str(), -1);
    pango_layout_set_ellipsize(layout, PANGO_ELLIPSIZE_END);
    pango_layout_set_width(layout, static_cast<int>(width - left - px(44)) * PANGO_SCALE);
    int textWidth = 0, textHeight = 0;
    pango_layout_get_pixel_size(layout, &textWidth, &textHeight);
    cairo_move_to(cr, left, middle - textHeight / 2.0);
    pango_cairo_show_layout(cr, layout);
    g_object_unref(layout);
    left += textWidth + px(16);

    if (loaded) {
        Bookworm::draw(cr, left, middle + px(6), width - px(36) - left, px(4),
                       reader.progress(), reader.pageIndex() % 2 == 1);
    }
    cairo_restore(cr);
}

Part at(double x, double y, int width, int pageHeight) {
    if (y < pageHeight - height()) return Part::None;
    // Wider than the signs drawn there: a thumb aims at a corner, and
    // mostly at the one that goes on.
    if (x < Widgets::px(40)) return Part::Previous;
    if (x > width - Widgets::px(120)) return Part::Next;
    return Part::Menu;
}

}  // namespace PageStrip
