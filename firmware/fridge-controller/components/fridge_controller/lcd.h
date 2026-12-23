#pragma once
// HD44780 display behind the MCP23017 on the Adafruit LCD shield. Plain C++ with no ESPHome dependency.
// Port A: bits 0-4 buttons, bits 6 and 7 backlight. Port B: 7 RS, 6 RW, 5 E, 4-1 D4-D7, 0 backlight.
// Backlight lines are active low. With IOCON.SEQOP set, the MCP23017 address pointer alternates between
// ports A and B, so a run of characters goes out as one I2C write of A, B, A, B...

#include <cstddef>
#include <cstdint>

#include "screen.h"

namespace fridge {

// write(register, data, length), returns true if the chip answered
template<typename Write> class Lcd {
 public:
  explicit Lcd(Write write) : write_(write) {}

  bool ready() const { return ready_; }
  // True while the last step wrote something, so another step may be useful at once
  bool busy() const { return busy_; }

  // Starts the display over, for example after it was unplugged
  void restart(uint64_t now) {
    ready_ = false;
    clear_ = true;
    init_step_ = 0;
    next_at_ = now + 50;
  }

  // At most one I2C write per call. Returns false if the chip did not answer.
  bool step(const Frame &want, uint64_t now) {
    busy_ = false;
    if (now < next_at_)
      return true;
    if (!ready_)
      return init_(now);
    if (now - synced_at_ > RESYNC_MS) {  // repairs the display if electrical noise garbled it
      ready_ = false;
      clear_ = false;
      init_step_ = 0;
      return init_(now);
    }
    if (!load_one_glyph_(want))
      return write_ok_;
    return draw_one_run_(want);
  }

  static constexpr uint64_t RESYNC_MS = 60000;

 protected:
  static constexpr uint8_t REG_IODIRA = 0x00, REG_IOCON = 0x0A, REG_GPPUA = 0x0C, REG_OLATA = 0x14;
  static constexpr uint8_t RS = 0x80, E = 0x20;

  bool init_(uint64_t now) {
    static constexpr uint8_t INIT_CMDS[] = {0x28, 0x08, 0x01, 0x06, 0x0C};
    begin_();
    uint32_t wait = 2;
    if (init_step_ == 0) {
      // Alternating (byte mode) addressing, then port directions and button pull-ups
      const uint8_t iocon = 0x20, dir[2] = {0x1F, 0x00}, pull[2] = {0x1F, 0x00}, out[2] = {0, 0};
      if (!write_(REG_IOCON, &iocon, 1) || !write_(REG_OLATA, out, 2) || !write_(REG_IODIRA, dir, 2) ||
          !write_(REG_GPPUA, pull, 2))
        return false;
      rs_ = false;
    } else if (init_step_ <= 4) {
      nibble_(init_step_ == 4 ? 0x2 : 0x3);
      wait = 5;
    } else {
      const uint8_t c = INIT_CMDS[init_step_ - 5];
      if (clear_ || (c != 0x08 && c != 0x01))  // a resync leaves the picture on
        byte_(c, false);
      wait = 3;
    }
    if (!flush_())
      return false;
    next_at_ = now + wait;
    if (++init_step_ == 5 + sizeof INIT_CMDS) {
      ready_ = true;
      synced_at_ = now;
      for (auto &s : shown_)
        s = 0;
      loaded_ = 0;
      if (clear_)
        for (auto &s : slots_)
          s = 0;
    }
    return true;
  }

  static bool uses_(const Frame &f, uint64_t glyph) {
    for (const Cell &c : f)
      if (c.glyph == glyph)
        return true;
    return false;
  }
  int slot_of_(uint64_t glyph) const {
    for (int i = 0; i < 8; i++)
      if (slots_[i] == glyph)
        return i;
    return -1;
  }

  // Returns true if every glyph is already loaded, so drawing can go on.
  // A resync reloads each glyph into the slot it already had, so the picture does not change meanwhile.
  bool load_one_glyph_(const Frame &want) {
    for (const Cell &c : want) {
      if (!c.glyph)
        continue;
      const int had = slot_of_(c.glyph);
      if (had >= 0 && loaded_ >> had & 1)
        continue;
      for (int i = 0; i < 8; i++) {
        if (had >= 0 ? i != had : slots_[i] && uses_(want, slots_[i]))
          continue;
        begin_();
        byte_(0x40 | (i << 3), false);
        for (int y = 0; y < 8; y++)
          byte_(c.glyph >> (8 * y) & 0x1F, true);
        write_ok_ = busy_ = flush_();
        if (write_ok_) {
          slots_[i] = c.glyph;
          loaded_ |= 1 << i;
        }
        return false;
      }
    }
    return true;
  }

  bool draw_one_run_(const Frame &want) {
    uint8_t code[32];
    for (int i = 0; i < 32; i++) {
      const int s = want[i].glyph ? slot_of_(want[i].glyph) : -1;
      code[i] = want[i].glyph ? (s >= 0 ? s + 8 : '?') : (uint8_t) want[i].ch;  // 8-15 mirror slots 0-7
    }
    for (int row = 0; row < 2; row++) {
      int first = -1, last = -1;
      for (int i = row * 16; i < row * 16 + 16; i++) {
        if (code[i] != shown_[i]) {
          if (first < 0)
            first = i;
          last = i;
        }
      }
      if (first < 0)
        continue;
      begin_();
      byte_(0x80 | (row * 0x40 + first % 16), false);
      for (int i = first; i <= last; i++)
        byte_(code[i], true);
      if (!flush_())
        return false;
      for (int i = first; i <= last; i++)
        shown_[i] = code[i];
      busy_ = true;
      return true;
    }
    return true;
  }

  void begin_() { len_ = 0; }
  void out_(uint8_t b) {
    buf_[len_++] = 0x00;  // port A: backlight on, button pins are inputs
    buf_[len_++] = b;
  }
  void nibble_(uint8_t n) {
    const uint8_t d = (rs_ ? RS : 0) | (n & 1) << 4 | (n & 2) << 2 | (n & 4) | (n & 8) >> 2;
    out_(d | E);
    out_(d);
  }
  void byte_(uint8_t v, bool rs) {
    if (rs != rs_) {  // RS has to settle before E rises
      rs_ = rs;
      out_(rs ? RS : 0);
    }
    nibble_(v >> 4);
    nibble_(v & 0x0F);
  }
  bool flush_() { return len_ == 0 || write_(REG_OLATA, buf_, len_); }

  Write write_;
  bool ready_ = false, clear_ = true, rs_ = false, write_ok_ = true, busy_ = false;
  uint8_t init_step_ = 0, loaded_ = 0;
  uint64_t next_at_ = 0, synced_at_ = 0;
  uint64_t slots_[8] = {};
  uint8_t shown_[32] = {};
  uint8_t buf_[17 * 8 + 8];
  size_t len_ = 0;
};

}  // namespace fridge
