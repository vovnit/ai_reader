#pragma once

#include <gtk/gtk.h>

/// A list longer than the screen, turned a page at a time like the book.
/// Scrolling redraws the list dozens of times over, which an e-ink screen
/// smears; a page turn is one clean refresh. Pages start at a row, so what
/// was cut off at the bottom of one opens the next; only the last, filled up
/// to the end of the list, may begin inside one.
///
/// `Widgets::scrolled` makes one. When the list fits, it is just the list.
namespace Pages {

GtkWidget* create(GtkWidget* list);
/// Puts another list in place of the one shown.
void replace(GtkWidget* pages, GtkWidget* list);
/// Turn to the page `row` is on, or to the last one, once laid out.
void showRow(GtkWidget* pages, GtkWidget* row);
void showEnd(GtkWidget* pages);

/// Lets a swipe that begins on `button` turn the page it is on, instead of
/// pressing it. Buttons keep their presses to themselves otherwise.
void swipeThrough(GtkWidget* button);

}  // namespace Pages
