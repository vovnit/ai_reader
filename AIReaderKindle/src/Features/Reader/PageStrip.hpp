#pragma once

#include <gtk/gtk.h>

class ReaderFeature;

/// The one line the reader keeps for itself, in what would be the page's
/// bottom margin: back, the menu, where this page is, how far the bookworm
/// has got, forward. Drawn into the page's own picture, so a turn is one
/// refresh.
namespace PageStrip {

enum class Part { None, Previous, Menu, Next };

int height();
/// Along the bottom of a page `width` by `pageHeight`.
void draw(cairo_t* cr, GtkWidget* widget, const ReaderFeature& reader, int width, int pageHeight);
Part at(double x, double y, int width, int pageHeight);

}  // namespace PageStrip
