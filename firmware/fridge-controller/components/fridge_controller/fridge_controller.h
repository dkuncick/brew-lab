#pragma once
// Connects the control, screen, button and LCD code to ESPHome.

#include "esphome/components/binary_sensor/binary_sensor.h"
#include "esphome/components/i2c/i2c.h"
#include "esphome/components/number/number.h"
#include "esphome/components/select/select.h"
#include "esphome/components/sensor/sensor.h"
#include "esphome/core/component.h"
#include "esphome/core/hal.h"
#include "esphome/core/helpers.h"
#include "esphome/core/preferences.h"

#include "buttons.h"
#include "control.h"
#include "lcd.h"
#include "screen.h"

namespace esphome::fridge_controller {

class FridgeController;

class ModeSelect : public select::Select, public Parented<FridgeController> {
 protected:
  void control(size_t index) override;
};

class SetpointNumber : public number::Number, public Parented<FridgeController> {
 public:
  explicit SetpointNumber(bool fridge) : fridge_(fridge) {}

 protected:
  void control(float value) override;
  bool fridge_;
};

struct Settings {
  uint8_t mode;
  float beer_sp;
  float fridge_sp;
} PACKED;

class FridgeController : public Component, public i2c::I2CDevice {
 public:
  void setup() override;
  void loop() override;
  void dump_config() override;
  void on_shutdown() override;
  // Before WiFi, so control starts whether or not a network is available
  float get_setup_priority() const override { return setup_priority::HARDWARE; }

  void set_beer_probe(sensor::Sensor *s) { beer_probe_ = s; }
  void set_air_probe(sensor::Sensor *s) { air_probe_ = s; }
  void set_cool_pin(GPIOPin *p) { cool_pin_ = p; }
  void set_heat_pin(GPIOPin *p) { heat_pin_ = p; }

  void set_mode_select(ModeSelect *s) { mode_select_ = s; }
  void set_beer_setpoint_number(SetpointNumber *n) { beer_number_ = n; }
  void set_fridge_setpoint_number(SetpointNumber *n) { fridge_number_ = n; }
  void set_beer_temperature_sensor(sensor::Sensor *s) { beer_sensor_ = s; }
  void set_air_temperature_sensor(sensor::Sensor *s) { air_sensor_ = s; }
  void set_air_target_sensor(sensor::Sensor *s) { target_sensor_ = s; }
  void set_compressor_wait_sensor(sensor::Sensor *s) { wait_sensor_ = s; }
  void set_cooling_sensor(binary_sensor::BinarySensor *s) { cooling_sensor_ = s; }
  void set_heating_sensor(binary_sensor::BinarySensor *s) { heating_sensor_ = s; }
  void set_probe_missing_sensor(binary_sensor::BinarySensor *s) { probe_sensor_ = s; }

  // Changes from Home Assistant
  void request_mode(fridge::Mode mode);
  void request_setpoint(bool fridge, float value);

 protected:
  struct LcdWriter {
    FridgeController *parent;
    bool operator()(uint8_t reg, const uint8_t *data, size_t len) const {
      return parent->write_register(reg, data, len) == i2c::ERROR_OK;
    }
  };

  void settings_changed_(uint64_t now);
  void save_if_due_(uint64_t now);
  void write_outputs_();
  void publish_settings_();
  void publish_(uint64_t now);
  void update_shield_(uint64_t now);
  void shield_lost_(uint64_t now);
  fridge::View view_() const;

  fridge::Controller ctl_;
  fridge::Buttons buttons_;
  fridge::Lcd<LcdWriter> lcd_{LcdWriter{this}};
  fridge::Frame frame_{};

  ESPPreferenceObject pref_;
  uint64_t last_tick_ = 0, last_publish_ = 0, last_buttons_ = 0, last_frame_ = 0, last_check_ = 0;
  uint64_t changed_at_ = 0, shield_retry_ = 0;
  bool dirty_ = false, shield_ok_ = false;
  fridge::State shown_state_ = fridge::ST_IDLE;

  sensor::Sensor *beer_probe_{nullptr}, *air_probe_{nullptr};
  GPIOPin *cool_pin_{nullptr}, *heat_pin_{nullptr};
  ModeSelect *mode_select_{nullptr};
  SetpointNumber *beer_number_{nullptr}, *fridge_number_{nullptr};
  sensor::Sensor *beer_sensor_{nullptr}, *air_sensor_{nullptr}, *target_sensor_{nullptr}, *wait_sensor_{nullptr};
  binary_sensor::BinarySensor *cooling_sensor_{nullptr}, *heating_sensor_{nullptr}, *probe_sensor_{nullptr};
};

}  // namespace esphome::fridge_controller
