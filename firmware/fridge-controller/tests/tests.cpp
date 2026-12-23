// PC tests for the fridge controller. No hardware or ESPHome needed:
//   g++ -std=c++20 -Wall -Wextra -o /tmp/fridge-tests tests/tests.cpp && /tmp/fridge-tests
// With the argument "screens", prints the example screens as dots instead.

#include <cstdint>
#include <cstdlib>
#include <cstdio>
#include <random>
#include <string>
#include <vector>

#include "../components/fridge_controller/buttons.h"
#include "../components/fridge_controller/control.h"
#include "../components/fridge_controller/lcd.h"
#include "../components/fridge_controller/screen.h"
#include "original_control.h"

using namespace fridge;

#define CHECK(x) \
  do { \
    if (!(x)) { \
      printf("FAILED line %d: %s\n", __LINE__, #x); \
      exit(1); \
    } \
  } while (0)

static bool same(float a, float b, float tol) { return (std::isnan(a) && std::isnan(b)) || std::fabs(a - b) <= tol; }

// ---------------------------------------------------------------- control

// Runs both controllers on the same simulated fridge with random setpoints, modes and probe faults.
static void test_against_original() {
  long ticks = 0, cool_starts = 0, heat_starts = 0, faults = 0;
  for (unsigned seed = 1; seed <= 200; seed++) {
    std::mt19937 rng(seed);
    auto uni = [&](float a, float b) { return std::uniform_real_distribution<float>(a, b)(rng); };
    uint64_t now = 1 + rng() % 5000;

    Controller c;
    c.lim.settle = 0;         // additions of the port are switched off for this comparison
    c.lim.probe_timeout = 0;
    c.begin(now);
    original::cfg = {0, 65, 65};
    original::state = original::ST_IDLE;
    original::integ = 0;
    original::clock_ms = now;
    original::stateSince = now;
    original::lastCoolOff = now;
    original::lastHeatOff = 0;

    float room = uni(45, 95), air = room, beer = uni(40, 90);
    bool beer_ok = true, air_ok = true;
    State before = ST_IDLE;
    for (int i = 0; i < 4 * 3600; i++) {
      const uint32_t step = 1000 + rng() % 17;
      now += step;
      if (rng() % 1200 == 0) {
        const Mode m = (Mode) (rng() % 3);
        c.set_mode(m, now);
        original::cfg.mode = m;
      }
      if (rng() % 1200 == 0) {
        const float sp = std::round(uni(32, 90) * 2) / 2;
        c.set_beer_sp(sp, now);
        original::cfg.beerSP = sp;
      }
      if (rng() % 1200 == 0) {
        const float sp = std::round(uni(32, 90) * 2) / 2;
        c.set_fridge_sp(sp, now);
        original::cfg.fridgeSP = sp;
      }
      if (rng() % (beer_ok ? 5000 : 60) == 0)
        beer_ok = !beer_ok;
      if (rng() % (air_ok ? 5000 : 60) == 0)
        air_ok = !air_ok;
      faults += !beer_ok || !air_ok;

      const float drive = c.state() == ST_COOL ? -0.03f : (c.state() == ST_HEAT ? 0.02f : 0);
      air += drive + (room - air) * 0.0004f + (beer - air) * 0.0006f;
      beer += (air - beer) * 0.0002f;
      const float a = air_ok ? std::round(air * 8.8889f) / 8.8889f : NAN;
      const float b = beer_ok ? std::round(beer * 8.8889f) / 8.8889f : NAN;

      c.beer_reading(b, now);
      c.air_reading(a, now);
      c.tick(now, step / 1000.0f);

      original::clock_ms = now;
      original::beerT = b;
      original::fridgeT = a;
      original::beerOK = beer_ok;
      original::fridgeOK = air_ok;
      original::control(step / 1000.0f);

      CHECK((int) c.state() == (int) original::state);
      CHECK(same(c.target(), original::fridgeTarget, 0.001f));
      CHECK(same(c.integral(), original::integ, 0.01f));
      if (c.mode != MODE_OFF && c.state() == ST_IDLE)
        CHECK(c.cool_wait() == original::coolWaitSecs());
      cool_starts += before != ST_COOL && c.state() == ST_COOL;
      heat_starts += before != ST_HEAT && c.state() == ST_HEAT;
      before = c.state();
      ticks++;
    }
  }
  CHECK(cool_starts > 500 && heat_starts > 500 && faults > 5000);
  printf("same as the original: %ld s simulated, %ld compressor starts, %ld heater starts, %ld s with a probe fault\n",
         ticks, cool_starts, heat_starts, faults);
}

struct Bench {
  Controller c;
  uint64_t now = 1000;
  Bench() { c.begin(now); }
  void run(int seconds, float beer, float air) {
    for (int i = 0; i < seconds; i++) {
      now += 1000;
      c.beer_reading(beer, now);
      c.air_reading(air, now);
      c.tick(now, 1.0f);
    }
  }
};

static void test_protections() {
  {  // compressor lockout after power-up
    Bench b;
    b.c.set_mode(MODE_FRIDGE, b.now);
    b.c.set_fridge_sp(40, b.now);
    b.run(299, 70, 70);
    CHECK(b.c.state() == ST_IDLE && b.c.waiting() && b.c.cool_wait() == 1);
    b.run(1, 70, 70);
    CHECK(b.c.state() == ST_COOL && !b.c.waiting());
    b.run(179, 70, 30);  // minimum run time
    CHECK(b.c.state() == ST_COOL);
    b.run(1, 70, 30);
    CHECK(b.c.state() == ST_IDLE);
    b.run(299, 70, 30);  // heater waits for the changeover time
    CHECK(b.c.state() == ST_IDLE);
    b.run(1, 70, 30);
    CHECK(b.c.state() == ST_HEAT);
  }
  {  // stepping SELECT past Fridge on the way to Off does not start the compressor
    Bench b;
    b.c.set_beer_sp(65, b.now);
    b.c.set_fridge_sp(40, b.now);
    b.run(400, 65, 65);
    b.c.set_mode(MODE_FRIDGE, b.now);
    b.run(2, 65, 65);
    CHECK(b.c.state() == ST_IDLE);
    b.c.set_mode(MODE_OFF, b.now);
    b.run(10, 65, 65);
    CHECK(b.c.state() == ST_IDLE);
    b.c.set_mode(MODE_FRIDGE, b.now);
    b.run(3, 65, 65);
    CHECK(b.c.state() == ST_COOL);
    b.c.set_mode(MODE_OFF, b.now);  // Off stops at once
    b.run(1, 65, 65);
    CHECK(b.c.state() == ST_IDLE);
  }
  {  // 185 F from a probe that has just been reset is ignored
    Bench b;
    b.c.set_mode(MODE_FRIDGE, b.now);
    b.run(400, 65, 65);
    b.run(5, 185, 185);
    CHECK(b.c.air() == 65 && b.c.state() == ST_IDLE);
  }
  {  // a dead probe stops everything after the timeout, and recovers
    Bench b;
    b.c.set_mode(MODE_FRIDGE, b.now);
    b.c.set_fridge_sp(40, b.now);
    b.run(400, NAN, 65);  // the beer probe is not needed in Fridge mode
    CHECK(b.c.state() == ST_COOL);
    b.run(10, NAN, NAN);
    CHECK(b.c.state() == ST_COOL);
    b.run(1, NAN, NAN);
    CHECK(b.c.state() == ST_IDLE && b.c.probe_missing() && std::isnan(b.c.air()));
    b.run(301, NAN, 65);
    CHECK(b.c.state() == ST_COOL);
    b.c.set_mode(MODE_BEER, b.now);  // the beer probe is needed in Beer mode
    b.run(1, NAN, 65);
    CHECK(b.c.state() == ST_IDLE && b.c.probe_missing());
  }
  {  // setpoint limits
    Controller c;
    c.set_beer_sp(500, 0);
    CHECK(c.beer_sp == 90);
    c.set_beer_sp(-5, 0);
    CHECK(c.beer_sp == 32);
    c.set_beer_sp(NAN, 0);
    CHECK(c.beer_sp == 32);
  }
  printf("protections: ok\n");
}

// ---------------------------------------------------------------- buttons

static void test_buttons() {
  Controller c;
  Buttons b;
  uint64_t now = 1000;
  auto hold = [&](uint8_t raw, int ms) {
    int changes = 0;
    for (int t = 0; t < ms; t += 20, now += 20)
      changes += b.update(raw, now, c);
    return changes;
  };
  auto tap = [&](uint8_t raw) { return hold(raw, 100) + hold(0, 100); };

  CHECK(tap(BTN_UP) == 0);  // no setpoint in Off
  CHECK(tap(BTN_SELECT) == 1 && c.mode == MODE_BEER);
  CHECK(tap(BTN_UP) == 1 && c.beer_sp == 65.5f && c.fridge_sp == 65);
  CHECK(tap(BTN_DOWN) == 1 && c.beer_sp == 65);
  hold(BTN_UP, 1600);  // one step, then about 7 per second
  hold(0, 100);
  CHECK(c.beer_sp >= 67.5f && c.beer_sp <= 69.5f);
  CHECK(hold(BTN_UP, 20) == 0);  // one 20 ms glitch is ignored
  hold(0, 100);
  CHECK(tap(BTN_SELECT) == 1 && c.mode == MODE_FRIDGE);
  CHECK(tap(BTN_DOWN) == 1 && c.fridge_sp == 64.5f);
  CHECK(tap(BTN_SELECT) == 1 && c.mode == MODE_OFF);

  tap(BTN_RIGHT);
  CHECK(b.page == 1);
  CHECK(tap(BTN_SELECT) == 0 && b.page == 0 && c.mode == MODE_OFF);
  tap(BTN_LEFT);
  CHECK(b.page == 3);
  tap(BTN_RIGHT);
  CHECK(b.page == 0);
  tap(BTN_RIGHT);
  hold(0, 15100);
  CHECK(b.page == 0);
  printf("buttons: ok\n");
}

// ---------------------------------------------------------------- display

// MCP23017 with an HD44780 on port B, as wired on the shield
struct Shield {
  uint8_t reg[0x16];
  uint8_t cgram[64], ddram[128];
  bool four_bit, half, to_cgram, on, powered = true;
  uint8_t high, addr;
  int writes = 0;
  size_t longest = 0;
  Shield() { power_up(); }
  void power_up() {
    for (auto &r : reg)
      r = 0;
    reg[0] = reg[1] = 0xFF;
    for (auto &x : cgram)
      x = 0x15;
    for (auto &x : ddram)
      x = 'x';
    four_bit = half = to_cgram = on = false;
    high = addr = 0;
  }
  bool write(uint8_t r, const uint8_t *d, size_t n) {
    if (!powered)
      return false;
    writes++;
    if (n > longest)
      longest = n;
    for (size_t i = 0; i < n; i++) {
      const uint8_t old = reg[0x15];
      reg[r] = d[i];
      if (r == 0x15 && reg[1] == 0 && (old & 0x20) && !(d[i] & 0x20))
        latch(old, d[i]);
      if (reg[0x0A] & 0x20)
        r ^= 1;
      else
        r = (r + 1) % 0x16;
    }
    return true;
  }
  void latch(uint8_t with_e, uint8_t after) {
    CHECK((with_e & ~0x20) == after);  // data and RS hold while E falls
    CHECK(!(after & 0x41));            // RW low, backlight on
    const uint8_t v = (after >> 4 & 1) | (after >> 2 & 2) | (after & 4) | (after << 2 & 8);
    const bool rs = after & 0x80;
    if (!four_bit)
      return exec(v << 4 | 0x0F, rs);  // D0-D3 are not connected
    if (!half) {
      high = v;
      half = true;
      return;
    }
    half = false;
    exec(high << 4 | v, rs);
  }
  void exec(uint8_t b, bool rs) {
    if (rs) {
      (to_cgram ? cgram[addr & 63] : ddram[addr & 127]) = b;
      addr++;
    } else if (b & 0x80) {
      addr = b & 0x7F;
      to_cgram = false;
    } else if (b & 0x40) {
      addr = b & 0x3F;
      to_cgram = true;
    } else if (b & 0x20) {
      four_bit = !(b & 0x10);
      half = false;
    } else if (b & 0x08) {
      on = b & 4;
    } else if (b == 1) {
      for (auto &x : ddram)
        x = ' ';
      addr = 0;
      to_cgram = false;
    }
  }
  bool shows(const Frame &f) const {
    for (int i = 0; i < 32; i++) {
      const uint8_t code = ddram[i / 16 * 0x40 + i % 16];
      if (f[i].glyph == 0) {
        if (code != (uint8_t) f[i].ch)
          return false;
        continue;
      }
      if (code > 15)
        return false;
      for (int y = 0; y < 8; y++)
        if (cgram[(code & 7) * 8 + y] != (f[i].glyph >> (8 * y) & 0x1F))
          return false;
    }
    return on;
  }
};

struct ShieldWriter {
  Shield *s;
  bool operator()(uint8_t r, const uint8_t *d, size_t n) const { return s->write(r, d, n); }
};

static std::string text(const Frame &f, int row) {
  std::string s;
  for (int i = 0; i < 16; i++)
    s += f[row * 16 + i].glyph ? '#' : f[row * 16 + i].ch;
  return s;
}

static View example(Mode mode, State state, float beer, float air, float sp, float target, uint8_t page = 0) {
  View v;
  v.mode = mode;
  v.state = state;
  v.beer = beer;
  v.air = air;
  v.setpoint = sp;
  v.target = target;
  v.page = page;
  v.wifi = v.home_assistant = true;
  return v;
}

static std::vector<View> example_screens() {
  std::vector<View> v = {
      example(MODE_BEER, ST_COOL, 64.0f, 61.5f, 62.0f, 52.0f),   example(MODE_FRIDGE, ST_IDLE, 64.0f, 61.5f, 60.0f, 60.0f),
      example(MODE_OFF, ST_IDLE, 64.0f, 61.5f, 65.0f, NAN),      example(MODE_BEER, ST_COOL, 64.0f, 61.5f, 62.0f, 52.0f, 1),
      example(MODE_BEER, ST_IDLE, 64.0f, 61.5f, 62.0f, 52.0f, 2), example(MODE_BEER, ST_COOL, 64.0f, 61.5f, 62.0f, 52.0f, 3),
  };
  v[1].waiting = v[4].waiting = true;
  v[1].cool_wait = v[4].cool_wait = 192;
  return v;
}

static void test_screens() {
  const auto ex = example_screens();
  CHECK(text(render(ex[0]), 0) == "####   #SET 62.0" && text(render(ex[0]), 1) == "## #.0  AIR 61.5");
  CHECK(text(render(ex[2]), 0).substr(4) == "         OFF");
  CHECK(text(render(ex[3]), 0) == "AIR TARGET  52.0" && text(render(ex[3]), 1) == "AIR NOW     61.5");
  CHECK(text(render(ex[4]), 0) == "COMPRESSOR  WAIT" && text(render(ex[4]), 1) == "STARTS IN   3:12");
  CHECK(text(render(ex[5]), 0) == "WIFI          OK" && text(render(ex[5]), 1) == "HOME ASST     OK");

  // Every state and reading fits in 8 custom characters, and keeps the large digits from 10.0 to 99.9
  for (int t = -100; t < 1300; t++)
    for (State s : {ST_IDLE, ST_COOL, ST_HEAT}) {
      const Frame f = render(example(MODE_BEER, s, t / 10.0f, t / 10.0f, 90, 90));
      CHECK(count_glyphs(f) <= 8);
      if (t >= 100 && t < 999)
        CHECK(count_glyphs(f) >= 1u + (s != ST_IDLE));
    }
  CHECK(text(render(example(MODE_BEER, ST_IDLE, 104.2f, 104.2f, 90, 90)), 0) == "BEER    SET 90.0");
  CHECK(text(render(example(MODE_FRIDGE, ST_IDLE, 104.2f, 8.5f, 90, 90)), 1) == "8.5    BEER104.2");
  View v = example(MODE_BEER, ST_IDLE, NAN, 65, 62, NAN);
  v.probe_missing = true;
  CHECK(text(render(v), 0).substr(8) == "NO PROBE");
  CHECK(text(render(v), 1) == "    .-  AIR 65.0");
  printf("screens: ok\n");
}

static void test_lcd() {
  Shield sh;
  Lcd<ShieldWriter> lcd{ShieldWriter{&sh}};
  uint64_t now = 1000;
  std::mt19937 rng(7);
  const auto ex = example_screens();
  auto settle = [&](const Frame &f, int ms) {
    for (int i = 0; i < ms; i++, now++)
      CHECK(lcd.step(f, now));
  };
  lcd.restart(now);
  settle(render(ex[0]), 200);
  CHECK(lcd.ready() && sh.shows(render(ex[0])));
  CHECK(sh.reg[0x00] == 0x1F && sh.reg[0x0C] == 0x1F);  // button inputs with pull-ups

  const int quiet = sh.writes;
  settle(render(ex[0]), 1000);
  CHECK(sh.writes == quiet);  // nothing is sent while nothing changes

  for (int i = 0; i < 5000; i++) {
    View v = example((Mode) (rng() % 3), (State) (rng() % 3), 30 + rng() % 700 / 10.0f, 30 + rng() % 700 / 10.0f,
                     32 + rng() % 117 / 2.0f, 50, rng() % 5 ? 0 : rng() % 4);
    settle(render(v), 200);
    CHECK(sh.shows(render(v)));
  }

  // The periodic refresh does not disturb the picture
  const Frame steady = render(ex[0]);
  settle(steady, 200);
  const int before = sh.writes;
  for (int i = 0; i < 61000; i++, now++) {
    CHECK(lcd.step(steady, now));
    CHECK(sh.shows(steady));
  }
  CHECK(sh.writes > before);

  // Garbled by noise, including a lost half byte: repaired by the periodic refresh
  for (auto &x : sh.ddram)
    x = '?';
  sh.half = !sh.half;
  settle(render(ex[1]), 61000);
  CHECK(sh.shows(render(ex[1])));

  // Unplugged, then plugged back in
  sh.powered = false;
  CHECK(!lcd.step(render(ex[0]), now += 70000));
  sh.powered = true;
  sh.power_up();
  lcd.restart(now);
  settle(render(ex[0]), 200);
  CHECK(sh.shows(render(ex[0])));
  printf("display driver: ok, longest I2C write %zu bytes\n", sh.longest);
}

static void print_screens() {
  for (const View &v : example_screens()) {
    const Frame f = render(v);
    for (int row = 0; row < 2; row++) {
      for (int y = 0; y < 8; y++) {
        for (int i = 0; i < 16; i++) {
          const Cell &c = f[row * 16 + i];
          if (c.glyph == 0) {
            printf("[%c]", c.ch);
            continue;
          }
          for (int x = 4; x >= 0; x--)
            putchar(c.glyph >> (8 * y + x) & 1 ? '#' : '.');
        }
        putchar('\n');
      }
    }
    putchar('\n');
  }
}

int main(int argc, char **argv) {
  if (argc > 1 && std::string(argv[1]) == "screens") {
    print_screens();
    return 0;
  }
  test_against_original();
  test_protections();
  test_buttons();
  test_screens();
  test_lcd();
  printf("all passed\n");
}
