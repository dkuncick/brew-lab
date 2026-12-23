#pragma once
// What the 16x2 display shows. Plain C++ with no ESPHome dependency.
// The controlled temperature is drawn in digits 2 cells wide and 2 rows tall, built from custom characters.

#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>

#include "control.h"

namespace fridge {

// One character cell: a plain ASCII character, or a custom 5x8 glyph (glyph != 0, one byte per row).
struct Cell {
  char ch = ' ';
  uint64_t glyph = 0;
  bool operator==(const Cell &o) const { return ch == o.ch && glyph == o.glyph; }
};
using Frame = std::array<Cell, 32>;  // row 0 is cells 0-15, row 1 is cells 16-31

constexpr uint64_t pack_glyph(uint8_t a, uint8_t b, uint8_t c, uint8_t d, uint8_t e, uint8_t f, uint8_t g, uint8_t h) {
  return (uint64_t) a | (uint64_t) b << 8 | (uint64_t) c << 16 | (uint64_t) d << 24 | (uint64_t) e << 32 |
         (uint64_t) f << 40 | (uint64_t) g << 48 | (uint64_t) h << 56;
}

constexpr uint64_t SYM_COOL = pack_glyph(0x04, 0x15, 0x0E, 0x1B, 0x0E, 0x15, 0x04, 0);  // snowflake
constexpr uint64_t SYM_HEAT = pack_glyph(0x04, 0x04, 0x0A, 0x0A, 0x11, 0x15, 0x0E, 0);  // flame
constexpr uint64_t SYM_WAIT = pack_glyph(0x0E, 0x11, 0x11, 0x1F, 0x1B, 0x1B, 0x1F, 0);  // lock

// Pieces of a large digit
enum : uint8_t { SIDE = 1, TOP = 2, BOT = 4 };
// Upper left, upper right, lower left, lower right
constexpr uint8_t DIGITS[11][4] = {
    {SIDE | TOP, SIDE | TOP, SIDE | BOT, SIDE | BOT},              // 0
    {0, SIDE, 0, SIDE},                                            // 1
    {TOP | BOT, SIDE | TOP | BOT, SIDE | BOT, BOT},                // 2
    {TOP | BOT, SIDE | TOP | BOT, BOT, SIDE | BOT},                // 3
    {SIDE | BOT, SIDE | BOT, 0, SIDE},                             // 4
    {SIDE | TOP | BOT, TOP | BOT, BOT, SIDE | BOT},                // 5
    {SIDE | TOP | BOT, TOP | BOT, SIDE | BOT, SIDE | BOT},         // 6
    {TOP, SIDE | TOP, 0, SIDE},                                    // 7
    {SIDE | TOP | BOT, SIDE | TOP | BOT, SIDE | BOT, SIDE | BOT},  // 8
    {SIDE | TOP | BOT, SIDE | TOP | BOT, BOT, SIDE | BOT},         // 9
    {BOT, BOT, 0, 0},                                              // dash, no reading
};

// Right halves stop one dot short, which leaves a gap before the next digit. In "tight" pairs plain bars
// are shared between left and right halves, to stay within the display's 8 custom characters.
inline uint64_t digit_piece(uint8_t digit, uint8_t part, bool tight) {
  const uint8_t edges = DIGITS[digit][part];
  const bool right = part & 1;
  const uint8_t bar = right && !(tight && !(edges & SIDE)) ? 0x1E : 0x1F;
  const uint8_t side = edges & SIDE ? (right ? 0x0E : 0x1C) : 0;
  uint64_t g = 0;
  for (uint8_t y = 0; y < 8; y++) {
    const bool on_bar = (edges & TOP && y < 2) || (edges & BOT && y > 5);
    g |= (uint64_t) (on_bar ? bar : side) << (8 * y);
  }
  return g;
}

inline uint8_t count_glyphs(const Frame &f) {
  uint8_t n = 0;
  for (size_t i = 0; i < f.size(); i++) {
    bool seen = f[i].glyph == 0;
    for (size_t j = 0; j < i && !seen; j++)
      seen = f[j].glyph == f[i].glyph;
    n += !seen;
  }
  return n;
}

struct View {
  Mode mode = MODE_OFF;
  State state = ST_IDLE;
  float beer = NAN, air = NAN, setpoint = NAN, target = NAN;
  bool waiting = false, probe_missing = false;
  uint32_t cool_wait = 0, in_state = 0;
  bool wifi = false, home_assistant = false;
  uint8_t page = 0;  // 0 main, 1 air target, 2 compressor, 3 connections
};
constexpr uint8_t NUM_PAGES = 4;

namespace screen_detail {

inline void put(Frame &f, uint8_t row, uint8_t col, const char *s) {
  for (; *s && col < 16; s++, col++)
    f[row * 16 + col] = Cell{*s, 0};
}
inline void put_right(Frame &f, uint8_t row, const char *s) {
  const size_t n = strlen(s);
  put(f, row, n < 16 ? 16 - n : 0, s);
}
inline void fmt_temp(char *buf, size_t len, float t) {
  if (std::isnan(t))
    snprintf(buf, len, "--.-");
  else
    snprintf(buf, len, "%.1f", (double) t);
}
inline void fmt_time(char *buf, size_t len, uint32_t s) {
  if (s < 6000)
    snprintf(buf, len, "%u:%02u", (unsigned) (s / 60), (unsigned) (s % 60));
  else if (s < 360000)
    snprintf(buf, len, "%uh%02um", (unsigned) (s / 3600), (unsigned) (s / 60 % 60));
  else
    snprintf(buf, len, "%u days", (unsigned) (s / 86400));
}

inline void put_large(Frame &f, const char *label, float t) {
  char buf[16];
  fmt_temp(buf, sizeof buf, t);
  if (!std::isnan(t) && (strlen(buf) != 4 || buf[0] == '-')) {  // outside 10.0 to 99.9: plain text
    put(f, 0, 0, label);
    put(f, 1, 0, buf);
    return;
  }
  const uint8_t d[2] = {(uint8_t) (buf[0] == '-' ? 10 : buf[0] - '0'), (uint8_t) (buf[1] == '-' ? 10 : buf[1] - '0')};
  for (int tight = 0; tight < 2; tight++) {
    for (uint8_t i = 0; i < 2; i++)
      for (uint8_t part = 0; part < 4; part++)
        f[(part / 2) * 16 + i * 2 + (part & 1)] = Cell{' ', digit_piece(d[i], part, tight)};
    if (count_glyphs(f) <= 7)  // one slot is kept for the state symbol
      break;
  }
  put(f, 1, 4, buf + 2);
}

}  // namespace screen_detail

inline Frame render(const View &v) {
  using namespace screen_detail;
  Frame f{};
  char a[16], line[24];

  switch (v.page) {
    default: {
      const bool fridge = v.mode == MODE_FRIDGE;
      put_large(f, fridge ? "AIR" : "BEER", fridge ? v.air : v.beer);
      if (v.mode == MODE_OFF) {
        put_right(f, 0, "OFF");
      } else if (v.probe_missing) {
        put_right(f, 0, "NO PROBE");
      } else {
        fmt_temp(a, sizeof a, v.setpoint);
        snprintf(line, sizeof line, "SET %s", a);
        put_right(f, 0, line);
        if (v.state == ST_COOL)
          f[7].glyph = SYM_COOL;
        else if (v.state == ST_HEAT)
          f[7].glyph = SYM_HEAT;
        else if (v.waiting)
          f[7].glyph = SYM_WAIT;
      }
      fmt_temp(a, sizeof a, fridge ? v.beer : v.air);
      const char *name = fridge ? "BEER" : "AIR";
      snprintf(line, sizeof line, "%s%5s", name, a);
      put_right(f, 1, line);
      break;
    }
    case 1:
      put(f, 0, 0, "AIR TARGET");
      fmt_temp(a, sizeof a, v.target);
      put_right(f, 0, a);
      put(f, 1, 0, "AIR NOW");
      fmt_temp(a, sizeof a, v.air);
      put_right(f, 1, a);
      break;
    case 2:
      put(f, 0, 0, "COMPRESSOR");
      if (v.state == ST_COOL) {
        put_right(f, 0, "ON");
        put(f, 1, 0, "RUNNING");
        fmt_time(a, sizeof a, v.in_state);
      } else if (v.cool_wait) {
        put_right(f, 0, v.waiting ? "WAIT" : "OFF");
        put(f, 1, 0, v.waiting ? "STARTS IN" : "LOCKED FOR");
        fmt_time(a, sizeof a, v.cool_wait);
      } else {
        put_right(f, 0, "OFF");
        put(f, 1, 0, "READY");
        a[0] = 0;
      }
      put_right(f, 1, a);
      break;
    case 3:
      put(f, 0, 0, "WIFI");
      put_right(f, 0, v.wifi ? "OK" : "NO");
      put(f, 1, 0, "HOME ASST");
      put_right(f, 1, v.home_assistant ? "OK" : "NO");
      break;
  }
  return f;
}

}  // namespace fridge
