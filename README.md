<div align="center">
  <img src="assets/banner.svg" alt="TweakTube banner" width="800" />

  <h1>TweakTube</h1>

  <p>
    <strong>A minimal, powerful YouTube UI customisation extension for Chrome, Firefox and Zen Browser.</strong>
  </p>

  <p>
    <a href="https://github.com/srikanthj13/TweakTube/releases"><img src="https://img.shields.io/badge/version-v1.0.0-141414?style=flat-square&labelColor=090909&color=292929" alt="Version v1.0.0" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-141414?style=flat-square&labelColor=090909&color=292929" alt="MIT License" /></a>
    <a href=".github/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/srikanthj13/TweakTube/ci.yml?branch=main&style=flat-square&label=CI&labelColor=090909&color=292929" alt="CI Status" /></a>
    <img src="https://img.shields.io/badge/browsers-Chrome%20%7C%20Firefox%20%7C%20Zen-141414?style=flat-square&labelColor=090909&color=292929" alt="Supported Browsers: Chrome, Firefox, Zen" />
    <img src="https://img.shields.io/badge/manifest-v3-141414?style=flat-square&labelColor=090909&color=292929" alt="Manifest V3" />
  </p>

  <p>
    <a href="#features">Features</a> &middot;
    <a href="#screenshots">Screenshots</a> &middot;
    <a href="#installation">Installation</a> &middot;
    <a href="#development--building">Building</a> &middot;
    <a href="#contributing">Contributing</a> &middot;
    <a href="#licensing">Licensing</a>
  </p>
</div>

---

**TweakTube** gives you fine-grained control over YouTube's desktop and mobile web interface without bloated frameworks, background telemetry, or visual clutter. Toggle individual feed, sidebar, header, search, comments, and video player elements on or off from a compact monochrome popup, and optionally switch the topbar logo to a cosmetic YouTube Premium wordmark.

> **Not an ad blocker:** TweakTube is a client-side UI customisation tool that hides page elements via DOM/style rules. For network-level ad blocking, use a dedicated content blocker such as [uBlock Origin](https://ublockorigin.com/).

---

## Supported Browsers

| Browser | Distribution Target | Manifest | Background Model | Minimum Version |
| :--- | :--- | :--- | :--- | :--- |
| **Google Chrome** (& Chromium) | `dist/chrome/` | MV3 | `service_worker` | Chromium MV3 |
| **Mozilla Firefox** | `dist/firefox/` | MV3 | `background.scripts` | Firefox `121.0+` |
| **Zen Browser** | `dist/firefox/` | MV3 | `background.scripts` | Firefox `121.0+` engine |

---

## Screenshots

The gallery directory [`assets/screenshots/`](assets/screenshots/README.md) is prepared for genuine browser captures of TweakTube `v1.0.0`. No synthetic mockups or altered screenshots are included.

| View | Planned Asset Path | What It Demonstrates | Status |
| :--- | :--- | :--- | :--- |
| **Popup — Default State** | `assets/screenshots/popup-main.png` | Sticky monochrome header, featured **Branding** toggle, and collapsed feature categories | Pending capture |
| **Popup — General** | `assets/screenshots/popup-general.png` | Expanded **General** section (thumbnails, previews, livestreams, scheduled videos, lowercase titles) | Pending capture |
| **Popup — Header** | `assets/screenshots/popup-header.png` | Expanded **Header** section (logo, search bar, voice search, Create, YouTube Studio button, notifications) | Pending capture |
| **Popup — Search Results** | `assets/screenshots/popup-search-results.png` | Expanded **Search Results** section (search history thumbnail toggle) | Pending capture |
| **Popup — Home** | `assets/screenshots/popup-home.png` | Expanded **Home** section (tabs, sponsored panels, Shorts, Posts, Playables, Mix/Podcasts, watched filters) | Pending capture |
| **Premium Wordmark** | `assets/screenshots/youtube-premium-logo.png` | Desktop YouTube masthead with **YouTube Premium Logo** active (red play icon + theme-aware wordmark) | Pending capture |
| **Customised YouTube** | `assets/screenshots/youtube-customised.png` | Live YouTube page with TweakTube visibility rules applied | Pending capture |

> Once PNG captures are added to `assets/screenshots/`, this table can be swapped directly to embedded `<img>` thumbnails using relative repository paths.

---

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>100 Modular UI Rules</strong><br />
      Independently toggle elements across Home, Header, Sidebar, Search, Subscriptions, Playlists, Trending, Channel, Video Player, Comments, and Recommendations.
    </td>
    <td width="50%" valign="top">
      <strong>Cosmetic Premium Branding</strong><br />
      Keeps YouTube's red play icon and white triangle while replacing the topbar wordmark. Reversible without a reload and automatically overridden if <em>Hide YouTube Logo</em> is enabled.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Persistent &amp; Synced Preferences</strong><br />
      Saved via <code>chrome.storage.local</code>, persisted across restarts, and synced live across open YouTube tabs. Includes JSON <strong>Import</strong>, <strong>Export</strong>, and <strong>Reset</strong>.
    </td>
    <td width="50%" valign="top">
      <strong>Lightweight &amp; CSP-Safe</strong><br />
      Zero runtime dependencies, targeted observers that disconnect when idle, YouTube SPA navigation support (<code>yt-navigate-finish</code> / <code>pageshow</code>), and Trusted Types compliance.
    </td>
  </tr>
</table>

<details>
<summary><strong>Browse all 101 v1.0.0 settings by category</strong></summary>

- **Branding (1):** YouTube Premium Logo (`premium-branding`) — cosmetic topbar wordmark only; yields to `logo`.
- **General (7):** Hide Scheduled Videos, Hide Livestreams, Hide Video Previews (on hover), Hide Video Thumbnails, Blur Video Thumbnails, Set Video Titles to Lowercase, Hide Video Views and Posted Time.
- **Header (6):** Hide YouTube Logo, Hide Search Bar, Hide Microphone Search Icon, Hide Create Icon, Add YouTube Studio Icon, Hide Notifications Icon.
- **Search Results (1):** Hide Search History Thumbnails.
- **Profile Settings (1):** Hide Sign Out Button.
- **Sidebar (24):** Hide Sidebar, Hide Home Page Button, Hide Shorts Button, Hide Subscriptions Panel, Hide Subscriptions Button, Hide Subscribed Channel New Indicator (Blue Dot), Hide YouTube Music Button (Premium), Hide You Panel, Hide You Button, Hide Your Channel Button, Hide History Button, Hide Playlists Button, Hide Your Videos Button, Hide Your Courses Button, Hide Watch Later Button, Hide Liked Videos Button, Hide Downloads Button (Premium), Hide Your Clips Button, Hide Show Fewer Button, Hide Show More Button, Hide Explore Panel, Hide More from YouTube Panel, Hide YouTube Settings, Hide YouTube Footer.
- **Home (14):** Hide Tabs, Hide Sponsored Content (Videos and Panels), Hide All Videos, Hide Members Only Videos, Hide Shorts, Hide Posts, Hide Breaking News, Hide Trending, Hide Playables, Hide Primetime Movies for You, Hide Mix Playlists, Hide Podcasts Playlists, Hide Already Viewed Videos, Hide Partially Viewed Videos.
- **Subscriptions (2):** Hide Most Relevant, Hide Shorts.
- **Playlists (2):** Hide Watch Later Playlist, Hide Liked Videos Playlist.
- **Search (2):** Hide Shorts, Hide 'People Also Search For' Section.
- **Trending (1):** Hide Shorts.
- **Channel (1):** Pause Channel Trailer.
- **Video — Player, Details, Comments &amp; Recommendations (36):**
  - *Player &amp; Endscreen:* Hide Progress Bar Dot, Hide Playback Speed Option, Hide Sleep Timer Option, Hide Suggestion Wall (End of Video).
  - *Actions &amp; Metadata:* Hide Title, Hide Subscribers Count, Hide Subscribe / Subscribed / Join / Likes &amp; Dislikes / Share / Download / Thanks / Clip / Save / Collapsed Actions (`...`) buttons, Hide Show Chat (Live Streams), Hide Description, Hide Views Count, Hide People Mentioned / Chapters / Shorts / Transcription / Channel Links / AI-Generated Summary in Description, Hide Video Live Chat Replay, Hide Categories / Games.
  - *Comments:* Hide Comments, Hide Comments Avatars, Hide Comments Replies.
  - *Recommendations &amp; Modules:* Hide Ads Panel, Hide Offer Module, Hide Suggested Videos Tabs, Hide Suggested Videos, Hide Suggested Videos New Badge, Hide Suggested Videos Shorts.
- **Extra Video Options (2):** Remove Video Progress Bar Gradient, Show Thumbnail Next to Video Player.
- **Downloads (1):** Hide Downloaded Badge in Downloads.

</details>

---

## Installation

> **Important:** The current `v1.0.0` release packages are **unsigned**. Follow the browser-specific instructions below carefully.

### Installation Comparison

| Browser | Method | Persistence | Store Signing Required? |
| :--- | :--- | :--- | :--- |
| **Google Chrome** | `chrome://extensions` → **Load unpacked** (extracted folder) | Persists locally in Developer mode | No for local unpacked; **Yes** (Chrome Web Store) for normal distribution |
| **Mozilla Firefox** | `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** | **Temporary** (cleared on restart) | **Yes** (Mozilla AMO signing) for permanent install |
| **Zen Browser** | `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** | **Temporary** (cleared on restart) | **Yes** (Mozilla AMO signing) for permanent install |

---

### Google Chrome — Unpacked Installation

> Chrome does **not** install an arbitrary unsigned `.zip` directly through **Load unpacked**. You must extract the archive first. Unpacked installation is intended for local use and testing; normal public distribution requires publishing through the Chrome Web Store (or supported enterprise policy mechanisms). The current `.zip` is **not** a signed Chrome Web Store package.

1. Download `tweaktube-chrome-v1.0.0.zip` from [GitHub Releases](https://github.com/srikanthj13/TweakTube/releases) (or run `npm run build` locally).
2. Extract the `.zip` into a permanent folder containing `manifest.json`.
3. Open `chrome://extensions` in Google Chrome.
4. Enable **Developer mode** in the top-right corner.
5. Click **Load unpacked**.
6. Select the extracted folder containing `manifest.json` (or `dist/chrome/`).
7. Optionally click the puzzle-piece icon in the toolbar and pin **TweakTube**.

---

### Mozilla Firefox — Unsigned Installation

> `tweaktube-firefox-v1.0.0.zip` is currently **unsigned**. Standard release builds of Mozilla Firefox enforce extension signing for all permanent installations, even for unlisted add-ons distributed outside the public gallery.

- **Temporary installation (testing):** Loads immediately without signing, and is **automatically removed when Firefox restarts**.
- **Permanent installation (ordinary users):** Requires a `.xpi` cryptographically signed by **Mozilla Add-ons (AMO)** (either **Listed** publicly on AMO or **Unlisted** self-distribution).

#### Temporary Installation Steps

1. Download `tweaktube-firefox-v1.0.0.zip` from [GitHub Releases](https://github.com/srikanthj13/TweakTube/releases) (or run `npm run build` locally).
2. Extract the `.zip` to a local folder.
3. Open `about:debugging#/runtime/this-firefox` in Firefox.
4. Ensure **This Firefox** is selected on the left sidebar.
5. Click **Load Temporary Add-on…**.
6. Select `manifest.json` inside the extracted folder (or `dist/firefox/manifest.json`).

> Do **not** disable browser security preferences to force unsigned add-ons. Reload the temporary add-on after browser restarts, or wait for an AMO-signed release.

#### Submitting to Mozilla Add-ons (AMO) for Signing

When preparing a signed release:

1. Build `dist/tweaktube-firefox-v<version>.zip` with `npm run build` (`manifest.json` is placed at the archive root).
2. Sign in to the [Mozilla Add-ons Developer Hub](https://addons.mozilla.org/developers/).
3. Submit the `.zip` as **Listed** (public AMO listing) or **Unlisted** (AMO signs and returns a downloadable `.xpi` for self-distribution).

---

### Zen Browser

**Zen Browser** is built on Mozilla Firefox's Gecko engine and uses TweakTube's Firefox Manifest V3 build (`dist/firefox/`). Like release Firefox, Zen Browser enforces extension signing for permanent add-on installation (`xpinstall.signatures.required` does not allow permanent unsigned installation in standard release builds).

To load TweakTube for testing in Zen Browser:

1. Extract `tweaktube-firefox-v1.0.0.zip` (or build `dist/firefox/` via `npm run build`).
2. Open `about:debugging#/runtime/this-firefox` in Zen Browser.
3. Click **Load Temporary Add-on…**.
4. Select `manifest.json` inside the extracted folder.

> This installation is **temporary** and will be cleared when Zen Browser closes. Permanent installation without reloading requires an AMO-signed `.xpi`.

---

## Development & Building

TweakTube requires **Node.js** (`20+`) and `zip`. It has zero runtime or build npm dependencies.

```bash
# Clone the repository
git clone https://github.com/srikanthj13/TweakTube.git
cd TweakTube

# Run JavaScript syntax checks
for file in build/build.mjs src/background/*.js src/shared/*.js src/content/*.js src/popup/*.js tests/*.mjs; do
  node --check "$file"
done

# Build Chrome and Firefox MV3 distributions
npm run build

# Run automated tests, manifest checks, and ZIP validation
npm test
```

`npm run build` outputs:

- `dist/chrome/` and `dist/tweaktube-chrome-v<version>.zip`
- `dist/firefox/` and `dist/tweaktube-firefox-v<version>.zip`

---

## Releases

GitHub Releases are automated via [`.github/workflows/release.yml`](.github/workflows/release.yml) whenever a semantic version tag (`v*.*.*`) is pushed:

- `tweaktube-chrome-v<version>.zip`
- `tweaktube-firefox-v<version>.zip`
- `SHA256SUMS.txt`

Verify downloaded archives with:

```bash
sha256sum -c SHA256SUMS.txt      # Linux
shasum -a 256 -c SHA256SUMS.txt  # macOS
```

---

## Known Limitations

- **Desktop topbar branding scope:** Cosmetic Premium wordmark replacement targets desktop YouTube's `ytd-topbar-logo-renderer` (`#logo-icon`) and does not replace mobile `m.youtube.com` logo elements.
- **Unsigned distribution packages:** Both Chrome and Firefox `v1.0.0` packages are currently unsigned and require developer/temporary loading until store/AMO signing is completed.
- **YouTube DOM coupling:** Visibility rules depend on YouTube's frontend element structure and SVG paths, which may require selector maintenance after YouTube UI updates.

---

## Contributing

Contributions are welcome. Please review:

- [CONTRIBUTING.md](CONTRIBUTING.md)
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- [SECURITY.md](SECURITY.md)

---

## Licensing

- TweakTube is licensed under the **MIT License** — see [LICENSE](LICENSE).
- Required third-party copyright and licence notices (including upstream TubeMod MIT attribution to Pedro Gregório) are preserved in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

---

## Unofficial Project Disclaimer

TweakTube is an independent open-source project and is **not** affiliated with, endorsed by, or connected to YouTube or Google LLC. The optional **YouTube Premium Logo** feature is purely cosmetic and does **not** unlock or bypass any YouTube Premium subscription benefits.
