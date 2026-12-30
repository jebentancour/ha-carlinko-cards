# CarLinko Cards

Install one Home Assistant dashboard resource for three independent cards. Check EV range and charging, monitor tyres and doors, or reconstruct recent trips from Recorder history. Connect CarLinko or map compatible sensors from another vehicle integration.

**[v0.2.0-rc2](CHANGELOG.md#v020-rc2)** includes Jaecoo J5 EV artwork alongside the Chery Q EV. [Try the candidate in HACS](#hacs) or stay on **v0.1.0** for the stable version.

[![Project code license: MIT](https://img.shields.io/badge/project%20code-MIT-blue)](LICENSE)

[Vehicle](#carlinko-vehicle-card) · [Condition](#carlinko-vehicle-condition-card) · [Trips](#carlinko-trips-card) · [Install](#installation) · [Examples](#configuration) · [Supported vehicles](#supported-vehicles) · [Custom images](#using-your-own-vehicle-images) · [Vehicle requests](#requesting-additional-vehicle-support)

<p align="center">
  <img src="docs/screenshots/car-home.webp" width="32%" alt="Daytime at home with range, consumption and warning">
  <img src="docs/screenshots/condition-day.webp" width="32%" alt="Daytime driveway with tyre readings">
  <img src="docs/screenshots/trips-completed.webp" width="32%" alt="Last completed trip and five recent trips">
  <br><em>Vehicle · Vehicle Condition · Trips</em>
</p>

Card previews use Chromium and fictional telemetry. Select an image to see the full-size view.

## Highlights and compatibility

- Optional CarLinko discovery and manual sensor mapping support CarLinko and other vehicle integrations. Each card has a native Home Assistant visual editor.
- The cards run in the dashboard, use local entity data and bundled artwork, and adapt to narrow layouts. The collection requires no backend component of its own.

## Supported vehicles

| Built-in artwork | Chery Q EV | Jaecoo J5 EV |
| --- | --- | --- |
| Home and away scenes | Day and night | Day and night |
| Driving and charging | Dedicated scenes where supported | Driving uses the away scene. Charging follows location. |
| Top-down Condition Card | Driveway day/night and studio | Driveway day/night and studio, with J5-specific marker positions |
| Paint | Chery presets and Custom | Original Artwork, White, Silver, Black and Custom |

Choose **Vehicle Model** under **Vehicle Appearance** separately on each image card. The same choice can be set in YAML with `vehicle_model: jaecoo_j5_ev`. Existing cards default to the Chery Q EV. The model affects artwork and paint. The Home Assistant device and sensor mappings still control vehicle status, charging, range and condition.

For another vehicle, use [your own Vehicle Card images](#using-your-own-vehicle-images) or hide the imagery. The Trips Card uses compatible EV sensors with Recorder history regardless of model. See the [J5 gallery and vehicle pack guide](docs/vehicle-packs.md) for the new scenes, model selector and contribution details.

<p align="center">
  <img src="docs/screenshots/j5-car-home.webp" width="32%" alt="Jaecoo J5 EV parked at home in daylight">
  <img src="docs/screenshots/j5-car-ac-night.webp" width="32%" alt="Jaecoo J5 EV actively charging while using the home night artwork">
  <img src="docs/screenshots/j5-condition-custom.webp" width="32%" alt="Jaecoo J5 EV top-down in the studio with custom blue paint">
  <br><em>Jaecoo J5 EV · Home by day, AC charging at night and custom blue in the studio</em>
</p>

## CarLinko Vehicle Card

**Scenes.** Sensor readings distinguish parked, ready, driving, plugged in, charging and charge complete. The artwork follows the model, location, connector and daylight. The Chery Q uses a plain header for public AC unless you supply an image. A stationary J5 with unknown location also falls back to a plain header.

<p align="center">
  <img src="docs/screenshots/car-home.webp" width="32%" alt="Daytime at home with range, consumption and warning">
  <img src="docs/screenshots/car-away-night.webp" width="32%" alt="Parked away at night">
  <img src="docs/screenshots/car-driving.webp" width="32%" alt="Vehicle on the road">
  <br><em>Chery Q EV · Home, away at night and driving</em>
</p>

<p align="center">
  <img src="docs/screenshots/car-idle.webp" width="32%" alt="Connected to AC without active charging">
  <img src="docs/screenshots/car-ac.webp" width="32%" alt="Active AC charging with wall power and estimated ready time">
  <img src="docs/screenshots/car-dc.webp" width="32%" alt="DC charging showing vehicle power">
  <br><em>Connected but idle · AC charging · DC charging</em>
</p>

**Paint.** The Chery Q starts in cream/beige and offers lavender, silver, white, grey, black, blue and green. The J5 starts with **Original Artwork** and offers white, silver and black as approximate display colours. Factory finishes have not been verified. Both models support **Custom** with the Home Assistant colour picker. Recolouring preserves reflections and trim. Replacement images keep their original colours.

<p align="center">
  <img src="docs/screenshots/car-purple.webp" width="32%" alt="Lavender preset">
  <img src="docs/screenshots/car-blue.webp" width="32%" alt="Blue preset">
  <img src="docs/screenshots/car-custom.webp" width="32%" alt="Custom green paint">
  <br><em>Chery Q EV · Lavender, blue and custom green</em>
</p>

**Battery and range.** See SOC, a battery bar, optional remaining kWh and optional OEM comparison. Choose km or mi. Range can come from a vehicle sensor, an external distance estimate, remaining kWh divided by consumption, or SOC scaled by a configured full-battery distance. Alternative methods can fall back to the OEM sensor.

**Consumption.** Configure independently ordered tiles with custom labels and decimal places. Last 50 km, since charge and seven-day consumption are examples of external readings from template sensors or compatible integrations. A separate selection feeds range and charge-gain calculations. Values and units are styled separately, and additional entity tiles are available.

**Charging.** An active charge differs from a connected cable. Use charging, connector and status sources with optional scoped AC wallbox verification or power fallback. The card can show wall power with voltage/current, vehicle power, or battery power estimated from usable capacity, target SOC and time remaining. It can display estimated Range Added per hour, Ready at and eligible session energy. These stat labels can be customised.

**Location and warnings.** Use BLE home/away or a custom location entity with configurable binary polarity. Show door, window, sunroof and boot warnings, unlocked and climate status, last reading and stale data. Add a custom message, generic entity tiles, and an optional on/off switch.

[Vehicle settings, status colours and examples](docs/vehicle-card.md)

## CarLinko Vehicle Condition Card

Both models offer a studio view and a driveway that follows daylight or stays in day or night mode. Each has its own paint mask and door and window marker positions. Use the same model and colour settings on both cards for a matching dashboard.

<p align="center">
  <img src="docs/screenshots/condition-day.webp" width="32%" alt="Daytime driveway with tyre readings">
  <img src="docs/screenshots/condition-night.webp" width="32%" alt="Night driveway with vehicle shadow">
  <img src="docs/screenshots/condition-studio.webp" width="32%" alt="Studio view with white paint">
  <br><em>Chery Q EV · Daytime driveway, nighttime driveway and studio</em>
</p>

<p align="center">
  <img src="docs/screenshots/condition-custom.webp" width="32%" alt="Studio view with custom blue paint">
  <img src="docs/screenshots/condition-warnings.webp" width="32%" alt="Open door and window markers, low pressure, boot and voltage warnings">
  <img src="docs/screenshots/j5-condition-day.webp" width="32%" alt="Jaecoo J5 EV with position-specific door and window warnings">
  <br><em>Custom Chery Q paint · Chery Q warnings · J5 warnings</em>
</p>

- Monitor all four tyres in bar, kPa or psi and °C or °F. Set low/high pressure and high-temperature warning and critical thresholds.
- View position-specific door/window warning markers and aggregate condition, sunroof, boot, lock, climate, 12 V, optional location and last reading. Voltage has configurable warning and critical thresholds.
- Choose always, warnings-only or hidden for individual display groups. Door, window and sunroof warnings appear as markers on the top-down view.

[Condition settings and thresholds](docs/condition-card.md)

## CarLinko Trips Card

<p align="center">
  <img src="docs/screenshots/trips-completed.webp" width="32%" alt="Last completed trip and five recent trips">
  <img src="docs/screenshots/trips-current.webp" width="32%" alt="Trip in progress with recent completed trips">
  <img src="docs/screenshots/trips-reduced.webp" width="32%" alt="Trip estimate with reduced-confidence timing">
  <br><em>Completed trip · Trip in progress · Reduced confidence</em>
</p>

The current or last trip displays **Distance**, **Consumption**, **Duration** and **Average Speed**. The recent table adds date and time and lists distance, consumption and average speed for up to 30 completed trips. Refresh manually, choose metric or imperial units, rename labels and toggle either section.

The Trips Card reconstructs journeys while the dashboard is open using Recorder history for odometer, speed, SOC, ignition/HV Ready and active charging, plus configured usable battery capacity. Charging is excluded. The algorithm groups near-simultaneous samples, allows bounded late odometer corrections, handles delayed ignition and evaluates speed consistency. Rollback, missing data and short trips can suppress estimates. Recorder retention and sensor quality limit what can be recovered. The card does not log trips in the background.

A plain value means no reliability issue was detected, `~` means reduced confidence, and a dash means data is insufficient or unsupported.

[Trips settings and reconstruction details](docs/trips-card.md)

## Installation

### Home Assistant Marketplace

Use Marketplace for the stable release. For the J5 preview, follow the [HACS](#hacs) or [manual installation](#manual-installation) steps.

1. In Home Assistant 2026.11 or later, open **Settings → Marketplace → Add from link**.
2. Connect GitHub if prompted, enter `https://github.com/NeillHerbst/ha-carlinko-cards`, then select **Add**. Choose **Dashboard** if asked for the content type.
3. Open **CarLinko Cards**, select **Install**, then reload the dashboard.
4. In dashboard edit mode, add **CarLinko Vehicle Card**, **CarLinko Vehicle Condition Card** or **CarLinko Trips Card** and configure it in the visual editor.

Marketplace installs one JavaScript module for the collection. If you manage dashboard resources in YAML, add the resource shown in the install dialog. Marketplace serves dashboard resources under `/local/community/`. Older HACS installs can keep working with their existing `/hacsfiles/` URLs. See the [official Marketplace guide](https://www.home-assistant.io/integrations/marketplace/).

### HACS

1. For a first install, open **HACS → ⋮ → Custom repositories**. Add `https://github.com/NeillHerbst/ha-carlinko-cards` as **Dashboard**.
2. Open **CarLinko Cards** and select **Download**, or **⋮ → Redownload** for an existing installation.
3. For the stable release, select **v0.1.0**. To test the J5 artwork, open **Need a different version?** and select **v0.2.0-rc2** in the version list.
4. Confirm the download and reload the browser. If you manage resources in YAML, use the JavaScript module URL shown by HACS, normally `/hacsfiles/ha-carlinko-cards/ha-carlinko-cards.js`.
5. To return to stable, repeat the download with **v0.1.0**. The stable version has Chery Q artwork only.

### Manual installation

1. Download every file from [GitHub Releases](https://github.com/NeillHerbst/ha-carlinko-cards/releases) or from [dist](dist) on this branch.
2. Copy them together to `/config/www/ha-carlinko-cards/`. The module loads the images from its own folder.
3. Open **Settings → Dashboards → Resources**. Enable Advanced Mode in your profile if Resources is hidden.
4. Add `/local/ha-carlinko-cards/ha-carlinko-cards.js?v=0.2.0-rc2` as a **JavaScript module**. Match the version to your download.
5. Reload the dashboard, then add and configure a card using the examples below.

### Migrate from standalone cards

1. Install the bundled resource through Marketplace or manually.
2. Remove the old resource entries for `chery-car-card.js`, `chery-condition-card.js` and `chery-trips-card.js`. Keep your existing card YAML.
3. Reload all open dashboard tabs.

### Upgrade

1. Use **Settings → Updates** for Marketplace or update through legacy HACS. For manual installations, replace the JavaScript file and update the version in the resource URL.
2. Reload the dashboard. Keep a single resource entry for the bundle.

## Configuration

1. Edit your dashboard and select **Add card**.
2. Choose the card by name, or use **Manual** and start with the matching YAML.
3. Select your CarLinko device or map your entities. For Trips, enter the usable battery capacity to see consumption and verify that all five sensor inputs have Recorder history.

```yaml
type: vertical-stack
cards:
  - type: custom:chery-car-card
  - type: custom:chery-condition-card
  - type: custom:chery-trips-card
    battery_kwh: 42.5 # Replace with your usable capacity.
```

- [Vehicle Card guide](docs/vehicle-card.md)
- [Vehicle Condition Card guide](docs/condition-card.md)
- [CarLinko Trips Card guide](docs/trips-card.md)
- [Manual entity dashboard example](examples/manual-entities.yaml)

### Device selection and overrides

The visual editor selects a single compatible device automatically. Saving the card persists its ID in `device`. When more than one is available, choose **Vehicle Device (Optional)** to enable discovery, or select sensors manually. An unavailable saved device stays selected. Older `device_id` configurations remain valid.

**Auto** fields follow the selected device. **Manual** values stay in place when you switch vehicles, so review them before saving. Clear one override to resume discovery for that sensor, or use **Restore Automatic Discovery** to remove all listed sensor overrides on this card. This includes a manually selected calculation sensor for consumption. Separate consumption tiles, custom images and other settings are preserved.

### Titles and appearance

Use **Show Card Title** and **Card Title** in each editor, or set `show_title` and `name` in YAML. The Vehicle Card starts with **Vehicle Overview** hidden. **Vehicle Condition** and **Vehicle Trips** are visible by default. Each card keeps its own title when hidden.

Open **Vehicle Appearance** on either image card and select **Custom** under **Vehicle Colour**. The Home Assistant colour wheel appears directly below the selector. Adjust brightness or use **Clear Custom Colour** to return to your previous preset. The cards follow Home Assistant theme colours while retaining the original photographic lighting.

<table>
  <tr>
    <td width="33%" align="center" valign="top">
      <a href="docs/screenshots/editor-discovery.webp"><img src="docs/screenshots/editor-discovery.webp" width="100%" alt="Discovered Jaecoo J5 EV device and collapsed configuration groups"></a><br>
      Device discovery
    </td>
    <td width="33%" align="center" valign="top">
      <a href="docs/screenshots/editor-sensors.webp"><img src="docs/screenshots/editor-sensors.webp" width="100%" alt="Manual battery selection with automatically discovered range and usable energy"></a><br>
      Sensor overrides
    </td>
    <td width="33%" align="center" valign="top">
      <a href="docs/screenshots/editor-colour.webp"><img src="docs/screenshots/editor-colour.webp" width="100%" alt="Jaecoo J5 EV model selector, native colour wheel and brightness control"></a><br>
      Model and colour
    </td>
  </tr>
</table>

### Language

The cards and their editors follow the language and number format in your Home Assistant user profile. English and Spanish are included, and other languages fall back to English. Titles and labels that you set yourself are never translated.

## Using your own vehicle images

Add your own Vehicle Card imagery in the dashboard YAML editor. One default image can cover every state. You can also add different images for parked, driving or charging scenes in daylight and at night.

1. Create `/config/www/vehicle-images/` and copy your image there. Home Assistant serves it under `/local/vehicle-images/`.
2. Open the Vehicle Card in dashboard edit mode and switch to the YAML editor. Add the image settings below alongside your existing device and sensor settings. Use `image_pack: none` to disable the selected model’s bundled artwork.
3. Save the card and reload the dashboard.

```yaml
type: custom:chery-car-card
image_pack: none
images:
  default: /local/vehicle-images/my-car.webp
```

No JavaScript edits or rebuild are needed. The [custom image guide](docs/vehicle-card.md#using-your-own-vehicle-images) covers setup, supported keys and fallback order. Custom replacement imagery is available for the Vehicle Card. The Condition Card uses the built-in view for its selected model.

## Requesting additional vehicle support

Would you like dedicated visuals for your vehicle? The project is designed to expand to additional models. Visit the [GitHub Issues page](https://github.com/NeillHerbst/ha-carlinko-cards/issues) and open a request using the [Vehicle Support Request template](.github/ISSUE_TEMPLATE/vehicle-support.md). Where possible, include:

- Vehicle make and model, plus model year or generation where relevant.
- Side-view and top-down reference images, with permission to share them.
- Available Home Assistant integrations and the entities they expose.
- Vehicle-specific requirements, such as paint options or marker positions.

Dedicated support can include day/night home and away artwork, driving and AC/DC charging scenes, and paint masks for the Vehicle Card. For the Condition Card it can include correctly positioned top-down artwork, paint masks, door and window markers, lighting and aligned shadows across driveway and studio scenes. Requests help guide development and do not guarantee implementation.

Community contributions are welcome. Submit model-specific artwork or other vehicle support changes in a pull request targeting `dev`. Artwork included in the project must have documented redistribution rights.

## Contributing

Artwork, integration compatibility, bug fixes, features, documentation and tests are welcome. Open an issue to discuss significant changes and target `dev` with pull requests. [Contribution guidelines](CONTRIBUTING.md)

## Troubleshooting

- **Custom element doesn't exist** — Check the module URL and browser console, then reload. Remove old standalone resources after migrating.
- **Missing readings** — Select a device if multiple vehicles exist. Check entity IDs, states and units in Developer Tools, then try manual overrides.
- **No recent trips** — Verify all required sensors have Recorder history, the minimum distance is correct, and your dashboard account can read history.
- **Unexpected charging or range** — Check charging and connector states, wallbox scope, and calculation units. Use the Vehicle Card's diagnostics to inspect inputs.

## Credits

Thanks to [sunsetseatime](https://github.com/sunsetseatime), the original Chery car card author, for the design and ten bundled Chery Q images, and to subsequent contributors for maintaining the three cards. See [attribution and redistribution status](docs/attribution.md). This is a community project independent of CarLinko, Chery and Jaecoo.

See the [MIT licence](LICENSE) for newly authored project code and the attribution guide for bundled source notices and artwork permissions.
