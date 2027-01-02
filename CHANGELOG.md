# Changelog

All notable changes to TweakTube are documented in this file.

## [1.3.0] - 2027-01-02

### Added
- **Hide Ask YouTube** setting (`hide-ask-youtube`) under **Top Bar** (default: off), independently removing only the Ask YouTube button from YouTube's search interface while leaving the search input (including its `"Search or ask a question"` placeholder), search icon, clear button, microphone, and normal suggestions intact, with instant reload-free restoration when disabled.

### Changed
- Improved **Immersive Search** compatibility with both YouTube's legacy `ytd-searchbox` and updated `yt-searchbox` (`"Search or ask a question"`) search interfaces, including `<textarea>` support, non-form sibling search submit buttons, guarding against accidental Ask YouTube submission, AI suggestion container suppression while active, live element resolution across dynamic DOM replacement, and SPA navigation focus suppression.
- Updated Firefox Gecko extension ID to `tweaktube-firefox@srikanthj13` and `strict_min_version` to `142.0` while preserving `data_collection_permissions: { "required": ["none"] }`.
- Updated extension version, release archive naming (`v1.3.0`), setting counts (101 UI rules / 103 total settings), and documentation.

## [1.2.2] - 2026-12-29

### Fixed
- Lowered Firefox desktop `browser_specific_settings.gecko.strict_min_version` from `162.0.2` to `140.0` to resolve Mozilla Add-ons (AMO) validation errors while preserving `data_collection_permissions: { "required": ["none"] }` and the existing Gecko extension ID.
- Bumped package and release version to `v1.2.2`.

## [1.2.1] - 2026-12-29

### Changed
- Updated Firefox desktop `browser_specific_settings.gecko.strict_min_version` to `162.0.2` while preserving `data_collection_permissions: { "required": ["none"] }` and the existing Gecko extension ID.
- Updated package and release metadata to `v1.2.1`.

### Fixed
- Fixed browser compatibility issues and minor bug/UI refinements.

## [1.2] - 2026-12-29

### Changed
- Rewrote user-facing labels across all 102 popup controls with a distinctive, clear, friendly TweakTube vocabulary (internal IDs, storage keys, and selectors unchanged).
- Added concise, accessible (`aria-describedby`) one-sentence descriptions beneath every single setting in the popup.
- Refined category names for clarity and consistency (including *Signature Look*, *Across YouTube*, *Top Bar*, *Search Dropdown*, *Account Menu*, *Left Menu*, *Home Feed*, *Search Results*, *Channel Pages*, *Watch Page*, and *Player Extras*).
- Updated dynamic override notes in the popup to match the refreshed labels (*Blank Brand Corner* and *Hide Search Box*).
- Slightly increased setting-row vertical padding for clean spacing across description rows in the monochrome dark popup.
- Updated package and release naming to `v1.2` while keeping valid MV3 manifest version `1.2.0`.

### Added
- Declared `browser_specific_settings.gecko.data_collection_permissions: { "required": ["none"] }` in the Firefox manifest for Mozilla AMO compliance after auditing the extension codebase.

### Fixed
- Verified Chrome and Firefox manifests, popup markup consistency, and archive packaging in automated tests.

## [1.1.0] - 2026-12-29

### Added
- **Immersive Search** toggle under **Header** (default: off), opening YouTube search in a minimal, heavily blurred fullscreen overlay with smooth FLIP open/close animations and a subtle blue outline.
- Conditional magnifying-glass submit button inside Immersive Search that stays hidden when empty, appears with a subtle opacity/scale transition once text is entered, and submits via the same immediate-closing path as `Enter`.
- Dynamic YouTube theme detection for the **Add YouTube Studio** shortcut icon (white in dark theme, black in light theme) using YouTube theme attributes with a computed background-luminance fallback and a lightweight attribute-only `MutationObserver`.

### Fixed
- Native YouTube clear (**X**) button interaction: clears the query before Immersive Search opens empty and focused, while normal search-bar clicks continue preserving existing query text.
- Search submission timing: pressing `Enter` or clicking the search icon immediately runs the smooth closing animation, fades out the background blur, submits the query once, and locks out programmatic focus/navigation events so the overlay never flashes or reopens while YouTube loads results.
- Duplicate listener prevention, `prefers-reduced-motion` support, backdrop-filter fallback, and SPA navigation / `pageshow` cleanup for Immersive Search.

## [1.0.0] - 2026-12-28

### Added
- Initial cross-browser MV3 release for Chrome, Firefox, and Zen Browser.
- 100 modular YouTube UI customisation rules and optional cosmetic **YouTube Premium Logo** topbar branding.
- Monochrome dark popup with persistent `chrome.storage.local` preferences, cross-tab sync, and JSON import/export/reset.
