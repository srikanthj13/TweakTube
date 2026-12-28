# Contributing to TweakTube

Thank you for considering contributing to **TweakTube**.

## Local Setup

1. Clone the repository:

   ```bash
   git clone <repository-url>
   cd TweakTube
   ```

2. Ensure **Node.js** (20+) and `zip` are available. TweakTube has zero runtime or build dependencies, so `npm install` is not required.

3. Build both browser distributions:

   ```bash
   npm run build
   ```

   This generates `dist/chrome/` and `dist/firefox/` along with versioned `.zip` packages in `dist/`.

4. Run syntax checks and automated tests:

   ```bash
   npm test
   ```

5. Load the unpacked extension in your browser for manual testing:
   - **Chrome / Chromium:** `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select `dist/chrome/`.
   - **Firefox / Zen Browser:** `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select `dist/firefox/manifest.json`.

## Reporting Bugs

Before opening an issue, check whether an existing issue already covers the problem. Use the **Bug Report** issue template and include:

- Browser name and version (Chrome, Firefox, Zen Browser).
- TweakTube version.
- Enabled settings (or an exported `tweaktube-settings.json` with personal info removed).
- Exact YouTube page URL type (Home, Watch, Search, Subscriptions, Channel) and console errors if any.

## Submitting Pull Requests

1. Fork the repository and create a topic branch from `main`.
2. Keep changes focused and minimal; avoid introducing external dependencies without clear justification.
3. Preserve cross-browser Manifest V3 compatibility (`build/manifest.chrome.json` and `build/manifest.firefox.json`).
4. Respect YouTube's Trusted Types CSP (never assign untrusted HTML via `innerHTML`).
5. Ensure `npm run build` and `npm test` pass cleanly before opening a PR.
6. Update `README.md` or tests whenever user-facing settings, manifest permissions, or build outputs change.
