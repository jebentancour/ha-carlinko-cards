# CarLinko Trips Card

**Card Title** (`name`) defaults to **Vehicle Trips**. **Show Card Title** (`show_title`) defaults to `true`. A custom title survives toggling visibility. See [device selection and overrides](../README.md#device-selection-and-overrides) for automatic assignment, saved devices and **Restore Automatic Discovery**.

Use `custom:chery-trips-card` and the unified module in the [installation guide](../README.md#installation). Open Vehicle Sensors, Reconstruction Settings, Display Options or Label Overrides in the visual editor. The card runs in the dashboard and estimates trips from Recorder history. Sensor resolution, delayed telemetry and retention limit the result.

## Reconstruct from Recorder

Select a CarLinko device to discover matching entities when available.
Manual entity selections override discovery, including use of another vehicle
integration. Enter the usable battery capacity to see consumption.

Example (replace all example IDs and capacity with actual values):

```yaml
type: custom:chery-trips-card
name: Vehicle Trips
battery_kwh: 42.5
history_days: 10
recent_trip_count: 5
minimum_trip_km: 2
refresh_minutes: 2
late_update_minutes: 6
units: metric
entities:
  odometer: sensor.chery_q_odometer
  speed: sensor.chery_q_speed
  soc: sensor.chery_q_soc
  ignition: binary_sensor.chery_q_ignition
  charging: binary_sensor.chery_q_charging
```

The required sensors are odometer, speed, traction battery SOC, ignition/HV
Ready and **active** charging status. A cable-connected binary sensor is not
sufficient. The visual editor allows comma-separated active and inactive state
values for ignition and charging, with unknown values remaining unknown.
Fallback distance/speed units can be provided if an entity lacks a recorded
unit. Metric and imperial sources are normalised internally.

The card starts a candidate trip after a known parked state and ignition-on
while charging is inactive. Movement confirms the candidate. Ignition-off
closes the trip, including stationary time with ignition on. A short
speed-confirmed lead-in (up to 120 seconds) before ignition-on can be included
when a known parked baseline is present and speed stays positive. Charging
prevents trip detection. If the charging status changes after ignition-on, the
trip starts then, or at the first movement seen before it, with reduced timing
confidence in that case. An unknown ignition/charging invalidates a candidate.
The first open trip at the history boundary is excluded because its start is
unknown. Completed trips below the minimum distance are excluded. Odometer
rollback and implausible average speeds are rejected, except that a detected
delayed-start trip with usable odometer distance can retain the distance while
suppressing its impossible apparent average speed.

The late odometer correction window defaults to six minutes, adjustable from
zero (disabled) to ten. It can accept a total of up to 5 km of positive
odometer updates after ignition-off while parked, not charging, with no new
movement/ignition or unknown-state boundary. It does not extend the trip
duration. A nearby delayed SOC decline within 60 seconds of an accepted late
odometer reading can be associated with it. A standalone parked SOC decrease
is not treated as driving consumption. These heuristics can still be wrong
when telemetry is delayed or missing.

Energy is estimated as usable capacity × net SOC drop / 100. Consumption is
estimated energy / distance × 100. Zero/negative SOC drop or unavailable SOC
does not invent a zero consumption value. Average speed includes stops;
moving speed uses recorded speed changes, with a configurable upper bound on
unsupported intervals (default five minutes). When coverage is insufficient
moving speed is unavailable. Moving speed and energy are retained internally
for analysis and consumption calculation but are not displayed as tiles on the card.

### Timing and speed reliability

- A positive speed with an odometer increase in the first acquisition,
  or in a speed-confirmed lead-in, indicates a possible late start.
  Ignition-off while moving/unknown, or a charging-forced end, also lowers
  timing confidence. Recorded duration is not extrapolated backwards.
- A step-wise integral of recorded speed over supported intervals is compared
  with odometer distance. A discrepancy greater than the larger of 1 km or
  25% of the trip distance lowers speed confidence. The odometer remains the
  distance source. Missing/overlong moving-speed intervals lower average-speed
  confidence and suppress moving-speed estimates.
- Speed estimates greater than observed peak speed plus the larger of
  10 km/h or 15% of that peak are suppressed when a positive peak is known.
  The 250 km/h plausibility ceiling also applies. These tolerances are fixed
  heuristics to allow for whole-kilometre odometer steps and sparse updates.
- A plain value means no reliability warning was detected; it does not
  guarantee accuracy. A tilde (~) indicates reduced confidence, and a dash
  indicates unavailable or unsupported values. Reduced and insufficient values have a title tooltip.
- Speed integration uses held state between changes, not a continuous
  speed trace. A missing or delayed report can evade the checks.

The card requests Home Assistant's history endpoint via the authenticated
frontend session, in three-day batches on initial load and incremental updates
every two minutes thereafter. The default history limit is ten days,
configurable up to 30, but actual Recorder retention and entity exclusions
determine available data. Results are estimates, not a permanent record.

Reference: https://developers.home-assistant.io/docs/api/rest/

## Verification

From the repository root, run `npm test` for the mocked Recorder reconstruction tests. The browser gallery uses synthetic history to demonstrate a completed trip, an active trip and reduced confidence.

## Configuration reference

| Key | Default and values |
| --- | --- |
| `name` | Vehicle Trips. |
| `device` | Optional. Can discover one CarLinko device automatically. |
| `entities` | `odometer`, `speed`, `soc`, `ignition`, `charging`. Explicit selections override discovery. |
| `battery_kwh` | Usable battery capacity. Unset by default. Needed only for consumption. |
| `units` | `metric` or `imperial`. |
| `history_days` | 10, bounded to 1–30. Recorder may retain less. |
| `recent_trip_count` | 5, bounded to 1–30. |
| `minimum_trip_km` | 2 km. Minimum supported value 0.1 km. |
| `refresh_minutes` | 2, bounded to 1–60. Refresh also available manually. |
| `speed_gap_minutes` | 5, bounded to 1–30. Maximum supported interval for held-speed integration. |
| `late_update_minutes` | 6, bounded to 0–10. Set 0 to disable late odometer correction. |
| `odometer_unit`, `speed_unit` | Unset. Fallbacks for unitless history. Editor choices are `km` / `mi` and `km/h` / `mph`. |
| `ignition_on`, `ignition_off` | Comma-separated active and inactive states. Built-in lists recognize standard on/off, 1/0, ready/parked and related aliases. |
| `charging_on`, `charging_off` | Comma-separated active and inactive states. Built-in lists distinguish active AC/DC from idle, connected and completed. Unknown or ambiguous states remain unknown. |
| `display` | `current` and `recent` both default to true. Set either to false to hide its section. |
| `labels` | Optional `current`, `recent`, `distance`, `consumption`, `duration`, `avg_speed`, `date`. Defaults use the built-in section and metric names. |

The [source defaults](../src/chery-trips-card.js) list the exact accepted ignition and charging aliases.
