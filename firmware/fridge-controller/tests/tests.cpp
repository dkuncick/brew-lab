// PC tests for the fridge controller. No hardware or ESPHome needed:
//   g++ -std=c++20 -Wall -Wextra -o /tmp/fridge-tests tests/tests.cpp && /tmp/fridge-tests

#include <cstdint>
#include <cstdlib>
#include <cstdio>
#include <random>
#include <utility>

#include "../components/fridge_controller/control.h"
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
    c.lim.heat_after_cool = 300;  // value in the original
    c.lim.anti_windup = false;
    c.lim.ki = 0.0025f;  // value in the original
    c.lim.changeover = 0;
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
    CHECK(b.c.state() == ST_IDLE && b.c.cool_wait() == 1);
    b.run(1, 70, 70);
    CHECK(b.c.state() == ST_COOL && b.c.cool_wait() == 0);
    b.run(179, 70, 30);  // minimum run time
    CHECK(b.c.state() == ST_COOL);
    b.run(1, 70, 30);
    CHECK(b.c.state() == ST_IDLE);
    CHECK(b.c.heat_wait() == 120 && b.c.cool_wait() == 300);
    b.run(119, 70, 30);  // heater waits for the changeover time
    CHECK(b.c.state() == ST_IDLE && b.c.heat_wait() == 1);
    b.run(1, 70, 30);
    CHECK(b.c.state() == ST_HEAT && b.c.heat_wait() == 0);
    b.run(30, 70, 70);  // heating stops: 60 s before the heater, 300 s before the compressor
    CHECK(b.c.state() == ST_IDLE && b.c.heat_wait() == 60 && b.c.cool_wait() == 300);
    b.run(299, 70, 70);
    CHECK(b.c.state() == ST_IDLE && b.c.heat_wait() == 0 && b.c.cool_wait() == 1);
    b.run(1, 70, 70);
    CHECK(b.c.state() == ST_COOL);
  }
  {  // passing through Fridge on the way to Off does not start the compressor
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

// The output that did not run last needs the larger error, the same output only the normal band.
static void test_changeover() {
  Bench b;
  b.c.set_mode(MODE_FRIDGE, b.now);
  b.c.set_fridge_sp(60, b.now);
  b.run(400, 60, 59);  // nothing ran before: the normal band applies
  CHECK(b.c.state() == ST_HEAT);
  b.run(1000, 60, 62.4f);  // air coasts past the target after heating
  CHECK(b.c.state() == ST_IDLE);
  b.run(1, 60, 59.4f);  // heating again: normal band
  CHECK(b.c.state() == ST_HEAT);
  b.run(1000, 60, 62.6f);
  CHECK(b.c.state() == ST_COOL);
  b.run(1000, 60, 57.6f);  // the same in the other direction
  CHECK(b.c.state() == ST_IDLE);
  b.run(1, 60, 60.6f);
  CHECK(b.c.state() == ST_COOL);
  b.run(1000, 60, 57.4f);
  CHECK(b.c.state() == ST_HEAT);
  b.c.set_mode(MODE_OFF, b.now);  // a mode change clears it
  b.run(400, 60, 60);
  b.c.set_mode(MODE_FRIDGE, b.now);
  b.run(3, 60, 60.6f);
  CHECK(b.c.state() == ST_COOL);
  printf("changeover: ok\n");
}

// Beer in a simulated fridge after a setpoint change. Returns the largest overshoot past the new setpoint.
static float overshoot(float from, float to, bool anti_windup) {
  Controller c;
  c.lim.anti_windup = anti_windup;
  uint64_t now = 1000;
  c.begin(now);
  c.set_beer_sp(to, now);
  c.set_mode(MODE_BEER, now);
  float beer = from, air = from, worst = 0;
  const float room = 70, sign = to < from ? -1.0f : 1.0f;
  for (int i = 0; i < 10 * 86400; i++) {
    now += 1000;
    c.beer_reading(beer, now);
    c.air_reading(air, now);
    c.tick(now, 1.0f);
    const float drive = c.state() == ST_COOL ? -0.05f : (c.state() == ST_HEAT ? 0.05f : 0);
    air += drive + (room - air) * 0.0002f + (beer - air) * 0.0006f;
    beer += (air - beer) * 0.00002f;
    worst = std::fmax(worst, sign * (beer - to));
  }
  CHECK(std::fabs(beer - to) < 0.5f);  // settles at the setpoint
  return worst;
}

static void test_anti_windup() {
  for (int sign : {-1, 1}) {
    Bench b;
    b.c.set_mode(MODE_BEER, b.now);
    b.c.set_beer_sp(60, b.now);
    b.run(3600, 60 - 5.0f * sign, 60);  // at the limit: the integral stays at zero
    CHECK(b.c.target() == 60 + 10.0f * sign && b.c.integral() == 0);
    b.run(600, 60 - 1.0f * sign, 60);  // inside the limits: it integrates
    CHECK(same(b.c.integral(), 600.0f * sign, 0.1f) && same(b.c.target(), 60 + 5.36f * sign, 0.01f));
    b.run(10800, 60 - 1.0f * sign, 60);  // it stops where the target reaches the limit
    CHECK(same(b.c.integral(), 8333.0f * sign, 1.5f) && same(b.c.target(), 60 + 10.0f * sign, 0.01f));
    b.run(3600, 60 - 5.0f * sign, 60);  // held, not reset
    CHECK(same(b.c.integral(), 8333.0f * sign, 1.5f));
    b.run(600, 60 + 0.5f * sign, 60);  // past the setpoint: it unwinds at once
    CHECK(same(b.c.integral(), 8033.0f * sign, 1.5f));
  }
  for (auto [from, to] : {std::pair{65.0f, 35.0f}, std::pair{60.0f, 70.0f}}) {
    const float with = overshoot(from, to, true), without = overshoot(from, to, false);
    printf("overshoot %.0f to %.0f F: %.2f F with anti-windup, %.2f F without\n", from, to, with, without);
    CHECK(with < without);
  }
  printf("anti-windup: ok\n");
}

int main() {
  test_against_original();
  test_protections();
  test_changeover();
  test_anti_windup();
  printf("all passed\n");
}
