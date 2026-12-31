# Fridge controller firmware

ESPHome firmware for the fermentation fridge: ESP32, two DS18B20 probes, Adafruit 16x2 LCD shield with five buttons, and two outputs for compressor and heater. The control loop, display, buttons and settings run on the ESP32. WiFi and Home Assistant are optional and only read values and change settings.

Status: version 0.2.0. Compiles and passes the PC tests. This version has not yet run on hardware.

## Operation

| Button | Main screen | Information page |
|---|---|---|
| UP / DOWN | Setpoint ± 0.5 °F, repeats while held | Back to main screen |
| SELECT | Mode: Off, Beer, Fridge | Back to main screen |
| LEFT / RIGHT | Information pages | Previous / next page |

The controlled temperature is shown in large digits and the other one at bottom right. A symbol beside SET shows cooling (snowflake), heating (flame) or compressor locked out (lock). Information pages: air target, compressor timing, connections. An information page closes after 15 s.

## Control

- **Beer mode**: the air target is the beer setpoint plus a proportional and an integral correction, limited to ± 10 °F around the setpoint. The air temperature is held at the target within 0.5 °F.
- **Fridge mode**: the air temperature is held at the fridge setpoint.
- **Compressor**: runs at least 3 min, stays off at least 5 min, and stays off for the first 5 min after power-up. Heating and cooling are separated by at least 5 min.

All limits and timings are in `Limits` at the top of `components/fridge_controller/control.h`. The control logic and values match the earlier Arduino version. Differences:

- Readings outside 0 to 120 °F are ignored. A DS18B20 that has just been reset can report 185 °F.
- A probe without a valid reading for 10 s counts as missing. The outputs then switch off and the display shows NO PROBE. The Arduino version switched off at the first bad reading.
- No start within 3 s of a mode or setpoint change, so stepping through the modes does not start the compressor.
- The heater output is enabled.

## Pins

| Function | GPIO |
|---|---|
| I2C SDA / SCL (LCD shield, address 0x20, through a 3.3 V to 5 V level shifter) | 21 / 22 |
| Compressor output, active high | 13 |
| Heater output, active high | 26 |
| 1-Wire data, both probes, 4.7 kΩ pull-up to GPIO14 | 27 |
| Probe supply, 3.3 V, both probes and the pull-up | 14 |

GPIO13 and GPIO26 are not driven while the ESP32 starts, so the driver boards need pull-down resistors. GPIO14 is set high before the 1-Wire bus is scanned and stays high.

## Install

Build with ESPHome 2026.12 or later, in this folder:

```
esphome compile fridge-controller.yaml
```

Output: `.esphome/build/fridge-controller/build/firmware.factory.bin`. For a browser install, connect the ESP32 by USB, open https://web.esphome.io in Chrome or Edge, select Connect, choose the serial port, select Install and choose the file.

WiFi credentials are entered in the browser after the install and stored on the ESP32. Home Assistant sets the API encryption key when the device is added. Neither is in this repository.

Probe addresses are set in `fridge-controller.yaml`. The start-up log lists the addresses found on the bus.

## Tests

The control, button, screen and display code has no ESPHome dependency and is tested on a PC:

```
g++ -std=c++20 -Wall -Wextra -o /tmp/fridge-tests tests/tests.cpp && /tmp/fridge-tests
```

- Control: same decisions as the original Arduino functions (`tests/original_control.h`) over 800 h of simulated operation with random setpoints, modes and probe faults.
- Protections, buttons and screens.
- Display driver: checked against a simulated MCP23017 and HD44780.
