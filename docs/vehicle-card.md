# CarLinko Vehicle Card

**Card Title** (`name`) defaults to **Vehicle Overview**. **Show Card Title** (`show_title`) defaults to `false`. A custom title survives toggling visibility. See [device selection and overrides](../README.md#device-selection-and-overrides) for automatic assignment, saved devices and **Restore Automatic Discovery**.

Use `custom:chery-car-card`. Select a discovered vehicle or map traction battery SOC under `entities.battery` to display the card. Supply a compatible range source for range readings. Speed or movement, ignition or HV state, location and charging inputs enable their respective status indicators. Missing readings remain unknown.

## Vehicle model

Select **Vehicle Model** in **Vehicle Appearance**. `vehicle_model` defaults to `chery_q_ev` and also accepts `jaecoo_j5_ev`. Device selection and sensor overrides remain independent.

```yaml
type: custom:chery-car-card
vehicle_model: jaecoo_j5_ev
```

The J5 EV uses day and night art for home and away. Charging and plugged-in states use the scene for the reported location. Driving uses the away art. If the car is stationary with unknown location, the header stays plain unless you provide a custom image. The artwork never changes the status text. Existing custom images still take priority using the original operational scene keys, such as `plug-night` during home AC charging.

For the J5 EV, set `vehicle_colour` to `original` (default), `white`, `silver`, `black` or `custom`. The standard colours are visual approximations. Switching models falls back to the new pack's default if your preset is unavailable there. A valid custom colour carries across.

## Range and consumption

**Range Estimation** supports `vehicle` (OEM), `external` (`range_entity`), `consumption` (remaining energy divided by consumption), and `fixed` (`full_range_km` scaled by SOC). Existing YAML with `full_range_km` still selects fixed mode when the method is omitted. An unavailable alternate estimate can fall back to OEM unless `range_fallback: false`. Set `distance_unit` to `auto`, `km`, or `mi`.

Consumption mode uses `entities.consumption` and `entities.energy_left`, or computes energy from usable `battery_kwh` and SOC. `fixed_consumption` in kWh/100 km can provide a fallback. **Consumption Display** configures independent sensors, labels, order and decimal precision. An explicit empty `consumption_tiles` list hides the tiles. External sensors must report supported units.

## Charging and location

The charging binary sensor, connector and detailed status distinguish active charging, plugged-in idle, completion and unknown. Explicit off or idle status takes precedence over power. A scoped, valid AC wallbox reading below the threshold can veto a charging indication when meter verification is enabled. It does not apply to DC charging or an out-of-scope home meter. **Charging Settings** configures power source, wallbox scope, target SOC and efficiency. Optional vehicle power and remaining time sensors can supply charging figures.

BLE `at_home` maps on to home and off to away. A custom `location` tracker or binary sensor overrides it. Set `location_on_means_home: false` to invert the custom binary sensor. Unavailable location stays unknown.

Set `unknown_location_scene` to `home` or `away` to show that artwork when the location is unknown, for example with a cloud-only connection. The default, `none`, keeps the plain header. It changes the picture only: the label still reads Location Unknown and a home-scoped wall meter stays ineligible.

## Appearance and warnings

Set paint under **Vehicle Appearance**, including a custom colour with the native Home Assistant colour wheel. Clearing it restores the saved preset. YAML uses `vehicle_colour` and quoted `custom_colour` hex. Day and night follow `sun.sun`. For another vehicle use `image_pack: none`, `show_image: false` or local replacement images under `images`. Optional lock, boot, door, window, sunroof, climate and last-reading entities provide condition and stale telemetry warnings. Explicit null entity overrides disable the corresponding discovery.

Use **Sensor Overrides** to map vehicle readings. In **Diagnostics**, choose **Show last reading** and set a stale warning threshold in minutes. A value of zero disables the warning.

## Configuration reference

### Range inputs and defaults

| Method | Inputs |
| --- | --- |
| `vehicle` | `entities.range`, a vehicle-reported distance. |
| `external` | `range_entity`, a distance from another sensor. |
| `consumption` | `entities.energy_left` or `battery_kwh` × SOC, and positive `entities.consumption` or `fixed_consumption`. |
| `fixed` | Positive `full_range_km` scaled by `entities.battery` SOC. |

Set `range_method` explicitly. If omitted, a configured external range wins, then a positive full range, then vehicle range. `range_fallback` and `show_oem_range` default to true. `battery_kwh`, `full_range_km` and `fixed_consumption` have no assumed values. `distance_unit` defaults to `auto`, with `km` and `mi` overrides. Supported calculation inputs include km, mi or m, Wh or kWh and common energy-per-distance and distance-per-energy units.

### Charging options

| Key | Default and behaviour |
| --- | --- |
| `power_source` | `auto` tries eligible wall power, reported vehicle power, then estimated battery power. Select `external`, `vehicle` or `estimated` to restrict it. |
| `charger_power`, `volts`, `amps` | Optional wall meter inputs. Power accepts W or kW. Current and voltage use A and V. |
| `charger_scope` | `home` by default, or `any`. DC excludes the AC meter. |
| `charging_threshold_kw` | 0.3 kW. Sets the minimum valid displayed power and idle verification threshold. |
| `verify_charging_with_meter` | true. Eligible, non-negative AC meter power below the threshold can veto charging. |
| `charging_power_fallback` | false. Enable to infer active/idle from power when explicit charging inputs are inconclusive. |
| `charging_efficiency` | 0.88. Multiplies wall input to estimate battery-side power for range gain. Vehicle and estimated battery power are already battery-side inputs for this calculation. |
| `derive_amps` | false by default. With wall power and voltage above 90 V, estimate single-phase current from power ÷ voltage if current is unavailable. |
| `target_soc`, `charge_target` | Default target 100%. A valid configured target sensor overrides it. |
| `charged` | Optional session-energy sensor, shown when charging and the meter location is eligible. |
| `labels` | Optional `charging_gain`, `charge_complete` and `charged` strings. Default labels are Range Added, Ready at and Energy Charged. |

Use `entities.charge_remaining` for positive time remaining under 48 hours. Ready at adds it to the current time. Estimated battery power divides remaining target energy by this duration. Range Added per hour uses charging power and the selected consumption estimate, with a range-to-energy ratio fallback when both inputs are available.

### Entities, appearance and display

- `device` (or legacy `device_id`) is optional. A unique discoverable device can be selected automatically. In `entities`, valid discovery overrides are `battery`, `range`, `consumption`, `energy_left`, `charge_power`, `charge_remaining`, `connector`, `charging`, `charging_status`, `plugged_in`, `at_home`, `speed`, `moving`, `ignition`, `hv_state`, `odometer`, `last_reading`, `lock`, `boot`, `sunroof`, `air_con`, and the `doors` and `windows` lists. Explicit null suppresses discovery for that input.
- `location`, `range_entity`, `charger_power`, `volts`, `amps`, `charged`, `charge_target`, `message` and `toggle` accept top-level entity IDs or overrides inside `entities`. `location_on_means_home` defaults to true. `toggle_name` defaults to the entity name or **Switch**. The control calls Home Assistant turn-on/off services.
- With Chery Q selected, `vehicle_colour` defaults to `cream`. Also accepts `purple`, `silver`, `white`, `grey`, `black`, `blue`, `green` and `custom`. Specify `custom_colour` with a quoted six-digit hex value. The editor stores the prior standard colour in `colour_preset`. The original is the fallback on clearing a custom colour without a stored preset.
- `images` maps local `/local/` or `/media/` URLs to `default`, or the scene keys `car`, `town`, `road`, `plug`, `fast`, `public-ac` with optional `-day` / `-night` suffixes. Day/night overrides win over the scene key, then the default. Set `image_pack: none` to suppress bundled art or `show_image: false` to hide it all.
- `consumption_tiles` is an ordered list of `entity`, optional `name`, `decimals` (default 1), `unit` and `icon`. If omitted, automatic mode groups the calculation entity and compatible legacy `tiles`. `consumption_label` defaults to **Primary**, and `consumption_heading` to **Consumption**. An empty heading hides that heading. Generic `tiles` use the same fields, with decimals unspecified by default.
- `show_charging`, `show_condition`, `show_tiles`, `show_controls`, `show_image`, `show_consumption` and `show_oem_range` default to true. `show_energy` and `show_diagnostics` default to false. `stale_after_minutes` defaults to 0, which disables stale warnings.

### Vehicle status dot

| Colour | State |
| --- | --- |
| Pulsing green | Actively charging |
| Static green | Charge complete and connected |
| Amber | Plugged in, idle |
| Blue | Driving |
| Teal | Ready, stationary |
| Grey | Parked |
| Amber | Battery unavailable |
| Grey | Charging status unknown |

### Examples

Separate cards in these [copyable examples](../examples/vehicle-options.yaml) cover external range, consumption-based range, custom tiles, wallbox power, BLE and custom paint.

## Using Your Own Vehicle Images

Add images in YAML without editing or rebuilding the JavaScript.

1. Create `/config/www/vehicle-images/` in your Home Assistant configuration directory.
2. Copy the desired images there, for example `/config/www/vehicle-images/my-car.webp`.
3. Open `/local/vehicle-images/my-car.webp` on your Home Assistant origin and check that the file loads. Home Assistant serves files under `www` through `/local/`. If you just created `www`, a Home Assistant restart may be needed.
4. Edit your dashboard, open the Vehicle Card configuration and switch to the YAML editor.
5. Add an `images` mapping alongside your existing device and sensor settings.
6. To use only your images, add `image_pack: none`. Leave it out to allow bundled artwork for scenes without a custom image.
7. Save the card and reload the dashboard.

### One image for all states

```yaml
type: custom:chery-car-card
image_pack: none
images:
  default: /local/vehicle-images/my-car.webp
```

### Different images by scene

```yaml
type: custom:chery-car-card
image_pack: none
images:
  default: /local/vehicle-images/my-car.webp
  car-day: /local/vehicle-images/home-day.webp
  car-night: /local/vehicle-images/home-night.webp
  town-day: /local/vehicle-images/away-day.webp
  town-night: /local/vehicle-images/away-night.webp
  road-day: /local/vehicle-images/driving-day.webp
  road-night: /local/vehicle-images/driving-night.webp
  plug-day: /local/vehicle-images/ac-charging-day.webp
  plug-night: /local/vehicle-images/ac-charging-night.webp
  fast-day: /local/vehicle-images/dc-charging-day.webp
  fast-night: /local/vehicle-images/dc-charging-night.webp
  public-ac: /local/vehicle-images/public-ac.webp
```

| Key | Scene |
| --- | --- |
| `default` | General fallback, including when no specific scene can be selected |
| `car` | Parked at home |
| `town` | Parked away |
| `road` | Driving |
| `plug` | AC connected at home |
| `fast` | DC connected |
| `public-ac` | AC connected away from home |

Every scene key except `default` accepts `-day` and `-night` variants. The card uses night when `sun.sun` is below the horizon. The AC/DC scenes follow connection state and can also be used when plugged in but idle.

The Vehicle Card selects an image in this order.

1. The specific scene and day/night key, such as `town-night`.
2. The general scene key, such as `town`.
3. The custom `default` image.
4. Matching bundled artwork, when available and enabled.

Use local URLs beginning with `/local/` or `/media/`. The card validates the URL after selecting the first populated custom key. An invalid URL can therefore block lower-priority custom entries, and a missing file at a valid URL does not trigger another fallback. Remove unused mappings or verify every URL before saving.

A single default image is sufficient. Use approximately 16:9 landscape WebP or another suitably compressed format. If you add multiple scenes, use similar dimensions, vehicle placement and viewing angles. Transparency is optional. Custom images retain their original colours. Dynamic recolouring uses masks tailored to the bundled artwork.

Set `show_image: false` to hide all Vehicle Card imagery, including custom images. These settings apply to the Vehicle Card. The Vehicle Condition Card uses its built-in Chery Q top-down artwork.
