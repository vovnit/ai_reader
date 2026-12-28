#pragma once

#include <gtk/gtk.h>

#include <string>

/// A book's cover: its own picture, or, for a book without one, its title
/// on a pattern that is always the same for the same title, so a shelf of
/// plain texts can still be told apart at a glance.
namespace CoverView {

int width();

/// The picture inside the EPUB at `path`. Read once the shelf is already on
/// screen, one cover at a time.
GtkWidget* create(const std::string& title, const std::string& path);
/// The title on blank paper, for a book that is not here yet.
GtkWidget* blank(const std::string& title);

}  // namespace CoverView
