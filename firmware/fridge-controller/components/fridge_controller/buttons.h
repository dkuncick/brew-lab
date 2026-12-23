#pragma once
// Button handling for the LCD shield. Plain C++ with no ESPHome dependency.
//   UP / DOWN     setpoint +/- one step, repeats while held
//   SELECT        mode Off -> Beer -> Fridge
//   LEFT / RIGHT  information pages
// On an information page the first UP, DOWN or SELECT only returns to the main screen.

#include <cstdint>

#include "control.h"
#include "screen.h"

namespace fridge {

enum Button : uint8_t { BTN_SELECT = 1, BTN_RIGHT = 2, BTN_DOWN = 4, BTN_UP = 8, BTN_LEFT = 16 };

class Buttons {
 public:
  static constexpr uint32_t REPEAT_DELAY_MS = 600;
  static constexpr uint32_t REPEAT_MS = 150;
  static constexpr uint32_t PAGE_TIMEOUT_MS = 15000;

  uint8_t page = 0;

  // raw: bit set = pressed. Called about every 20 ms. Returns true if a setting changed.
  bool update(uint8_t raw, uint64_t now, Controller &c) {
    if (page != 0 && now - last_press_ > PAGE_TIMEOUT_MS)
      page = 0;
    if (raw != last_raw_) {  // two equal reads in a row are needed, which removes contact bounce
      last_raw_ = raw;
      return false;
    }
    const uint8_t pressed = raw & ~held_;
    held_ = raw;
    if (pressed) {
      last_press_ = now;
      repeat_at_ = now + REPEAT_DELAY_MS;
      repeating_ = page == 0;
      return press_(pressed, now, c);
    }
    if (repeating_ && (held_ == BTN_UP || held_ == BTN_DOWN) && now >= repeat_at_) {
      repeat_at_ = now + REPEAT_MS;
      return step_(held_ == BTN_UP ? 1 : -1, now, c);
    }
    return false;
  }

 protected:
  bool press_(uint8_t b, uint64_t now, Controller &c) {
    if (b & BTN_RIGHT) {
      page = (page + 1) % NUM_PAGES;
    } else if (b & BTN_LEFT) {
      page = (page + NUM_PAGES - 1) % NUM_PAGES;
    } else if (page != 0) {
      page = 0;
    } else if (b & BTN_SELECT) {
      c.set_mode((Mode) ((c.mode + 1) % 3), now);
      return true;
    } else {
      return step_(b & BTN_UP ? 1 : -1, now, c);
    }
    return false;
  }
  static bool step_(int s, uint64_t now, Controller &c) {
    const float before = c.active_sp();
    c.step_active_sp(s, now);
    return c.active_sp() != before;
  }

  uint8_t last_raw_ = 0, held_ = 0;
  bool repeating_ = false;
  uint64_t last_press_ = 0, repeat_at_ = 0;
};

}  // namespace fridge
