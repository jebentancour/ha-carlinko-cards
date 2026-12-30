# Changelog

## Unreleased

### Added

- Spanish translation of the cards and their editors, following the language and number format of the Home Assistant user.
- Optional `unknown_location_scene` on the Vehicle Card shows the home or away artwork when the location is unknown.
- Sunroof support. The Vehicle Card warns when it is open. The Condition Card shows its status and marks an open sunroof on the roof. Set `entities.sunroof` or let the cards discover it.
- The Condition Card shows a status per wheel for cars with indirect tyre monitoring.

### Changed

- Artwork is stored in separate files beside the module, so the browser downloads only the images in use. The module shrinks from 2.2 MB to 0.15 MB. Manual installations must copy every file from `dist`, and the resource type must be **JavaScript module**.
- All three cards discover entities from one shared table.
- The Trips Card no longer needs `battery_kwh`. Without it, only consumption stays empty.

### Fixed

- The Vehicle Card image fades into the card in light themes too, like the Condition Card, with the same fade height, which stays below the wheels. Neither card shows a thin line under the image.
- Keyboard focus outlines are complete and look the same in the Vehicle and Condition cards. Before, the image or the card edge cut some of them off.
- The Condition Card no longer rebuilds its images every second while the last reading is under a minute old, and keeps the selected colour in place when a reading changes.
- The Condition Card discovers the ha-carlinko 12 V battery sensor.
- The Trips Card discovers the ha-carlinko battery sensor from its translation key, so renamed or translated entity IDs work.
- The Trips Card recognises the `charge_complete`, `charge_canceled`, `stop_charging` and `hot_charging` states, and keeps trips that start in the same update that ends a charge, or before the charging status catches up.

## v0.2.0-rc2

RC2 updates the documentation for the Chery Q EV and Jaecoo J5 EV. The dashboard bundle is identical to RC1. Existing RC1 users can keep their current installation and YAML.

### Changed

- Aligned the README screenshot galleries and made card titles consistent across comparisons.
- Added dark-theme Home Assistant editor previews for device discovery, automatic and manual sensor selection, and vehicle model and paint selection.

### Testing this candidate

In HACS, open **CarLinko Cards → Download** (or **Redownload**), expand **Need a different version?** and select **v0.2.0-rc2**. Reload your dashboard. For manual installation, use the attached `ha-carlinko-cards.js` module. **v0.1.0** remains the latest stable release.

## v0.2.0-rc1

This release candidate adds Jaecoo J5 EV visuals to the Vehicle and Vehicle Condition cards. **v0.1.0 remains the stable release.**

### Added

- Select **Vehicle Appearance → Vehicle Model → Jaecoo J5 EV** independently on each card, or set `vehicle_model: jaecoo_j5_ev`.
- Use home and away artwork by day and night, plus a top-down view with J5 door and window markers for the driveway and studio.
- Choose Original Artwork, White, Silver, Black or Custom on either J5 card. The colours are visual approximations.

### Changed

- Both image cards use a shared vehicle artwork registry. Chery Q EV remains the default. Existing card identifiers, YAML, custom images and Trips behaviour are unchanged.
- The README groups related screenshots for easier comparison.

### Fixed

- Extended J5 paint coverage around the bonnet, roof glass, pillars, wheel arches and rear panels.

### Testing this candidate

In HACS, open **CarLinko Cards → Download** (or **Redownload**), open **Need a different version?** and select **v0.2.0-rc1**. Reload the dashboard. For manual installs, use the attached `ha-carlinko-cards.js` module. Select **v0.1.0** to roll back.

J5 charging reuses the location scene and driving uses the away scene. A stationary J5 with unknown location has a plain header unless a custom image matches. Status still follows sensor data.

## v0.1.0

### Added

- CarLinko Vehicle Card for battery, range, charging, consumption and warnings.
- CarLinko Vehicle Condition Card for top-down tyre and vehicle monitoring.
- CarLinko Trips Card for current and recent trips estimated from Recorder history.
- One dashboard module, native visual editors, optional titles, device discovery and manual sensor overrides.

### Changed

- Aligned card styling and light and dark theme support. The colour wheel now opens directly below Vehicle Colour.
- Preserved the original card and editor identifiers for existing dashboards.

### Fixed

- Saved device selection persists across editor sessions. Automatic sensor assignments are visible and stay separate from manual overrides.
- Repeated bundle loads keep one picker entry per card.

### Removed

- None in this initial collection release.
