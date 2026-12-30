# CarLinko Vehicle Condition Card

**Card Title** (`name`) defaults to **Vehicle Condition**. **Show Card Title** (`show_title`) defaults to `true`. A custom title survives toggling visibility. See [device selection and overrides](../README.md#device-selection-and-overrides) for automatic assignment, saved devices and **Restore Automatic Discovery**.

Use `custom:chery-condition-card`. Choose a CarLinko device or manually map sensors in the visual editor. There are no required sensors. Supply tyre pressure and temperature for each position, with optional lock, boot, door, window, sunroof, climate, auxiliary voltage, location and last-reading inputs. Unconfigured or unavailable values appear as unknown.

The Chery Q EV and Jaecoo J5 EV top-down scenes support automatic driveway lighting based on `sun.sun`, explicit day or night, and studio (`background: auto|day|night|studio`). Select preset or custom paint in **Vehicle Appearance**. The native colour picker adjusts paint without controlling a light entity. Reflections and shadows vary by scene.

Pressure display supports bar, kPa and psi. Temperature display supports °C and °F. Configure warning thresholds and display settings in the editor. Manual entity keys use the wheel or door position, for example `pressure_front_left`, `temperature_front_left`, `door_front_left` and `window_front_left`.

## Configuration reference

| Key | Default and values |
| --- | --- |
| `name` | Vehicle Condition. |
| `device` | Automatic discovery if one eligible CarLinko device is found. `device_id` is a legacy alias. |
| `vehicle_model` | `chery_q_ev` (default) or `jaecoo_j5_ev`. Independent of vehicle device selection. |
| `background` | `auto` follows `sun.sun` with daytime fallback. Also `day`, `night`, `studio`. |
| `vehicle_colour` | Chery Q defaults to `white`. It also supports `cream`, `purple`, `silver`, `grey`, `black`, `blue`, `green`, and `custom`. J5 supports `original` (default), `white`, `silver`, `black` and `custom`. |
| `custom_colour` | Quoted six-digit hex. The editor stores the prior preset as `colour_preset` for Clear Custom Colour. |
| `pressure_unit` | `bar`, `kPa`, or `psi`. |
| `temperature_unit` | `°C` or `°F`. |
| `show_location` | false. Enable to display the configured location. |
| `stale_after_minutes` | 0 disables warnings. Otherwise compares last-reading timestamp with the current time. |

Under `entities`, use `lock`, `boot`, `sunroof`, `climate`, `location`, `voltage`, `last_reading`, aggregate `doors`/ `windows`, or four position-specific keys per group. Combine `pressure_`, `temperature_`, `door_`, or `window_` with `front_left`, `front_right`, `rear_left`, `rear_right`. An explicit override wins over discovery.

Cars with indirect tyre monitoring show a status for each wheel. Discovery uses it when no pressure entity is available, or map `tyre_state_front_left`, `tyre_state_front_right`, `tyre_state_rear_left` and `tyre_state_rear_right`. Recognised states are `normal`, `insufficient`, `incompatible` and `under_inflated`. The status follows the `pressure` display setting.

Under `display`, choose `always`, `warnings` or `hidden` for `pressure`, `temperature`, `doors`, `windows`, `sunroof`, `lock`, `boot`, `climate`, `voltage` or `diagnostics`. Climate defaults to `warnings`, and all other groups default to `always`. The sunroof appears only when a sunroof entity is found or configured. Position markers appear only for open conditions and respect their group's hidden setting.

Thresholds are optional and use canonical units even when the display uses other units.

| Group | Keys under `thresholds` | Units |
| --- | --- | --- |
| Tyre pressure | `pressure_low`, `pressure_critical_low`, `pressure_high`, `pressure_critical_high` | bar |
| Tyre temperature | `temperature_high`, `temperature_critical_high` | °C |
| 12 V battery | `voltage_low`, `voltage_critical_low`, `voltage_high`, `voltage_critical_high` | V |

```yaml
type: custom:chery-condition-card
background: auto
pressure_unit: psi
thresholds:
  pressure_low: 2.0
  pressure_critical_low: 1.8
  pressure_high: 2.8
  pressure_critical_high: 3.1
  temperature_high: 50
  temperature_critical_high: 65
  voltage_low: 12.0
  voltage_critical_low: 11.5
display:
  doors: warnings
  windows: warnings
entities:
  pressure_front_left: sensor.example_front_left_pressure
  voltage: sensor.example_aux_voltage
```


## Artwork and backgrounds

Under **Vehicle Appearance**, select **Vehicle Colour** or choose **Custom** for the native wheel and brightness control. Choose **Automatic Driveway**, a fixed day or night scene, or **Studio** under **Background**. Choose your model under **Vehicle Model**. Both models share the driveway and studio backgrounds. Each model supplies its own top-down artwork, paint mask, and marker positioning. The J5 uses the same transparent top view in all three backgrounds, with a lighting adjustment for the nighttime driveway. The Condition Card has no YAML field for uploading a replacement vehicle or background. The [local image mapping](vehicle-card.md#using-your-own-vehicle-images) applies to the side-view card.

Hiding the title keeps the lock and location indicators available. In **Display Options**, choose which readings stay visible. In **Diagnostics**, set the last reading timestamp and stale warning threshold in minutes.


```yaml
type: custom:chery-condition-card
vehicle_model: jaecoo_j5_ev
background: studio
vehicle_colour: custom
custom_colour: "#155bb4"
```
