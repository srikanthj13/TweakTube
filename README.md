<div align="center">

<a href="https://github.com/srikanthj13/TweakTube">
  <img src="./assets/banner.svg" alt="TweakTube — Minimal YouTube UI customisation extension" width="100%" />
</a>

<br /><br />

# TweakTube

**A minimal, powerful YouTube UI customisation extension for Chrome, Firefox and Zen Browser.**

<p>
  <a href="https://github.com/srikanthj13/TweakTube/releases"><img src="https://img.shields.io/badge/Version-v1.0.0-141414?style=for-the-badge&labelColor=090909" alt="Version v1.0.0" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-141414?style=for-the-badge&labelColor=090909" alt="MIT License" /></a>
  <a href="./.github/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/srikanthj13/TweakTube/ci.yml?branch=main&style=for-the-badge&label=CI&labelColor=090909&color=292929" alt="CI Status" /></a>
  <img src="https://img.shields.io/badge/Chrome%20%7C%20Firefox-MV3-141414?style=for-the-badge&labelColor=090909" alt="Chrome and Firefox Manifest V3" />
</p>

<p>
  <a href="#customise-youtube">Features</a> &nbsp;&middot;&nbsp;
  <a href="#installation">Installation</a> &nbsp;&middot;&nbsp;
  <a href="#build-from-source">Build</a> &nbsp;&middot;&nbsp;
  <a href="#license">License</a>
</p>

</div>

<br>

TweakTube gives you clean, toggle-based control over YouTube's interface from a monochrome dark popup, with persistent preferences, JSON import/export, and an optional cosmetic Premium topbar wordmark. TweakTube customises page elements locally and is not a network-level ad blocker—use a dedicated content blocker such as [uBlock Origin](https://ublockorigin.com/) for network ad blocking.

<br>

## Customise YouTube

Toggle 100 individual UI visibility rules and cosmetic topbar branding across Chrome and Firefox Manifest V3, with settings persisted locally and synced across open YouTube tabs.

<br>

## Your YouTube, your way

Organise your feed and watch page with independent toggles across **Branding**, **General**, **Header**, **Search Results**, **Profile Settings**, **Sidebar**, **Home**, **Subscriptions**, **Playlists**, **Search**, **Trending**, **Channel**, **Video Player**, **Comments**, **Recommendations**, and **Downloads**—see [the full rule reference](docs/FEATURES.md) for every setting.

<br>

## Premium branding

Enable **YouTube Premium Logo** to keep YouTube's original red play icon and replace only the desktop topbar wordmark with a theme-aware Premium wordmark. It toggles cleanly without reloading the page, yields automatically if **Hide YouTube Logo** is turned on, and is purely cosmetic—it does not unlock YouTube Premium subscription benefits.

<br>

## Installation

### Chrome / Chromium

Chrome does not install an arbitrary unsigned ZIP directly through **Load unpacked**; unpacked installation is for local use and testing, while normal public distribution requires the Chrome Web Store.

1. Download `tweaktube-chrome-v1.0.0.zip` from [Releases](https://github.com/srikanthj13/TweakTube/releases).
2. Extract it.
3. Open `chrome://extensions`.
4. Enable **Developer mode**.
5. Select **Load unpacked**.
6. Choose the extracted extension folder.

### Firefox

The Firefox package is currently unsigned; temporary installations disappear after restarting the browser, and normal permanent installation requires Mozilla signing (even for unlisted distribution). **Zen Browser** uses the same Firefox build and installation procedure below.

1. Download `tweaktube-firefox-v1.0.0.xpi` from [Releases](https://github.com/srikanthj13/TweakTube/releases) (currently unsigned).
2. For temporary testing, extract it (an `.xpi` is a standard ZIP archive).
3. Open `about:debugging#/runtime/this-firefox`.
4. Choose **This Firefox**.
5. Select **Load Temporary Add-on**.
6. Select `manifest.json` inside the extracted folder.

<br>

## Build from source

Requires Node.js (`20+`) and `zip` with zero npm dependencies.

```sh
git clone https://github.com/srikanthj13/TweakTube.git
cd TweakTube
npm run build
npm test
```

Outputs `tweaktube-chrome-v1.0.0.zip` and `tweaktube-firefox-v1.0.0.xpi` in `dist/` (release tags also publish `SHA256SUMS.txt`).

<br>

## License

Released under the [MIT License](LICENSE), with upstream TubeMod attribution preserved in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md). TweakTube is an independent open-source project and is not affiliated with YouTube or Google LLC.
