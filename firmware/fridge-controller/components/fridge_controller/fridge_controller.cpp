#include "fridge_controller.h"

#include <cinttypes>

#include "esphome/core/log.h"

namespace esphome::fridge_controller {

static const char *const TAG = "fridge";
static const char *const MODE_NAMES[] = {"Off", "Beer", "Fridge"};
static const char *const STATE_NAMES[] = {"idle", "cooling", "heating"};

static constexpr uint32_t PREF_KEY = 0xF21D6E01;  // changes if the Settings layout changes
static constexpr uint32_t TICK_MS = 1000;
static constexpr uint32_t PUBLISH_MS = 5000;
static constexpr uint32_t SAVE_DELAY_MS = 1000;

void ModeSelect::control(size_t index) { this->parent_->request_mode((fridge::Mode) index); }
void SetpointNumber::control(float value) { this->parent_->request_setpoint(this->fridge_, value); }

void FridgeController::setup() {
  // Outputs low before anything else
  for (GPIOPin *pin : {this->cool_pin_, this->heat_pin_}) {
    if (pin == nullptr)
      continue;
    pin->digital_write(false);
    pin->setup();
    pin->digital_write(false);
  }

  const uint64_t now = millis_64();
  this->pref_ = global_preferences->make_preference<Settings>(PREF_KEY, true);
  Settings s{};
  if (this->pref_.load(&s) && s.mode <= fridge::MODE_FRIDGE) {
    this->ctl_.set_beer_sp(s.beer_sp, now);
    this->ctl_.set_fridge_sp(s.fridge_sp, now);
    this->ctl_.set_mode((fridge::Mode) s.mode, now);
  }
  this->ctl_.heat_fitted = this->heat_pin_ != nullptr;
  this->ctl_.begin(now);

  this->beer_probe_->add_on_state_callback([this](float t) { this->ctl_.beer_reading(t, millis_64()); });
  this->air_probe_->add_on_state_callback([this](float t) { this->ctl_.air_reading(t, millis_64()); });

  this->last_tick_ = now;
  this->publish_settings_();
}

void FridgeController::loop() {
  const uint64_t now = millis_64();

  if (now - this->last_tick_ >= TICK_MS) {
    const float dt = (now - this->last_tick_) / 1000.0f;
    this->last_tick_ = now;
    this->ctl_.tick(now, dt);
    this->write_outputs_();
  }
  if (now - this->last_publish_ >= PUBLISH_MS || this->ctl_.state() != this->shown_state_) {
    this->last_publish_ = now;
    this->publish_(now);
  }
  this->save_if_due_(now);
}

// The only place that drives the outputs. Both come from one state, so they cannot be on together.
void FridgeController::write_outputs_() {
  const bool cool = this->ctl_.state() == fridge::ST_COOL;
  const bool heat = this->ctl_.state() == fridge::ST_HEAT;
  if (!cool)
    this->cool_pin_->digital_write(false);
  if (this->heat_pin_ != nullptr)
    this->heat_pin_->digital_write(heat);
  if (cool)
    this->cool_pin_->digital_write(true);
}

void FridgeController::on_shutdown() {
  this->cool_pin_->digital_write(false);
  if (this->heat_pin_ != nullptr)
    this->heat_pin_->digital_write(false);
}

void FridgeController::request_mode(fridge::Mode mode) {
  const uint64_t now = millis_64();
  this->ctl_.set_mode(mode, now);
  this->settings_changed_(now);
}

void FridgeController::request_setpoint(bool fridge, float value) {
  const uint64_t now = millis_64();
  if (fridge)
    this->ctl_.set_fridge_sp(value, now);
  else
    this->ctl_.set_beer_sp(value, now);
  this->settings_changed_(now);
}

void FridgeController::settings_changed_(uint64_t now) {
  this->dirty_ = true;
  this->changed_at_ = now;
  this->publish_settings_();
}

void FridgeController::save_if_due_(uint64_t now) {
  if (!this->dirty_ || now - this->changed_at_ < SAVE_DELAY_MS)
    return;
  this->dirty_ = false;
  const Settings s{(uint8_t) this->ctl_.mode, this->ctl_.beer_sp, this->ctl_.fridge_sp};
  if (!this->pref_.save(&s) || !global_preferences->sync())
    ESP_LOGW(TAG, "Settings could not be saved");
}

void FridgeController::publish_settings_() {
  this->mode_select_->publish_state((size_t) this->ctl_.mode);
  this->beer_number_->publish_state(this->ctl_.beer_sp);
  this->fridge_number_->publish_state(this->ctl_.fridge_sp);
}

void FridgeController::publish_(uint64_t now) {
  const fridge::State state = this->ctl_.state();
  if (state != this->shown_state_) {
    ESP_LOGI(TAG, "%s -> %s", STATE_NAMES[this->shown_state_], STATE_NAMES[state]);
    this->shown_state_ = state;
  }
  this->beer_sensor_->publish_state(this->ctl_.beer());
  this->air_sensor_->publish_state(this->ctl_.air());
  this->target_sensor_->publish_state(this->ctl_.target());
  this->wait_sensor_->publish_state(this->ctl_.cool_wait());
  this->heat_wait_sensor_->publish_state(this->ctl_.heat_wait());
  this->cooling_sensor_->publish_state(state == fridge::ST_COOL);
  this->heating_sensor_->publish_state(state == fridge::ST_HEAT);
  this->probe_sensor_->publish_state(this->ctl_.probe_missing());
}

void FridgeController::dump_config() {
  ESP_LOGCONFIG(TAG,
                "Fridge controller:\n"
                "  Mode: %s, beer setpoint %.1f F, fridge setpoint %.1f F\n"
                "  Compressor: min on %" PRIu32 " s, min off %" PRIu32 " s",
                MODE_NAMES[this->ctl_.mode], this->ctl_.beer_sp, this->ctl_.fridge_sp, this->ctl_.lim.min_cool_on,
                this->ctl_.lim.min_cool_off);
  LOG_PIN("  Cool pin: ", this->cool_pin_);
  LOG_PIN("  Heat pin: ", this->heat_pin_);
}

}  // namespace esphome::fridge_controller
