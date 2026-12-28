#pragma once

#include <gtk/gtk.h>

#include <string>

/// How the controls look. GTK+ 2 draws every control as a desktop of the
/// nineties did — bevelled buttons, sunken fields, arrows on scrollbars —
/// so each one is drawn here instead, in the two colours an e-ink screen
/// shows best: rounded keycaps with a thick bottom edge, broken outlines for
/// what cannot be used yet, dotted rules.
namespace Theme {

/// Colours, fonts and spacing, through an rc style. `font` is a Pango
/// description for the interface text; a size in pixels sets the small and
/// big text off it too.
void apply(const std::string& font);

/// A keycap, filled black with white text while pressed, dashed while it is
/// insensitive. A button with no relief has no outline, only the fill while pressed.
void styleButton(GtkWidget* button);
/// Keeps a button filled, as while pressed, until told otherwise: the card
/// the reader has chosen and not yet paired.
void setSelected(GtkWidget* button, bool selected);
/// Less room around the label than a button has: for keyboard keys.
void styleKey(GtkWidget* button);
/// No more than a frame around the picture a button holds: a book's cover.
void styleCover(GtkWidget* button);
/// Outlines a button that works with the broken line, for what is not
/// here yet: a book still in the sync folder.
void setDashed(GtkWidget* button);
/// A thin rounded outline, thick while the entry has the focus.
void styleEntry(GtkWidget* entry);
/// A square with a tick in it when the toggle is active. Drawn on a
/// toggle button with no child.
void styleCheck(GtkWidget* toggle);
/// A line of dots.
void styleSeparator(GtkWidget* separator);

}  // namespace Theme
