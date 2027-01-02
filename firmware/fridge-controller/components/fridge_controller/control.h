#pragma once
// Fermentation fridge control logic. Plain C++ with no ESPHome dependency, so it can be tested on a PC.
// Ported from brewpi_uno.ino: beer/fridge cascade and compressor timing are unchanged.
// Differences in Limits: the heater may start sooner after cooling (heat_after_cool, 300 s in the original),
// the integral stops at the air target limit (anti_windup), the integral gain is lower (ki, 0.0025 in the
// original) and a change between heating and cooling needs a larger error (changeover).
// Temperatures in degrees F. Times in milliseconds since boot unless noted.

#include <cmath>
#include <cstdint>

namespace fridge {

enum Mode : uint8_t { MODE_OFF = 0, MODE_BEER = 1, MODE_FRIDGE = 2 };
enum State : uint8_t { ST_IDLE = 0, ST_COOL = 1, ST_HEAT = 2 };

struct Limits {
  // Setpoints
  float sp_min = 32.0f;
  float sp_max = 90.0f;
  // Cascade: air target = beer setpoint + kp * error + ki * integral
  float hysteresis = 0.5f;  // on/off band around the air target
  float changeover = 2.0f;  // added to the band when the other output ran last, so the two do not alternate
  float max_diff = 10.0f;   // air target stays within this distance of the beer setpoint
  float kp = 5.0f;          // degrees of air target per degree of beer error
  float ki = 0.0006f;       // per degree-second. kp / ki = 2.3 h; a 5 gal carboy follows the air in about 6 h
  bool anti_windup = true;  // the integral does not grow while the air target is at its limit
  // Compressor and heater timing, seconds
  uint32_t min_cool_on = 180;
  uint32_t min_cool_off = 300;
  uint32_t min_heat_on = 30;
  uint32_t min_heat_off = 60;
  uint32_t cool_after_heat = 300;  // idle time required before cooling after heating
  uint32_t heat_after_cool = 120;  // idle time required before heating after cooling
  // Protections added in the port
  uint32_t settle = 3;          // no start until this long after a mode or setpoint change
  uint32_t probe_timeout = 10;  // a probe without a valid reading for this long is treated as missing
  float reading_min = 0.0f;     // readings outside this range are rejected. A DS18B20 that has
  float reading_max = 120.0f;   // just been reset can report 185 F (85 C).
};

class Controller {
 public:
  Limits lim;

  Mode mode = MODE_OFF;
  float beer_sp = 65.0f;
  float fridge_sp = 65.0f;
  bool cool_fitted = true;
  bool heat_fitted = true;

  // Every boot counts as "compressor just stopped". Covers a power blink.
  void begin(uint64_t now) {
    now_ = now;
    state_since_ = now;
    last_cool_off_ = now;
    cooled_ = true;
  }

  void beer_reading(float t, uint64_t now) { accept_(t, now, beer_, beer_at_); }
  void air_reading(float t, uint64_t now) { accept_(t, now, air_, air_at_); }

  void set_mode(Mode m, uint64_t now) {
    if (m == mode)
      return;
    mode = m;
    integral_ = 0;
    last_output_ = ST_IDLE;
    changed_at_ = now;
    changed_ = true;
  }

  void set_beer_sp(float v, uint64_t now) { set_sp_(beer_sp, v, now); }
  void set_fridge_sp(float v, uint64_t now) { set_sp_(fridge_sp, v, now); }

  // Called about once per second. dt in seconds.
  void tick(uint64_t now, float dt) {
    now_ = now;
    expire_(now, beer_, beer_at_);
    expire_(now, air_, air_at_);

    if (mode == MODE_OFF || probe_missing()) {
      integral_ = 0;
      target_ = NAN;
      enter_(ST_IDLE);
      return;
    }

    if (mode == MODE_BEER) {
      const float integral_limit = lim.max_diff / lim.ki;
      const float err = beer_sp - beer_;
      const float next = clamp_(integral_ + err * dt, -integral_limit, integral_limit);
      const float correction = lim.kp * err + lim.ki * next;
      // At the limit, only changes that lead away from it are accepted
      const bool winding_up = (correction > lim.max_diff && err > 0) || (correction < -lim.max_diff && err < 0);
      if (!lim.anti_windup || !winding_up)
        integral_ = next;
      target_ = clamp_(beer_sp + lim.kp * err + lim.ki * integral_, beer_sp - lim.max_diff, beer_sp + lim.max_diff);
    } else {
      integral_ = 0;
      target_ = fridge_sp;
    }

    const uint32_t in_state = secs_since_(state_since_);
    const bool settled = !changed_ || secs_since_(changed_at_) >= lim.settle;
    const bool cool_allowed = cool_fitted && settled && cool_wait() == 0;
    const bool heat_allowed = heat_fitted && settled && heat_wait() == 0;

    const float cool_band = lim.hysteresis + (last_output_ == ST_HEAT ? lim.changeover : 0.0f);
    const float heat_band = lim.hysteresis + (last_output_ == ST_COOL ? lim.changeover : 0.0f);

    switch (state_) {
      case ST_IDLE:
        if (air_ > target_ + cool_band && cool_allowed)
          enter_(ST_COOL);
        else if (air_ < target_ - heat_band && heat_allowed)
          enter_(ST_HEAT);
        break;
      case ST_COOL:
        if (air_ <= target_ && in_state >= lim.min_cool_on)
          enter_(ST_IDLE);
        break;
      case ST_HEAT:
        if (air_ >= target_ && in_state >= lim.min_heat_on)
          enter_(ST_IDLE);
        break;
    }
  }

  State state() const { return state_; }
  float beer() const { return beer_; }
  float air() const { return air_; }
  float target() const { return target_; }
  float integral() const { return integral_; }

  // The air probe is needed in both modes, the beer probe only in beer mode.
  bool probe_missing() const {
    return mode != MODE_OFF && (std::isnan(air_) || (mode == MODE_BEER && std::isnan(beer_)));
  }

  // Seconds until the compressor may start, 0 if it may start now or is running
  uint32_t cool_wait() const {
    if (state_ == ST_COOL)
      return 0;
    uint32_t w = cooled_ ? remaining_(last_cool_off_, lim.min_cool_off) : 0;
    const uint32_t h = heated_ ? remaining_(last_heat_off_, lim.cool_after_heat) : 0;
    return h > w ? h : w;
  }

  // Seconds until the heater may start, 0 if it may start now or is running
  uint32_t heat_wait() const {
    if (state_ == ST_HEAT)
      return 0;
    uint32_t w = heated_ ? remaining_(last_heat_off_, lim.min_heat_off) : 0;
    const uint32_t c = cooled_ ? remaining_(last_cool_off_, lim.heat_after_cool) : 0;
    return c > w ? c : w;
  }

 protected:
  static float clamp_(float v, float lo, float hi) { return v < lo ? lo : (v > hi ? hi : v); }

  void accept_(float t, uint64_t now, float &value, uint64_t &at) {
    if (std::isnan(t) || t < lim.reading_min || t > lim.reading_max)
      return;  // keep the last good reading until it expires
    value = t;
    at = now;
  }
  void expire_(uint64_t now, float &value, uint64_t at) {
    if (!std::isnan(value) && now - at > lim.probe_timeout * 1000ULL)
      value = NAN;
  }
  void set_sp_(float &sp, float v, uint64_t now) {
    if (std::isnan(v))
      return;
    v = clamp_(v, lim.sp_min, lim.sp_max);
    if (v == sp)
      return;
    sp = v;
    changed_at_ = now;
    changed_ = true;
  }
  uint32_t secs_since_(uint64_t t) const { return (now_ - t) / 1000ULL; }
  uint32_t remaining_(uint64_t since, uint32_t needed) const {
    const uint32_t s = secs_since_(since);
    return s >= needed ? 0 : needed - s;
  }
  void enter_(State s) {
    if (s == state_)
      return;
    if (state_ == ST_COOL) {
      last_cool_off_ = now_;
      cooled_ = true;
    }
    if (state_ == ST_HEAT) {
      last_heat_off_ = now_;
      heated_ = true;
    }
    if (s != ST_IDLE)
      last_output_ = s;
    state_ = s;
    state_since_ = now_;
  }

  State state_ = ST_IDLE;
  State last_output_ = ST_IDLE;  // cooling or heating, whichever ran last in this mode
  float beer_ = NAN, air_ = NAN, target_ = NAN;
  float integral_ = 0;
  uint64_t now_ = 0, state_since_ = 0, last_cool_off_ = 0, last_heat_off_ = 0;
  uint64_t beer_at_ = 0, air_at_ = 0, changed_at_ = 0;
  bool cooled_ = false, heated_ = false, changed_ = false;
};

}  // namespace fridge
