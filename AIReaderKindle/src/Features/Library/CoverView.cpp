#include "CoverView.hpp"

#include "../../Services/EpubLoader.hpp"
#include "../Common/Widgets.hpp"

#include <gdk-pixbuf/gdk-pixbuf.h>

#include <algorithm>
#include <cmath>

namespace CoverView {

namespace {

int height() { return width() * 3 / 2; }

/// Decodes a cover at the shelf's size; nothing when the book has none.
GdkPixbuf* picture(const std::string& path) {
    auto bytes = EpubLoader::cover(path);
    if (!bytes) return nullptr;
    GdkPixbufLoader* loader = gdk_pixbuf_loader_new();
    gdk_pixbuf_loader_set_size(loader, width(), height());
    bool ok = gdk_pixbuf_loader_write(loader, reinterpret_cast<const guchar*>(bytes->data()), bytes->size(), nullptr);
    ok = gdk_pixbuf_loader_close(loader, nullptr) && ok;
    GdkPixbuf* pixbuf = ok ? gdk_pixbuf_loader_get_pixbuf(loader) : nullptr;
    if (pixbuf) g_object_ref(pixbuf);
    g_object_unref(loader);
    return pixbuf;
}

/// Fills the box with one of a few bold patterns.
void pattern(cairo_t* cr, const GtkAllocation& box, unsigned kind) {
    const double step = Widgets::px(16);
    cairo_rectangle(cr, box.x, box.y, box.width, box.height);
    cairo_clip(cr);
    cairo_set_line_width(cr, step / 4);
    for (double y = 0; y <= box.height + step; y += step) {
        for (double x = 0; x <= box.width + step; x += step) {
            double left = box.x + x, top = box.y + y;
            bool odd = (static_cast<int>(x / step) + static_cast<int>(y / step)) % 2 == 1;
            switch (kind % 4) {
                case 0:  // dots
                    cairo_new_sub_path(cr);
                    cairo_arc(cr, left, top, step * (odd ? 0.32 : 0.16), 0, 2 * G_PI);
                    cairo_fill(cr);
                    break;
                case 1:  // scales
                    cairo_new_sub_path(cr);
                    cairo_arc(cr, left + (static_cast<int>(y / step) % 2) * step / 2, top, step / 2, 0, G_PI);
                    cairo_stroke(cr);
                    break;
                case 2:  // checks
                    if (odd) cairo_rectangle(cr, left, top, step, step);
                    cairo_fill(cr);
                    break;
                default:  // zigzags
                    cairo_move_to(cr, left, top);
                    cairo_line_to(cr, left + step / 2, top + step / 2);
                    cairo_line_to(cr, left + step, top);
                    cairo_stroke(cr);
            }
        }
    }
}

/// The pattern, and a clean plate on it for the title the label then draws.
gboolean exposePattern(GtkWidget* label, GdkEventExpose* event, gpointer kind) {
    cairo_t* cr = gdk_cairo_create(event->window);
    gdk_cairo_region(cr, event->region);
    cairo_clip(cr);
    cairo_set_source_rgb(cr, 0, 0, 0);
    pattern(cr, label->allocation, GPOINTER_TO_UINT(kind));

    int y = 0, textHeight = 0;
    gtk_label_get_layout_offsets(GTK_LABEL(label), nullptr, &y);
    pango_layout_get_pixel_size(gtk_label_get_layout(GTK_LABEL(label)), nullptr, &textHeight);
    const GtkAllocation& box = label->allocation;
    double pad = Widgets::px(10), line = Widgets::px(2);
    cairo_rectangle(cr, box.x, y - pad, box.width, textHeight + 2 * pad);
    cairo_fill(cr);
    cairo_rectangle(cr, box.x, y - pad + line, box.width, textHeight + 2 * (pad - line));
    cairo_set_source_rgb(cr, 1, 1, 1);
    cairo_fill(cr);
    cairo_destroy(cr);
    return FALSE;  // the label draws its text next
}

GtkWidget* patterned(const std::string& title) {
    GtkWidget* label = blank(title);
    // The same everywhere, unlike std::hash.
    unsigned sum = 0;
    for (unsigned char byte : title) sum = sum * 31 + byte;
    g_signal_connect(label, "expose-event", G_CALLBACK(exposePattern), GUINT_TO_POINTER(sum >> 3));
    return label;
}

struct Job {
    GtkWidget* holder;
    std::string title;
    std::string path;
};

gboolean load(gpointer data) {
    auto* job = static_cast<Job*>(data);
    // Nothing to fill when the shelf was rebuilt meanwhile.
    if (gtk_widget_get_parent(job->holder)) {
        GtkWidget* cover = nullptr;
        if (GdkPixbuf* pixbuf = picture(job->path)) {
            cover = gtk_image_new_from_pixbuf(pixbuf);
            g_object_unref(pixbuf);
        } else {
            cover = patterned(job->title);
        }
        gtk_box_pack_start(GTK_BOX(job->holder), cover, TRUE, TRUE, 0);
        gtk_widget_show_all(job->holder);
    }
    g_object_unref(job->holder);
    delete job;
    return FALSE;  // one-shot
}

}  // namespace

int width() { return Widgets::px(168); }

GtkWidget* create(const std::string& title, const std::string& path) {
    GtkWidget* holder = gtk_vbox_new(FALSE, 0);
    gtk_widget_set_size_request(holder, width(), height());
    g_object_ref(holder);
    // After the shelf itself is painted, which `paintSettled` holds until
    // everything of a higher priority is done: covers take a while to decode.
    g_idle_add_full(G_PRIORITY_LOW + 20, load, new Job{holder, title, path}, nullptr);
    return holder;
}

GtkWidget* blank(const std::string& title) {
    GtkWidget* label = gtk_label_new(nullptr);
    gtk_label_set_markup(GTK_LABEL(label), ("<b>" + Widgets::escape(title) + "</b>").c_str());
    gtk_label_set_line_wrap(GTK_LABEL(label), TRUE);
    gtk_label_set_line_wrap_mode(GTK_LABEL(label), PANGO_WRAP_WORD_CHAR);
    gtk_label_set_justify(GTK_LABEL(label), GTK_JUSTIFY_CENTER);
    gtk_misc_set_alignment(GTK_MISC(label), 0.5, 0.5);
    gtk_widget_set_size_request(label, width(), height());
    return label;
}

}  // namespace CoverView
