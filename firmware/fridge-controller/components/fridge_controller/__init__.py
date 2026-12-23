"""Fermentation fridge controller: control loop, LCD shield, buttons and saved settings."""

from esphome import pins
import esphome.codegen as cg
from esphome.components import binary_sensor, i2c, number, select, sensor
import esphome.config_validation as cv
from esphome.const import (
    CONF_ID,
    CONF_MODE,
    DEVICE_CLASS_COLD,
    DEVICE_CLASS_DURATION,
    DEVICE_CLASS_HEAT,
    DEVICE_CLASS_PROBLEM,
    DEVICE_CLASS_TEMPERATURE,
    STATE_CLASS_MEASUREMENT,
    UNIT_SECOND,
)

DEPENDENCIES = ["i2c"]
AUTO_LOAD = ["binary_sensor", "number", "select", "sensor"]

UNIT_F = "°F"
MODES = ["Off", "Beer", "Fridge"]  # order matches fridge::Mode

CONF_BEER_PROBE = "beer_probe"
CONF_AIR_PROBE = "air_probe"
CONF_COOL_PIN = "cool_pin"
CONF_HEAT_PIN = "heat_pin"
CONF_BEER_SETPOINT = "beer_setpoint"
CONF_FRIDGE_SETPOINT = "fridge_setpoint"
CONF_COMPRESSOR_WAIT = "compressor_wait"
CONF_COOLING = "cooling"
CONF_HEATING = "heating"
CONF_PROBE_MISSING = "probe_missing"
TEMPERATURES = ("beer_temperature", "air_temperature", "air_target")
BINARY = {
    CONF_COOLING: DEVICE_CLASS_COLD,
    CONF_HEATING: DEVICE_CLASS_HEAT,
    CONF_PROBE_MISSING: DEVICE_CLASS_PROBLEM,
}

ns = cg.esphome_ns.namespace("fridge_controller")
FridgeController = ns.class_("FridgeController", cg.Component, i2c.I2CDevice)
ModeSelect = ns.class_(
    "ModeSelect", select.Select, cg.Parented.template(FridgeController)
)
SetpointNumber = ns.class_(
    "SetpointNumber", number.Number, cg.Parented.template(FridgeController)
)

SETPOINT_SCHEMA = number.number_schema(
    SetpointNumber,
    unit_of_measurement=UNIT_F,
    device_class=DEVICE_CLASS_TEMPERATURE,
)

CONFIG_SCHEMA = (
    cv.Schema(
        {
            cv.GenerateID(): cv.declare_id(FridgeController),
            # Probe readings in degrees F
            cv.Required(CONF_BEER_PROBE): cv.use_id(sensor.Sensor),
            cv.Required(CONF_AIR_PROBE): cv.use_id(sensor.Sensor),
            cv.Required(CONF_COOL_PIN): pins.gpio_output_pin_schema,
            cv.Optional(CONF_HEAT_PIN): pins.gpio_output_pin_schema,
            cv.Required(CONF_MODE): select.select_schema(ModeSelect),
            cv.Required(CONF_BEER_SETPOINT): SETPOINT_SCHEMA,
            cv.Required(CONF_FRIDGE_SETPOINT): SETPOINT_SCHEMA,
            cv.Required(CONF_COMPRESSOR_WAIT): sensor.sensor_schema(
                unit_of_measurement=UNIT_SECOND,
                device_class=DEVICE_CLASS_DURATION,
                accuracy_decimals=0,
            ),
            **{
                cv.Required(key): sensor.sensor_schema(
                    unit_of_measurement=UNIT_F,
                    device_class=DEVICE_CLASS_TEMPERATURE,
                    state_class=STATE_CLASS_MEASUREMENT,
                    accuracy_decimals=1,
                )
                for key in TEMPERATURES
            },
            **{
                cv.Required(key): binary_sensor.binary_sensor_schema(device_class=cls)
                for key, cls in BINARY.items()
            },
        }
    )
    .extend(cv.COMPONENT_SCHEMA)
    .extend(i2c.i2c_device_schema(0x20))
)


async def to_code(config):
    var = cg.new_Pvariable(config[CONF_ID])
    await cg.register_component(var, config)
    await i2c.register_i2c_device(var, config)

    cg.add(var.set_beer_probe(await cg.get_variable(config[CONF_BEER_PROBE])))
    cg.add(var.set_air_probe(await cg.get_variable(config[CONF_AIR_PROBE])))
    cg.add(var.set_cool_pin(await cg.gpio_pin_expression(config[CONF_COOL_PIN])))
    if heat := config.get(CONF_HEAT_PIN):
        cg.add(var.set_heat_pin(await cg.gpio_pin_expression(heat)))

    mode = await select.new_select(config[CONF_MODE], options=MODES)
    await cg.register_parented(mode, var)
    cg.add(var.set_mode_select(mode))

    # Range and step match fridge::Limits in control.h
    for key, is_fridge in ((CONF_BEER_SETPOINT, False), (CONF_FRIDGE_SETPOINT, True)):
        num = await number.new_number(
            config[key], is_fridge, min_value=32, max_value=90, step=0.5
        )
        await cg.register_parented(num, var)
        cg.add(getattr(var, f"set_{key}_number")(num))

    for key in (*TEMPERATURES, CONF_COMPRESSOR_WAIT):
        cg.add(getattr(var, f"set_{key}_sensor")(await sensor.new_sensor(config[key])))
    for key in BINARY:
        sens = await binary_sensor.new_binary_sensor(config[key])
        cg.add(getattr(var, f"set_{key}_sensor")(sens))
