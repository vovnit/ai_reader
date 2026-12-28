#include "Swipe.hpp"

#include "Widgets.hpp"

#include <cmath>

namespace Swipe {

namespace {

struct Finger {
    std::function<void(const Touch&)> onTouch;
    bool down = false;
    Touch touch;
    double rootX = 0;
    double rootY = 0;
};

gboolean pressed(GtkWidget*, GdkEventButton* event, gpointer data) {
    auto* finger = static_cast<Finger*>(data);
    if (event->type != GDK_BUTTON_PRESS) return FALSE;
    finger->down = true;
    finger->touch = {event->x, event->y, Direction::None};
    finger->rootX = event->x_root;
    finger->rootY = event->y_root;
    return FALSE;
}

gboolean released(GtkWidget*, GdkEventButton* event, gpointer data) {
    auto* finger = static_cast<Finger*>(data);
    if (!finger->down) return FALSE;
    finger->down = false;
    double dx = event->x_root - finger->rootX;
    double dy = event->y_root - finger->rootY;
    // Less than this is a finger settling, not moving.
    if (std::max(std::fabs(dx), std::fabs(dy)) > Widgets::px(30)) {
        finger->touch.direction = std::fabs(dx) > std::fabs(dy)
            ? (dx < 0 ? Direction::Left : Direction::Right)
            : (dy < 0 ? Direction::Up : Direction::Down);
    }
    // A copy: what the touch does may destroy the widget and this with it.
    auto onTouch = finger->onTouch;
    onTouch(Touch(finger->touch));
    return FALSE;
}

}  // namespace

void connect(GtkWidget* widget, std::function<void(const Touch&)> onTouch) {
    auto* finger = new Finger{std::move(onTouch), false, {}, 0, 0};
    Widgets::own(widget, finger);
    gtk_widget_add_events(widget, GDK_BUTTON_PRESS_MASK | GDK_BUTTON_RELEASE_MASK);
    g_signal_connect(widget, "button-press-event", G_CALLBACK(pressed), finger);
    g_signal_connect(widget, "button-release-event", G_CALLBACK(released), finger);
}

}  // namespace Swipe
