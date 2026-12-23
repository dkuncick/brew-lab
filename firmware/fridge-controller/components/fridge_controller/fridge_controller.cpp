#include "fridge_controller.h"

#include <cinttypes>

#include "esphome/core/log.h"

#ifdef USE_API
#include "esphome/components/api/api_server.h"
#endif
#ifdef USE_NETWORK
#include "esphome/components/network/util.h"
#endif

namespace esphome::fridge_controller {

static const char *const TAG = "fridge";
static const char *const MODE_NAMES[] = {"Off", "Beer", "Fridge"};
static const char *const STATE_NAMES[] = {"idle", "cooling", "heating"};

static constexpr uint32_t PREF_KEY = 0xF21D6E01;  // changes if the Settings layout changes
static constexpr uint32_t TICK_MS = 1000;
static constexpr uint32_t PUBLISH_MS = 5000;
static constexpr uint32_t SAVE_DELAY_MS = 1000;
static constexpr uint32_t BUTTON_MS = 20;
static constexpr uint32_t FRAME_MS = 100;
static constexpr uint32_t SHIELD_CHECK_MS = 1000;
static constexpr uint32_t SHIELD_RETRY_MS = 5000;
static constexpr uint32_t LCD_BUDGET_MS = 8;

static constexpr uint8_t REG_IODIRB = 0x01;
static constexpr uint8_t REG_GPIOA = 0x12;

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
  this->lcd_.restart(now);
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
  this->update_shield_(now);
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
  this->cooling_sensor_->publish_state(state == fridge::ST_COOL);
  this->heating_sensor_->publish_state(state == fridge::ST_HEAT);
  this->probe_sensor_->publish_state(this->ctl_.probe_missing());
}

fridge::View FridgeController::view_() const {
  fridge::View v;
  v.mode = this->ctl_.mode;
  v.state = this->ctl_.state();
  v.beer = this->ctl_.beer();
  v.air = this->ctl_.air();
  v.setpoint = this->ctl_.active_sp();
  v.target = this->ctl_.target();
  v.waiting = this->ctl_.waiting();
  v.probe_missing = this->ctl_.probe_missing();
  v.cool_wait = this->ctl_.cool_wait();
  v.in_state = this->ctl_.in_state();
  v.page = this->buttons_.page;
#ifdef USE_NETWORK
  v.wifi = network::is_connected();
#endif
#ifdef USE_API
  v.home_assistant = api::global_api_server != nullptr && api::global_api_server->is_connected(true);
#endif
  return v;
}

// Control does not depend on the shield: if it stops answering, only the display and buttons are lost.
void FridgeController::shield_lost_(uint64_t now) {
  if (this->shield_ok_)
    ESP_LOGW(TAG, "LCD shield not answering");
  this->shield_ok_ = false;
  this->shield_retry_ = now + SHIELD_RETRY_MS;
  this->lcd_.restart(now);
}

void FridgeController::update_shield_(uint64_t now) {
  if (now < this->shield_retry_)
    return;

  if (this->lcd_.ready()) {
    if (now - this->last_buttons_ >= BUTTON_MS) {
      this->last_buttons_ = now;
      uint8_t port;
      if (this->read_register(REG_GPIOA, &port, 1) != i2c::ERROR_OK)
        return this->shield_lost_(now);
      const uint8_t page = this->buttons_.page;
      if (this->buttons_.update(~port & 0x1F, now, this->ctl_)) {
        this->settings_changed_(now);
        this->last_frame_ = 0;
      }
      if (this->buttons_.page != page)
        this->last_frame_ = 0;
    }
    // Port B is all outputs. It reads as inputs again if the chip lost power.
    if (now - this->last_check_ >= SHIELD_CHECK_MS) {
      this->last_check_ = now;
      uint8_t dir;
      if (this->read_register(REG_IODIRB, &dir, 1) != i2c::ERROR_OK || dir != 0)
        return this->shield_lost_(now);
    }
  }

  if (now - this->last_frame_ >= FRAME_MS) {
    this->last_frame_ = now;
    this->frame_ = fridge::render(this->view_());
  }
  for (uint64_t t = now; t - now < LCD_BUDGET_MS; t = millis_64()) {
    if (!this->lcd_.step(this->frame_, t))
      return this->shield_lost_(now);
    if (!this->lcd_.busy())
      break;
  }
  if (this->lcd_.ready() && !this->shield_ok_) {
    this->shield_ok_ = true;
    ESP_LOGI(TAG, "LCD shield ready");
  }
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
  LOG_I2C_DEVICE(this);
}

}  // namespace esphome::fridge_controller
