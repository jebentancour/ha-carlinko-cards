# Contributing

Community contributions are welcome, including new vehicle support and artwork, improvements to existing scenes, compatibility with other integrations, bug fixes, features, documentation and tests.

1. Discuss significant changes in a [GitHub issue](https://github.com/NeillHerbst/ha-carlinko-cards/issues).
2. Fork the repository.
3. Create a feature branch based on `dev`.
4. Make and test the changes. With Node.js 24, run `npm run build`, `npm run check` and `npm test`. If you edit a card in `src/`, include the regenerated `dist/` bundle.
5. Update the relevant guides and examples.
6. Target `dev` with pull requests, including new features and vehicle support. Do not open pull requests directly against `main`.

Keep existing card configurations compatible, including custom card and editor identifiers, and follow the existing visual design. Avoid unnecessary dependencies. Use synthetic or anonymised vehicle data in screenshots and fixtures. Omit credentials, private history and personal vehicle identifiers.

## Entity discovery

All cards discover entities through [vehicle-discovery.js](src/vehicle-discovery.js). Add new entity names to its roles table. Use `aliases` for names that are safe as an entity ID suffix, and `keys` for names that should match a translation key only.

## Translations

Cards write their text in English and pass it through `localize.translator(hass)`. To add a language, copy the `es` table in [translations.js](src/translations.js) under the new language code and translate the values. Keep placeholders such as `{count}`. When you add or change text in a card or editor, update every table. The tests fail if a card or editor field has no Spanish translation.

## Vehicle artwork

For dedicated support, consider both cards. The Vehicle Card needs suitable side-view scenes and paint masks. The Vehicle Condition Card needs compatible top-down artwork, paint masks, marker positions, and lighting and shadows for its driveway and studio scenes. Keep assets with the cards that use them. Document the provenance and redistribution rights for each asset, and preserve existing licences and author credits.

## Editor and layout checks

Exercise both single-device and multiple-device configurations. Confirm that clearing a manual sensor restores discovery and that reopening the editor preserves the selected device and custom title. Check narrow and wide layouts in both themes. Follow the [browser capture instructions](docs/screenshots/README.md) to update affected screenshots using synthetic readings.

## Releases

Maintainers update the package version and changelog, rebuild and validate, then push the validated commit and matching semantic version tag once redistribution is cleared. Tags such as `v0.2.0-rc1` publish a GitHub pre-release using the matching changelog section. Stable tags create a draft for review. Check the release asset and complete a Marketplace custom repository smoke test before considering catalogue submission.

See the [vehicle pack guide](docs/vehicle-packs.md) for adding model assets, paint masks and fallbacks.
