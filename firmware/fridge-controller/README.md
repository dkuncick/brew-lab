# Fridge controller firmware

ESPHome firmware for the fermentation fridge: a bare ESP32 (38-pin DevKit) in the power box, two DS18B20 probes, and two outputs for compressor and heater. The control loop and settings run on the ESP32. WiFi and Home Assistant are needed only to read values and change settings; without them, control continues with the last settings.

Status: version 0.3.2. Compiles and passes the PC tests. This version has not yet run on hardware. Version 0.3.1, with the same pins, runs on the controller: probes, Home Assistant, cooling, heating and updates over WiFi work.

## Operation

Mode (Off, Beer, Fridge) and setpoints (typed, 32 to 90 °F in 0.5 °F steps) are changed in Home Assistant and stored on the ESP32. There is no display and there are no buttons on the controller. Home Assistant also shows beer and air temperature, air target, compressor wait, heat wait, cooling, heating and probe missing.

The controller also serves a page on the local network with the same readings and settings, for use when Home Assistant is down. The Visit link on the device page in Home Assistant opens it. The user name is `fridge` and the password is the one set at build time.

## Control

- **Beer mode**: the air target is the beer setpoint plus a proportional and an integral correction, limited to ± 10 °F around the setpoint. The integral does not grow while the air target is at the limit (anti-windup). Cooling or heating starts when the air is more than 0.5 °F from the target.
- **Fridge mode**: the air temperature is held at the fridge setpoint.
- **Change between heating and cooling**: needs 2 °F more, so 2.5 °F from the target, until the other output has run. The heat left in the mat and the cold left in the evaporator carry the air past the target; without the wider gap each output triggers the other. In Fridge mode the air can therefore stay up to 2.5 °F from the setpoint. A mode change or restart clears this.
- **Compressor**: runs at least 3 min, stays off at least 5 min, and stays off for the first 5 min after power-up. Cooling starts at least 5 min after heating ends.
- **Heater**: runs at least 30 s and stays off at least 1 min. Heating starts at least 2 min after cooling ends or after power-up.

All limits and timings are in `Limits` at the top of `components/fridge_controller/control.h`. The control logic and values match the earlier Arduino version. Differences:

- The integral stops growing at the air target limit. The Arduino version kept integrating, which adds overshoot after a large setpoint change.
- The integral gain is 0.0006 instead of 0.0025 per °F·s (integral time 2.3 h instead of 33 min), from a cooling test with 5 gal of water. The water followed the air with a time constant of about 6 h.
- Changing between heating and cooling needs the larger error described above.
- Heating may start 2 min after cooling ends. The Arduino version waited 5 min.
- Readings outside 0 to 120 °F are ignored. A DS18B20 that has just been reset can report 185 °F.
- A probe without a valid reading for 10 s counts as missing. The outputs then switch off and Probe missing turns on in Home Assistant. The Arduino version switched off at the first bad reading.
- No start within 3 s of a mode or setpoint change, so passing through a mode does not start the compressor.
- The heater output is enabled.

## Pins

All wires leave the ESP32 through one 10-pin Dupont housing on pins 1 to 10 of the 5V row. Cavity 1 is at the 5V pin.

| Cavity | ESP32 pin | Function |
|---|---|---|
| 1 | 5V | 5 V supply |
| 5 | GPIO13 | Compressor output, active high |
| 6 | GND | Ground |
| 8 | GPIO14 | Probe supply, 3.3 V, both probes and the pull-up |
| 9 | GPIO27 | 1-Wire data, both probes, 4.7 kΩ pull-up to GPIO14 |
| 10 | GPIO26 | Heater output, active high |

Cavities 2, 3, 4 and 7 are empty.

GPIO13 and GPIO26 are not driven while the ESP32 starts, so each driver board has a 22 kΩ pull-down resistor from its trigger input to ground. GPIO14 is set high before the 1-Wire bus is scanned and stays high.

## Install

Create `secrets.yaml` in this folder with the password for the controller page. The file is git-ignored. The built firmware files contain the password, so they are not published.

```
web_password: "..."
```

Build with ESPHome 2026.12 or later, in this folder:

```
esphome compile fridge-controller.yaml
```

Output in `.esphome/build/fridge-controller/build/`: `firmware.factory.bin` for USB and `firmware.ota.bin` for WiFi.

Probe addresses are set in `fridge-controller.yaml`. The start-up log lists the addresses found on the bus.

### Over USB

Needed once, for the first version with WiFi updates (0.3.1), and as a fallback. Connect the ESP32 by USB, open https://web.esphome.io in Chrome or Edge, select Connect, choose the serial port, select Install and choose `firmware.factory.bin`. The USB install can erase the WiFi credentials and the Home Assistant encryption key.

WiFi credentials are entered in the browser after the install and stored on the ESP32. Home Assistant sets the API encryption key when the device is added. Neither is in this repository.

### Over WiFi

On the controller page, choose `firmware.ota.bin` under OTA Update and select Update. The WiFi credentials, the encryption key and the settings are kept. The controller restarts at the end, so the outputs switch off and the power-up lockouts apply.

## Tests

The control code has no ESPHome dependency and is tested on a PC:

```
g++ -std=c++20 -Wall -Wextra -o /tmp/fridge-tests tests/tests.cpp && /tmp/fridge-tests
```

- Control: same decisions as the original Arduino functions (`tests/original_control.h`) over 800 h of simulated operation with random setpoints, modes and probe faults, with the changeover time, integration and integral gain of the original and without the wider gap.
- Protections: lockouts, minimum run times, rejected readings, missing probes and setpoint limits.
- Changeover: larger error after the other output, normal band after the same output, cleared by a mode change.
- Anti-windup: integral at, inside and leaving the limits, and overshoot after a large setpoint change in a simple fridge model.
