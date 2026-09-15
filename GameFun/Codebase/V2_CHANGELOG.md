# GameFun V2 Changelog

## Implemented

- Defaulted the Tauri window to true fullscreen with a short startup logo reveal.
- Removed normal-mode desktop titlebar controls.
- Added idempotent SQLite migrations for seconds-based playtime and persistent library/audio preferences.
- Added Windows-aware quoted launch argument parsing.
- Replaced `window.prompt()` game creation with a GameFun modal supporting executable, working directory, arguments, cover, wallpaper and logo selection.
- Expanded editing to update the executable and all independent artwork fields.
- Added library search, Grid/List views, sorting, direction control and persistent view/sort settings.
- Added direct launch actions to library list rows and history entries.
- Added profile image selection and display in the profile and top navigation.
- Added separate background music playback and reliable Stop controls for sound previews.
- Preserved the existing SQLite launcher, history, favorites, controller polling, keyboard navigation, notifications and custom event sounds.

## Windows limitations

- Fullscreen/maximize behavior is controlled by each game; exclusive fullscreen cannot be safely forced for every engine or anti-cheat configuration.
- Launcher-based games may require per-game process metadata to identify and focus their final child window.
- Browser Gamepad API mappings depend on the controller driver. Native rumble and DirectInput normalization are not included yet.

## Validation

- `npm.cmd run build` passes after the V2 frontend changes.
- `cargo check` passes after the database and argument-parser changes.
- Full Tauri installer generation previously succeeded and produces MSI and NSIS bundles under `src-tauri/target/release/bundle`.