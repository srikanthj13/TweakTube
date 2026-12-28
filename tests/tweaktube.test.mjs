import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import vm from "node:vm";

const ROOT = resolve(import.meta.dirname, "..");

function createBrowserContext(overrides = {}) {
  const context = {
    globalThis: null,
    URL,
    Set,
    Map,
    WeakSet,
    Boolean,
    Promise,
    Error,
    JSON,
    console,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (cb) => cb(),
    XPathResult: { UNORDERED_NODE_SNAPSHOT_TYPE: 7 },
    ...overrides,
  };
  context.globalThis = context;
  vm.createContext(context);
  return context;
}

function runScript(context, relPath) {
  const src = readFileSync(join(ROOT, relPath), "utf8");
  vm.runInContext(src, context, { filename: relPath });
}

function loadConfig() {
  const ctx = createBrowserContext();
  runScript(ctx, "src/shared/config.js");
  return ctx.TweakTube.config;
}

function createChromeStorageMock(initialData = {}) {
  const store = { ...initialData };
  return {
    store,
    storage: {
      local: {
        get(keys, callback) {
          const out = {};
          const list = Array.isArray(keys) ? keys : [keys];
          for (const k of list) {
            if (Object.prototype.hasOwnProperty.call(store, k)) {
              out[k] = structuredClone(store[k]);
            }
          }
          callback(out);
        },
        set(items, callback) {
          for (const [k, v] of Object.entries(items)) {
            store[k] = structuredClone(v);
          }
          if (callback) callback();
        },
        remove(keys, callback) {
          const list = Array.isArray(keys) ? keys : [keys];
          for (const k of list) {
            delete store[k];
          }
          if (callback) callback();
        },
      },
    },
    runtime: { lastError: null },
  };
}

class FakeElement {
  constructor(tagName, ownerDocument, namespaceURI = null) {
    this.tagName = tagName.toUpperCase();
    this.localName = tagName.toLowerCase();
    this.ownerDocument = ownerDocument;
    this.namespaceURI = namespaceURI;
    this.nodeType = 1;
    this.parentElement = null;
    this.children = [];
    this.attributes = new Map();
    this.style = {
      props: {},
      setProperty: (k, v) => {
        this.style.props[k] = v;
        this.style[k] = v;
      },
    };
  }

  get id() {
    return this.attributes.get("id") || "";
  }
  set id(val) {
    this.attributes.set("id", String(val));
  }

  get className() {
    return this.attributes.get("class") || "";
  }
  set className(val) {
    this.attributes.set("class", String(val));
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }
  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }
  hasAttribute(name) {
    return this.attributes.has(name);
  }
  removeAttribute(name) {
    this.attributes.delete(name);
  }

  appendChild(child) {
    if (child.parentElement) {
      child.remove();
    }
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  append(...nodes) {
    for (const n of nodes) this.appendChild(n);
  }

  prepend(child) {
    if (child.parentElement) child.remove();
    child.parentElement = this;
    this.children.unshift(child);
  }

  insertBefore(newNode, refNode) {
    if (!refNode) return this.appendChild(newNode);
    const idx = this.children.indexOf(refNode);
    if (idx === -1) return this.appendChild(newNode);
    if (newNode.parentElement) newNode.remove();
    newNode.parentElement = this;
    this.children.splice(idx, 0, newNode);
    return newNode;
  }

  after(newNode) {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (newNode.parentElement) newNode.remove();
    newNode.parentElement = this.parentElement;
    this.parentElement.children.splice(idx + 1, 0, newNode);
  }

  remove() {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx !== -1) this.parentElement.children.splice(idx, 1);
    this.parentElement = null;
  }

  cloneNode(deep = false) {
    const copy = new FakeElement(
      this.localName,
      this.ownerDocument,
      this.namespaceURI,
    );
    for (const [k, v] of this.attributes.entries()) {
      copy.attributes.set(k, v);
    }
    if (deep) {
      for (const child of this.children) {
        copy.appendChild(child.cloneNode(true));
      }
    }
    return copy;
  }

  matchesSelectorPart(part) {
    const attrMatch = part.match(/^\[([^=\]]+)="([^"]*)"\]$/);
    if (attrMatch) {
      return this.getAttribute(attrMatch[1]) === attrMatch[2];
    }
    if (part.startsWith("#")) {
      return this.id === part.slice(1);
    }
    return this.localName === part.toLowerCase();
  }

  matchesChain(chain) {
    const parts = chain.trim().split(/\s+/);
    let current = this;
    for (let i = parts.length - 1; i >= 0; i--) {
      if (i === parts.length - 1) {
        if (!current.matchesSelectorPart(parts[i])) return false;
      } else {
        let ancestor = current.parentElement;
        let matched = false;
        while (ancestor) {
          if (ancestor.matchesSelectorPart(parts[i])) {
            current = ancestor;
            matched = true;
            break;
          }
          ancestor = ancestor.parentElement;
        }
        if (!matched) return false;
      }
    }
    return true;
  }

  closest(selectorList) {
    const selectors = selectorList.split(",").map((s) => s.trim());
    let cur = this;
    while (cur) {
      for (const sel of selectors) {
        if (cur.matchesSelectorPart(sel)) return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(selector) {
    const results = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child.matchesChain(selector)) {
          results.push(child);
        }
        walk(child);
      }
    };
    walk(this);
    return results;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

class FakeDocument {
  constructor() {
    this.listeners = new Map();
    this.documentElement = new FakeElement("html", this);
    this.body = new FakeElement("body", this);
    this.documentElement.appendChild(this.body);
  }
  createElement(tag) {
    return new FakeElement(tag, this);
  }
  createElementNS(ns, tag) {
    return new FakeElement(tag, this, ns);
  }
  querySelectorAll(sel) {
    return this.documentElement.querySelectorAll(sel);
  }
  querySelector(sel) {
    return this.documentElement.querySelector(sel);
  }
  getElementById(id) {
    return this.querySelector(`#${id}`);
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  dispatchEvent(event) {
    const list = this.listeners.get(event.type) || [];
    for (const fn of list) fn(event);
  }
}

test("dist/chrome and dist/firefox builds and manifests are valid", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  for (const target of ["chrome", "firefox"]) {
    const distDir = join(ROOT, "dist", target);
    const manifestPath = join(distDir, "manifest.json");
    assert.ok(existsSync(manifestPath), `missing ${manifestPath}`);

    const manifestRaw = readFileSync(manifestPath, "utf8");
    assert.equal(manifestRaw.includes("__VERSION__"), false);
    const manifest = JSON.parse(manifestRaw);

    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.name, "TweakTube");
    assert.equal(manifest.version, pkg.version);
    assert.deepEqual(manifest.permissions, ["tabs", "activeTab", "storage"]);

    if (target === "chrome") {
      assert.ok(manifest.background.service_worker);
      assert.ok(existsSync(join(distDir, manifest.background.service_worker)));
    } else {
      assert.ok(Array.isArray(manifest.background.scripts));
      for (const s of manifest.background.scripts) {
        assert.ok(existsSync(join(distDir, s)));
      }
      assert.ok(manifest.browser_specific_settings.gecko.id);
      assert.equal(
        manifest.browser_specific_settings.gecko.strict_min_version,
        "121.0",
      );
    }

    for (const iconPath of Object.values(manifest.icons)) {
      assert.ok(existsSync(join(distDir, iconPath)), `missing icon ${iconPath}`);
    }
    assert.ok(existsSync(join(distDir, manifest.action.default_popup)));
    for (const cs of manifest.content_scripts) {
      for (const cssFile of cs.css || []) {
        assert.ok(existsSync(join(distDir, cssFile)), `missing css ${cssFile}`);
      }
      for (const jsFile of cs.js || []) {
        assert.ok(existsSync(join(distDir, jsFile)), `missing js ${jsFile}`);
      }
    }

    const popupHtml = readFileSync(join(distDir, "popup/popup.html"), "utf8");
    const errorHtml = readFileSync(join(distDir, "popup/error.html"), "utf8");
    const configJs = readFileSync(join(distDir, "shared/config.js"), "utf8");
    assert.equal(popupHtml.includes("__VERSION__"), false);
    assert.equal(errorHtml.includes("__VERSION__"), false);
    assert.equal(configJs.includes("__VERSION__"), false);
    assert.ok(popupHtml.includes(`v${pkg.version}`));

    const ext = target === "firefox" ? "xpi" : "zip";
    const zipPath = join(
      ROOT,
      "dist",
      `tweaktube-${target}-v${pkg.version}.${ext}`,
    );
    assert.ok(existsSync(zipPath), `missing ${zipPath}`);
    const zipEntries = execFileSync("unzip", ["-Z1", zipPath], {
      encoding: "utf8",
    })
      .trim()
      .split("\n");
    assert.ok(zipEntries.includes("manifest.json"), "manifest.json must be at zip root");
    assert.ok(zipEntries.includes("popup/popup.html"));
    assert.ok(zipEntries.includes("background/background.js"));
    assert.equal(
      zipEntries.some((entry) =>
        /^(tests\/|build\/|\.github\/|assets\/|\.DS_Store)/.test(entry),
      ),
      false,
      `unexpected dev artifact inside ${zipPath}`,
    );

    const zippedManifest = JSON.parse(
      execFileSync("unzip", ["-p", zipPath, "manifest.json"], {
        encoding: "utf8",
      }),
    );
    if (target === "chrome") {
      assert.ok(zippedManifest.background.service_worker);
      assert.equal(zippedManifest.browser_specific_settings, undefined);
    } else {
      assert.ok(Array.isArray(zippedManifest.background.scripts));
      assert.equal(zippedManifest.background.service_worker, undefined);
      assert.equal(zippedManifest.browser_specific_settings.gecko.id, "tweaktube@tweaktube.app");
    }
  }
});

test("all 100 UI rules and branding setting match popup.html with unique IDs", () => {
  const config = loadConfig();
  assert.equal(config.ELEMENT_RULES.length, 100);
  const ruleIds = [...config.ELEMENT_RULES].map((r) => r.id);
  assert.equal(new Set(ruleIds).size, 100);

  const popupHtml = readFileSync(join(ROOT, "src/popup/popup.html"), "utf8");
  const errorHtml = readFileSync(join(ROOT, "src/popup/error.html"), "utf8");

  // Valid root html wrapping head and body
  assert.match(popupHtml, /^<!DOCTYPE html>\s*<html lang="en">\s*<head>/);
  assert.match(errorHtml, /^<!DOCTYPE html>\s*<html lang="en">\s*<head>/);

  // Zero duplicate IDs in popup.html
  const allIds = [...popupHtml.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const seen = new Set();
  const duplicates = [];
  for (const id of allIds) {
    if (seen.has(id)) duplicates.push(id);
    seen.add(id);
  }
  assert.deepEqual(duplicates, [], `Duplicate IDs found: ${duplicates.join(", ")}`);

  // Every config setting ID (100 TubeMod + premium-branding = 101) has a checkbox & label
  const checkboxIds = [
    ...popupHtml.matchAll(/<input\s+type="checkbox"\s+id="([^"]+)"/g),
  ].map((m) => m[1]);
  const labelFors = [
    ...popupHtml.matchAll(/<label\s+class="setting-label"\s+for="([^"]+)"/g),
  ].map((m) => m[1]);

  assert.equal(checkboxIds.length, 101);
  assert.ok(checkboxIds.includes("youtube-music"));
  assert.ok(checkboxIds.includes("premium-branding"));
  assert.deepEqual(new Set(checkboxIds), new Set(config.ALL_SETTING_IDS));
  assert.deepEqual(new Set(labelFors), new Set(config.ALL_SETTING_IDS));

  // No predecessor branding leaks in user-facing popup
  assert.equal(/tubemod/i.test(popupHtml), false);
  assert.equal(/tubemod/i.test(errorHtml), false);
  assert.equal(/fake.?yt|fake.?youtube/i.test(popupHtml), false);
  assert.equal(/pedro/i.test(popupHtml), false);
  assert.equal(/ko-fi/i.test(popupHtml), false);
});

test("storage persistence, legacy array import/migration, validation, and reset", async () => {
  const chromeMock = createChromeStorageMock();
  const ctx = createBrowserContext({ chrome: chromeMock });
  runScript(ctx, "src/shared/config.js");
  runScript(ctx, "src/shared/storage.js");
  const { storage } = ctx.TweakTube;

  // Initial load creates all 101 defaults
  const initial = await storage.loadSettings();
  assert.equal(Object.keys(initial).length, 101);
  assert.equal(initial["premium-branding"], false);
  assert.equal(initial["youtube-music"], false);

  // Persist updates across simulated reload
  await storage.updateSetting("premium-branding", true);
  await storage.updateSetting("home-shorts", true);

  const reloaded = await storage.loadSettings();
  assert.equal(reloaded["premium-branding"], true);
  assert.equal(reloaded["home-shorts"], true);
  assert.equal(reloaded["logo"], false);

  // Export & re-import TweakTube payload
  const exported = await storage.exportSettingsPayload();
  const importedFromTweakTube = storage.parseImportedSettings(
    JSON.stringify(exported),
  );
  assert.equal(importedFromTweakTube["premium-branding"], true);
  assert.equal(importedFromTweakTube["home-shorts"], true);

  // Import legacy TubeMod export JSON
  const legacyExport = JSON.stringify({
    tubemod_version: "1.15.0",
    tubemod_elements: JSON.stringify([
      { id: "video-comments", checked: true },
      { id: "youtube-music", checked: true },
    ]),
  });
  const importedLegacy = storage.parseImportedSettings(legacyExport);
  assert.equal(importedLegacy["video-comments"], true);
  assert.equal(importedLegacy["youtube-music"], true);
  assert.equal(importedLegacy["premium-branding"], false);

  // Invalid imports reject cleanly
  assert.throws(() => storage.parseImportedSettings(""), /empty/i);
  assert.throws(() => storage.parseImportedSettings("{bad json"), /Invalid JSON/i);
  assert.throws(() => storage.parseImportedSettings("{}"), /Unrecognized/i);

  // Reset clears legacy keys and restores all defaults
  chromeMock.store.elements = "stale";
  chromeMock.store.tubemod_elements = "stale";
  const afterReset = await storage.resetSettings();
  assert.equal(afterReset["premium-branding"], false);
  assert.equal(afterReset["home-shorts"], false);
  assert.equal("elements" in chromeMock.store, false);
  assert.equal("tubemod_elements" in chromeMock.store, false);
});

test("Premium branding toggles reversibly and Hide YouTube Logo takes precedence", () => {
  const fakeDoc = new FakeDocument();
  const observers = [];
  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.disconnected = false;
      observers.push(this);
    }
    observe() {
      this.disconnected = false;
    }
    disconnect() {
      this.disconnected = true;
    }
  }

  // Build masthead > ytd-topbar-logo-renderer > #logo-icon
  const masthead = fakeDoc.createElement("ytd-masthead");
  const renderer = fakeDoc.createElement("ytd-topbar-logo-renderer");
  const logoIcon = fakeDoc.createElement("yt-icon");
  logoIcon.id = "logo-icon";
  renderer.appendChild(logoIcon);
  masthead.appendChild(renderer);
  fakeDoc.body.appendChild(masthead);

  const windowListeners = new Map();
  const context = createBrowserContext({
    document: fakeDoc,
    window: {
      location: { href: "https://www.youtube.com/" },
      addEventListener(type, fn) {
        if (!windowListeners.has(type)) windowListeners.set(type, []);
        windowListeners.get(type).push(fn);
      },
    },
    MutationObserver: FakeMutationObserver,
  });

  // Add XPath stub for UICustomizer
  fakeDoc.evaluate = (xpath) => {
    const nodes =
      xpath === "//ytd-topbar-logo-renderer"
        ? fakeDoc.querySelectorAll("ytd-topbar-logo-renderer")
        : [];
    return {
      snapshotLength: nodes.length,
      snapshotItem: (i) => nodes[i],
    };
  };

  runScript(context, "src/shared/config.js");
  runScript(context, "src/shared/storage.js");
  runScript(context, "src/content/premium-branding.js");
  runScript(context, "src/content/ui-customizer.js");

  const branding = context.TweakTube.premiumBranding;
  const customizer = new context.TweakTube.UICustomizer();

  // 1. Enable Premium branding
  branding.setEnabled(true);
  assert.equal(branding.isEnabled(), true);
  assert.equal(logoIcon.getAttribute("data-tweaktube-hidden-logo"), "true");
  assert.ok(logoIcon.parentElement, "original #logo-icon must remain in DOM");
  assert.equal(renderer.querySelectorAll("nice-logo").length, 1);
  const niceLogo = renderer.querySelector("nice-logo");
  assert.equal(niceLogo.id, "tweaktube-premium-logo");

  // Preserve original red play icon (#FF0000) & white triangle + Premium wordmark
  const paths = niceLogo.querySelectorAll("path");
  assert.equal(paths[0].getAttribute("fill"), "#FF0000");
  assert.equal(paths[1].getAttribute("fill"), "white");
  assert.ok(niceLogo.querySelector("#youtube-red-paths"));

  // 2. Repeated sync / SPA navigation must not inject duplicate logos
  branding.sync();
  fakeDoc.dispatchEvent({ type: "yt-navigate-finish" });
  assert.equal(renderer.querySelectorAll("nice-logo").length, 1);

  // 3. Disable Premium branding -> restores original logo without reload
  branding.setEnabled(false);
  assert.equal(branding.isEnabled(), false);
  assert.equal(renderer.querySelectorAll("nice-logo").length, 0);
  assert.equal(logoIcon.getAttribute("data-tweaktube-hidden-logo"), null);

  // 4. Precedence conflict: Hide YouTube Logo overrides Premium branding
  customizer.setSettings({ "premium-branding": true, logo: true });
  branding.setEnabled(true && !true); // controller precedence logic
  assert.equal(renderer.style.display, "none");
  assert.equal(renderer.querySelectorAll("nice-logo").length, 0);
  assert.equal(logoIcon.getAttribute("data-tweaktube-hidden-logo"), null);

  // When Hide YouTube Logo is turned off, Premium branding activates cleanly
  customizer.setRule("logo", false);
  branding.setEnabled(true);
  assert.equal(renderer.style.display, "");
  assert.equal(renderer.querySelectorAll("nice-logo").length, 1);

  // 5. UICustomizer null safety & observer disconnection when all rules disabled
  assert.doesNotThrow(() => customizer.applyRuleSideEffects("channel-trailer", true));
  assert.doesNotThrow(() => customizer.applyRuleSideEffects("studio-button", true));
  customizer.setSettings({});
  assert.equal(customizer.observer, null);
});

test("background script sets per-tab popup reliably for YouTube and non-YouTube URLs", () => {
  const popupCalls = [];
  const listeners = {
    activated: null,
    updated: null,
    installed: null,
    startup: null,
  };
  const tabsMap = new Map([
    [1, { id: 1, url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }],
    [2, { id: 2, url: "https://m.youtube.com/" }],
    [3, { id: 3, url: "https://example.com/" }],
  ]);

  const context = {
    URL,
    chrome: {
      runtime: {
        lastError: null,
        onInstalled: { addListener: (fn) => (listeners.installed = fn) },
        onStartup: { addListener: (fn) => (listeners.startup = fn) },
      },
      action: {
        setPopup({ tabId, popup }, cb) {
          popupCalls.push({ tabId, popup });
          if (cb) cb();
        },
      },
      tabs: {
        query(_q, cb) {
          cb([...tabsMap.values()]);
        },
        get(tabId, cb) {
          cb(tabsMap.get(tabId));
        },
        onActivated: { addListener: (fn) => (listeners.activated = fn) },
        onUpdated: { addListener: (fn) => (listeners.updated = fn) },
      },
    },
  };
  vm.createContext(context);
  const bgSrc = readFileSync(
    join(ROOT, "src/background/background.js"),
    "utf8",
  );
  vm.runInContext(bgSrc, context);

  listeners.activated({ tabId: 1 });
  listeners.activated({ tabId: 2 });
  listeners.activated({ tabId: 3 });
  listeners.updated(3, { url: "https://www.youtube.com/" }, tabsMap.get(3));
  listeners.updated(1, { status: "complete" }, { id: 1, url: "https://news.ycombinator.com/" });

  assert.deepEqual(popupCalls, [
    { tabId: 1, popup: "popup/popup.html" },
    { tabId: 2, popup: "popup/popup.html" },
    { tabId: 3, popup: "popup/error.html" },
    { tabId: 3, popup: "popup/popup.html" },
    { tabId: 1, popup: "popup/error.html" },
  ]);
});

test("TweakTubeController integrates branding precedence, SPA navigation, and storage sync", async () => {
  const fakeDoc = new FakeDocument();
  const masthead = fakeDoc.createElement("ytd-masthead");
  const renderer = fakeDoc.createElement("ytd-topbar-logo-renderer");
  const logoIcon = fakeDoc.createElement("yt-icon");
  logoIcon.id = "logo-icon";
  renderer.appendChild(logoIcon);
  masthead.appendChild(renderer);
  fakeDoc.body.appendChild(masthead);

  fakeDoc.evaluate = (xpath) => {
    const nodes =
      xpath === "//ytd-topbar-logo-renderer"
        ? fakeDoc.querySelectorAll("ytd-topbar-logo-renderer")
        : [];
    return { snapshotLength: nodes.length, snapshotItem: (i) => nodes[i] };
  };

  const chromeMock = createChromeStorageMock({
    tweaktube_version: "1.0.0",
    tweaktube_settings: { "premium-branding": true, logo: false },
  });
  let onMessageCb = null;
  let onChangedCb = null;
  chromeMock.runtime.onMessage = { addListener: (cb) => (onMessageCb = cb) };
  chromeMock.storage.onChanged = { addListener: (cb) => (onChangedCb = cb) };

  const windowListeners = new Map();
  class FakeMutationObserver {
    observe() {}
    disconnect() {}
  }

  const context = createBrowserContext({
    chrome: chromeMock,
    document: fakeDoc,
    window: {
      location: { href: "https://www.youtube.com/watch?v=abc123" },
      addEventListener(type, fn) {
        if (!windowListeners.has(type)) windowListeners.set(type, []);
        windowListeners.get(type).push(fn);
      },
    },
    MutationObserver: FakeMutationObserver,
  });

  runScript(context, "src/shared/config.js");
  runScript(context, "src/shared/storage.js");
  runScript(context, "src/content/premium-branding.js");
  runScript(context, "src/content/ui-customizer.js");
  runScript(context, "src/content/main.js");

  // Wait microtask queue for controller.init()
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(renderer.querySelectorAll("nice-logo").length, 1);
  assert.equal(logoIcon.getAttribute("data-tweaktube-hidden-logo"), "true");

  // Toggle Hide YouTube Logo ON via runtime message -> overrides Premium branding
  onMessageCb({ type: "tweaktube:toggle", id: "logo", checked: true }, null, () => {});
  assert.equal(renderer.style.display, "none");
  assert.equal(renderer.querySelectorAll("nice-logo").length, 0);
  assert.equal(logoIcon.getAttribute("data-tweaktube-hidden-logo"), null);

  // Toggle Hide YouTube Logo OFF via storage.onChanged -> restores Premium branding
  onChangedCb(
    {
      tweaktube_settings: {
        newValue: { "premium-branding": true, logo: false },
      },
    },
    "local",
  );
  assert.equal(renderer.style.display, "");
  assert.equal(renderer.querySelectorAll("nice-logo").length, 1);

  // Simulated SPA navigation & pageshow bfcache restore do not duplicate <nice-logo>
  fakeDoc.dispatchEvent({ type: "yt-navigate-finish" });
  for (const fn of windowListeners.get("pageshow") || []) {
    fn({ persisted: true });
  }
  assert.equal(renderer.querySelectorAll("nice-logo").length, 1);
});

