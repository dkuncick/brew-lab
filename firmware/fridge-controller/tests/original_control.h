#pragma once
// Control functions copied unchanged from the Arduino version (brewpi_uno.ino), used as the reference
// for the ported controller. Only the definitions they need are added above them.

#include <cmath>

namespace original {

#define FRIDGE_HYST 0.5
#define MAX_DIFF 10.0
#define CASCADE_KP 5.0
#define CASCADE_KI 0.0025
#define INTEG_LIMIT (MAX_DIFF / CASCADE_KI)
#define MIN_COOL_ON 180UL
#define MIN_COOL_OFF 300UL
#define MIN_HEAT_ON 30UL
#define MIN_HEAT_OFF 60UL
#define SWITCH_LOCKOUT 300UL

using std::isnan;
enum Mode { MODE_OFF, MODE_BEER, MODE_FRIDGE };
enum State { ST_IDLE, ST_COOL, ST_HEAT };
struct { uint8_t mode; float beerSP, fridgeSP; } cfg;
State state = ST_IDLE;
int PIN_COOL = 6, PIN_HEAT = 5;
float beerT = NAN, fridgeT = NAN, fridgeTarget = NAN, integ = 0;
bool beerOK = false, fridgeOK = false;
unsigned long clock_ms = 0, stateSince = 0, lastCoolOff = 0, lastHeatOff = 0;
unsigned long millis() { return clock_ms; }
unsigned long secsSince(unsigned long t) { return (millis() - t) / 1000UL; }
void setOutput(int, bool) {}

void enterState(uint8_t s) {   // uint8_t not State. The IDE's auto-prototype runs before the enum exists.
  if (s == state) return;
  if (state == ST_COOL) lastCoolOff = millis();
  if (state == ST_HEAT) lastHeatOff = millis();
  state = (State)s;
  stateSince = millis();
  setOutput(PIN_COOL, s == ST_COOL);
  setOutput(PIN_HEAT, s == ST_HEAT);
}

void control(float dt) {
  if (cfg.mode == MODE_OFF || !fridgeOK || (cfg.mode == MODE_BEER && !beerOK)) {
    integ = 0;
    fridgeTarget = NAN;
    enterState(ST_IDLE);
    return;
  }

  if (cfg.mode == MODE_BEER) {
    float err = cfg.beerSP - beerT;
    integ += err * dt;
    if (integ >  INTEG_LIMIT) integ =  INTEG_LIMIT;
    if (integ < -INTEG_LIMIT) integ = -INTEG_LIMIT;
    fridgeTarget = cfg.beerSP + CASCADE_KP * err + CASCADE_KI * integ;
    if (fridgeTarget > cfg.beerSP + MAX_DIFF) fridgeTarget = cfg.beerSP + MAX_DIFF;
    if (fridgeTarget < cfg.beerSP - MAX_DIFF) fridgeTarget = cfg.beerSP - MAX_DIFF;
  } else {
    integ = 0;
    fridgeTarget = cfg.fridgeSP;
  }

  unsigned long inState = secsSince(stateSince);
  bool coolAllowed = (PIN_COOL >= 0)
                  && (lastCoolOff == 0 || secsSince(lastCoolOff) >= MIN_COOL_OFF)
                  && (lastHeatOff == 0 || secsSince(lastHeatOff) >= SWITCH_LOCKOUT);
  bool heatAllowed = (PIN_HEAT >= 0)
                  && (lastHeatOff == 0 || secsSince(lastHeatOff) >= MIN_HEAT_OFF)
                  && (lastCoolOff == 0 || secsSince(lastCoolOff) >= SWITCH_LOCKOUT);

  switch (state) {
    case ST_IDLE:
      if (fridgeT > fridgeTarget + FRIDGE_HYST && coolAllowed) enterState(ST_COOL);
      else if (fridgeT < fridgeTarget - FRIDGE_HYST && heatAllowed) enterState(ST_HEAT);
      break;
    case ST_COOL:
      if (fridgeT <= fridgeTarget && inState >= MIN_COOL_ON) enterState(ST_IDLE);
      break;
    case ST_HEAT:
      if (fridgeT >= fridgeTarget && inState >= MIN_HEAT_ON) enterState(ST_IDLE);
      break;
  }
}

unsigned long coolWaitSecs() {
  if (state != ST_IDLE || cfg.mode == MODE_OFF) return 0;
  unsigned long w = 0;
  if (lastCoolOff) { unsigned long s = secsSince(lastCoolOff); if (s < MIN_COOL_OFF) w = MIN_COOL_OFF - s; }
  if (lastHeatOff) { unsigned long s = secsSince(lastHeatOff); if (s < SWITCH_LOCKOUT && SWITCH_LOCKOUT - s > w) w = SWITCH_LOCKOUT - s; }
  return w;
}

}  // namespace original
