#pragma once

#include <gtk/gtk.h>

#include <functional>

/// Tells a tap from a swipe. The verdict comes when the finger lifts:
/// following it across an e-ink screen would only smear the page.
namespace Swipe {

enum class Direction { None, Left, Right, Up, Down };

struct Touch {
    /// Where the finger came down, in the widget's own window.
    double x = 0;
    double y = 0;
    /// None for a tap.
    Direction direction = Direction::None;
};

/// Calls `onTouch` for every touch of `widget`, ahead of its own handling.
void connect(GtkWidget* widget, std::function<void(const Touch&)> onTouch);

}  // namespace Swipe
