# Fridge controller

Wiring, 3D print files, ESPHome firmware and Home Assistant setup for the fermentation fridge: a bare ESP32 (38-pin DevKit) in the power box, two DS18B20 probes, and two outputs for compressor and heater. The control loop and settings run on the ESP32. WiFi and Home Assistant are needed only to read values and change settings; without them, control continues with the last settings.

Status: version 0.3.1. Compiles and passes the PC tests. This version has not yet run on hardware. Version 0.3.0, with the same pins and control logic, runs on the controller: probes, Home Assistant, cooling and heating work.

## Operation

Mode (Off, Beer, Fridge) and setpoints (typed, 32 to 90 °F in 0.5 °F steps) are changed in Home Assistant and stored on the ESP32. There is no display and there are no buttons on the controller. Home Assistant also shows beer and air temperature, air target, compressor wait, heat wait, cooling, heating and probe missing.

The controller also serves a page on the local network with the same readings and settings, for use when Home Assistant is down. The Visit link on the device page in Home Assistant opens it. The user name is `fridge` and the password is the one set at build time.

## Control

- **Beer mode**: the air target is the beer setpoint plus a proportional and an integral correction, limited to ± 10 °F around the setpoint. The integral does not grow while the air target is at the limit (anti-windup). The air temperature is held at the target within 0.5 °F.
- **Fridge mode**: the air temperature is held at the fridge setpoint.
- **Compressor**: runs at least 3 min, stays off at least 5 min, and stays off for the first 5 min after power-up. Cooling starts at least 5 min after heating ends.
- **Heater**: runs at least 30 s and stays off at least 1 min. Heating starts at least 2 min after cooling ends or after power-up.

All limits and timings are in `Limits` at the top of `components/fridge_controller/control.h`. The control logic and values match the earlier Arduino version. Differences:

- The integral stops growing at the air target limit. The Arduino version kept integrating, which adds overshoot after a large setpoint change.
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

## Wiring

Everything is in one box: 120 V inlet, fuse, two switched sockets (FRIDGE, HEATER), 5 V supply, ESP32, two driver boards and two solid-state relays. Both probes share one 4-pin socket.

| Drawing | Shows |
|---|---|
| [Circuit](wiring/schematic.png) | Every connection, with pins and wire colors |
| [Power box](wiring/power-box.png) | Parts and wires in place, seen from the back of the drawer |
| [ESP32 and probe socket](wiring/esp32.png) | 10-pin housing, pull-up and probe socket |

![Circuit of the fridge controller](wiring/schematic.png)

Connector pins go by the numbers stamped on the connector, not by position.

| Part | Type |
|---|---|
| ESP32 | 38-pin DevKit, ESP32-WROOM-32, USB-C |
| 5 V supply | HiLetgo SM-PLG06-05, 1 A |
| Driver boards, 2 | XY-MOS, dual D4184 MOSFET, no optocoupler |
| Solid-state relays, 2 | PQLYT PQSSR-DA, 10 A, 3 to 32 V DC input |
| Probes, 2 | DS18B20, three-wire |
| Probe connector | GX12, 4-pin |
| Inlet | IEC C14 with screw flange |
| Fuse | 5 × 20 mm, panel holder, on the hot side |
| Sockets, 2 | NEMA 5-15, snap-in, pre-wired |
| Lever connectors | WAGO 221-415 (4) and 221-413 (1) |
| Resistors | 4.7 kΩ (1), 22 kΩ (2) |

## 3D print files

The box fits a recess of 203 × 203 × 70 mm. Panel and sled form a drawer that slides out of the shell with all wires attached. All parts print without support, in the orientation of the files.

| Part | Files in [enclosure](enclosure/) | Source |
|---|---|---|
| Shell | `shell.stl` | `box.scad` |
| Front panel, two colors | `panel_two_color.3mf`, or `panel.stl` with `panel_lettering.stl` | `box.scad` |
| Sled, carries all parts | `sled.stl` | `sled.scad` |

Only the front panel has lettering. It is inlaid 0.6 mm deep, flush with the face.

- **3MF:** body and lettering as two named parts in position, each with its own color. It contains no printer or filament settings. PrusaSlicer 2.7 opens it as two aligned objects, and the filament is then chosen for each. Not tested in other slicers.
- **STL:** `panel.stl` and `panel_lettering.stl` share one origin. Loaded together as one object with two parts, they line up, and each part takes its own filament.
- **One color:** `panel.stl` alone leaves the lettering engraved.

The lettering over the probe socket reads PROBE. An earlier version of the panel reads LINK there; the geometry is otherwise unchanged. Heat-set inserts: M3 × 5 (hole 4.0 mm), M4 × 6 (5.25 mm) and M2 × 3 (2.85 mm).

The sources need OpenSCAD 2021.01 or later. `BarlowCondensed-Bold.ttf` is the lettering font, under the SIL Open Font License (`OFL.txt`).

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

## Home Assistant

Two files add the fermentation schedule, phone alerts, dashboard and the receiver for Send to fridge in the Brew lab app:

- [fridge-package.yaml](home-assistant/fridge-package.yaml): all helpers and automations
- [fridge-dashboard.yaml](home-assistant/fridge-dashboard.yaml): the Fridge dashboard

Needed first: the unit system set to US customary (°F), the Home Assistant app on the phone, and an app for editing files, such as File editor.

1. Add the controller under Settings > Devices & services. Home Assistant finds it as an ESPHome device. Its entity names must start with `fridge_controller_`, which is the default.
2. Copy `fridge-package.yaml` into the folder that holds `configuration.yaml`.
3. Change the two lines marked EDIT in the copy:
   - EDIT 1: `notify.mobile_app_` followed by the phone name in lower case with underscores, for example `notify.mobile_app_pixel_9`.
   - EDIT 2: a webhook ID of at least 16 letters, digits, `-` or `_`. It works like a password, so a long random one is best.
4. Add to `configuration.yaml`. If it already has a `homeassistant:` line, only the two lines below it are added there.

   ```yaml
   homeassistant:
     packages:
       fridge: !include fridge-package.yaml
   ```

5. Restart Home Assistant.
6. Under Settings > Dashboards, add a new dashboard from scratch and open it. Select Edit dashboard, then Raw configuration editor in the menu, and replace the content with `fridge-dashboard.yaml`.
7. In Brew lab, under Settings > Fridge link, enter the Home Assistant address and the webhook ID. Send to fridge then fills the number boxes, and a phone notification lists the values.

The schedule starts when a stage is picked on the dashboard. Send to fridge never changes the stage.

The package is for a new setup. Where the same helpers and automations were already made by hand, it would add them a second time.

Tested with Home Assistant 2026.10.4 and a simulated controller. The phone notification and the copy steps were not part of that test.

## Tests

The control code has no ESPHome dependency and is tested on a PC:

```
g++ -std=c++20 -Wall -Wextra -o /tmp/fridge-tests tests/tests.cpp && /tmp/fridge-tests
```

- Control: same decisions as the original Arduino functions (`tests/original_control.h`) over 800 h of simulated operation with random setpoints, modes and probe faults, with the changeover time and the integration of the original.
- Protections: lockouts, minimum run times, rejected readings, missing probes and setpoint limits.
- Anti-windup: integral at, inside and leaving the limits, and overshoot after a large setpoint change in a simple fridge model.
