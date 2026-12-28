#pragma once

#include <gtk/gtk.h>

/// How far along the book is, as a worm eating its way through it: a line
/// behind it for what has been read, crumbs ahead for what has not. Solid
/// black shapes only, which e-ink draws crisply and without a flash.
namespace Bookworm {

/// Draws the worm and its trail across `width`, standing on `ground`.
/// `size` is the radius of its body; `progress` runs from 0 to 1. Turn
/// `arched` over with every page and it inches along.
void draw(cairo_t* cr, double x, double ground, double width, double size, double progress, bool arched);

/// The same as a widget, as wide as it is given.
GtkWidget* create(double progress, int desktopSize);

}  // namespace Bookworm
