<div align="center">

<a href="https://github.com/srikanthj13/TweakTube">
  <img src="./assets/banner.svg" alt="TweakTube — Minimal YouTube UI customisation extension" width="100%" />
</a>

<br /><br />

# TweakTube

**A minimal, powerful YouTube UI customisation extension for Chrome, Firefox and Zen Browser.**

<p>
  <a href="https://github.com/srikanthj13/TweakTube/releases/tag/v1.2.2"><img src="https://img.shields.io/badge/Version-v1.2.2-141414?style=for-the-badge&labelColor=090909" alt="Version v1.2.2" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-141414?style=for-the-badge&labelColor=090909" alt="MIT License" /></a>
  <a href="./.github/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/srikanthj13/TweakTube/ci.yml?branch=main&style=for-the-badge&label=CI&labelColor=090909&color=292929" alt="CI Status" /></a>
  <img src="https://img.shields.io/badge/Chrome%20%7C%20Firefox-MV3-141414?style=for-the-badge&labelColor=090909" alt="Chrome and Firefox Manifest V3" />
</p>

<p>
  <a href="#customise-youtube">Customise</a> &nbsp;&middot;&nbsp;
  <a href="#premium-branding">Branding</a> &nbsp;&middot;&nbsp;
  <a href="#installation">Install</a> &nbsp;&middot;&nbsp;
  <a href="#build-from-source">Build</a> &nbsp;&middot;&nbsp;
  <a href="#license">License</a>
</p>

</div>

<br>

## TweakTube

TweakTube gives you clean, toggle-based control over YouTube's interface from a compact monochrome dark popup, with persistent preferences, JSON import/export, and an optional cosmetic Premium topbar wordmark. It customises page elements locally rather than blocking network requests—pair it with a dedicated content blocker such as [uBlock Origin](https://ublockorigin.com/) for network ad blocking.

<p align="center">
  <img src="assets/screenshots/popup-main.png" alt="TweakTube v1.2 popup default state" width="380" />
</p>

<br>

## Customise YouTube

Toggle 100 modular UI rules across **Across YouTube** and **Top Bar** controls, with live persistence across open YouTube tabs.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="assets/screenshots/popup-general.png" alt="TweakTube v1.2 popup with Across YouTube settings expanded" width="340" />
    </td>
    <td width="50%" align="center">
      <img src="assets/screenshots/popup-header.png" alt="TweakTube v1.2 popup with Top Bar settings expanded" width="340" />
    </td>
  </tr>
</table>

<br>

## Your YouTube, your way

Fine-tune **Search Dropdown**, **Home Feed**, **Left Menu**, **Subscriptions**, **Playlists**, **Search Results**, **Watch Page**, and **Player Extras**—see the full 102-setting list in [docs/FEATURES.md](docs/FEATURES.md).

<table>
  <tr>
    <td width="50%" align="center">
      <img src="assets/screenshots/popup-search-results.png" alt="TweakTube v1.2 popup with Search Dropdown settings expanded" width="340" />
    </td>
    <td width="50%" align="center">
      <img src="assets/screenshots/popup-home.png" alt="TweakTube v1.2 popup with Home Feed settings expanded" width="340" />
    </td>
  </tr>
</table>

<br>

## Premium branding

**Premium-Style Wordmark** keeps YouTube's red play icon and replaces only the desktop top-bar wordmark with a theme-aware cosmetic wordmark—no reload needed, automatically paused by *Blank Brand Corner*, and without unlocking YouTube Premium benefits.

<p align="center">
  <img src="assets/screenshots/popup-branding-enabled.png" alt="TweakTube v1.2 popup with Premium-Style Wordmark enabled" width="340" />
</p>

![YouTube masthead showing TweakTube cosmetic Premium wordmark](assets/screenshots/youtube-premium-logo.png)

<br>

## See it in action

YouTube dark mode with TweakTube's **Premium** wordmark, voice search hidden, the theme-aware white YouTube Studio shortcut added, and the search Shorts shelf hidden.

![Customised YouTube search results page with TweakTube v1.2 enabled](assets/screenshots/youtube-customised.png)

<br>

## Immersive Search

Enable **Immersive Search** under **Top Bar** (off by default) to open YouTube search in a minimal, focused, heavily blurred fullscreen overlay with a conditional magnifying-glass submit icon that appears once text is entered. Existing query text is preserved on normal clicks, clicking YouTube's native clear (`X`) button clears the query before opening empty, pressing `Enter` or clicking the search icon immediately runs the smooth closing animation without reopening while results load, and `Escape`, backdrop clicks, and SPA navigation clean up reliably. Automatically yields while *Hide Search Box* is enabled.

![YouTube with TweakTube v1.2 Immersive Search overlay active](assets/screenshots/youtube-immersive-search.png)

**New in v1.2:** Distinct TweakTube setting labels and one-sentence descriptions across all 102 controls, clearer category names, Firefox AMO `data_collection_permissions` declaration (`none`), and ongoing polish. See [CHANGELOG.md](CHANGELOG.md) for full release notes.

<br>

## Installation

Download the [`v1.2.2` release](https://github.com/srikanthj13/TweakTube/releases/tag/v1.2.2) packages and verify them with [`SHA256SUMS.txt`](https://github.com/srikanthj13/TweakTube/releases/download/v1.2.2/SHA256SUMS.txt).

### Chrome / Chromium

Download [`tweaktube-chrome-v1.2.2.zip`](https://github.com/srikanthj13/TweakTube/releases/download/v1.2.2/tweaktube-chrome-v1.2.2.zip). Chrome does not install an unsigned ZIP directly through **Load unpacked**; unpacked mode is for local use and testing, while normal public distribution requires the Chrome Web Store.

1. Download `tweaktube-chrome-v1.2.2.zip` from [v1.2.2 Releases](https://github.com/srikanthj13/TweakTube/releases/tag/v1.2.2).
2. Extract it.
3. Open `chrome://extensions`.
4. Enable **Developer mode**.
5. Select **Load unpacked**.
6. Choose the extracted extension folder.

### Firefox

Download [`tweaktube-firefox-v1.2.2.xpi`](https://github.com/srikanthj13/TweakTube/releases/download/v1.2.2/tweaktube-firefox-v1.2.2.xpi) (**unsigned**). Temporary installations disappear after restarting Firefox, and permanent normal installation requires Mozilla signing (even for unlisted distribution). **Zen Browser** uses this same Firefox build and installation procedure.

1. Download `tweaktube-firefox-v1.2.2.xpi` from [v1.2.2 Releases](https://github.com/srikanthj13/TweakTube/releases/tag/v1.2.2).
2. For temporary testing, extract the `.xpi` archive.
3. Open `about:debugging#/runtime/this-firefox`.
4. Choose **This Firefox**.
5. Select **Load Temporary Add-on**.
6. Select `manifest.json` inside the extracted folder.

<br>

## Build from source

```sh
git clone https://github.com/srikanthj13/TweakTube.git
cd TweakTube
npm run build
npm test
```

Outputs `dist/tweaktube-chrome-v1.2.2.zip` and `dist/tweaktube-firefox-v1.2.2.xpi`.

<br>

## License

Released under the [MIT License](LICENSE), with upstream TubeMod attribution preserved in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md). TweakTube is an independent open-source project and is not affiliated with YouTube or Google LLC.
