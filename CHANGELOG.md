# Changelog

All notable changes to TweakTube are documented in this file.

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
