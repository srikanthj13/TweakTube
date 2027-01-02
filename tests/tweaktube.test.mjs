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

class FakeClassList {
  constructor(element) {
    this.element = element;
  }
  _getSet() {
    const raw = this.element.attributes.get("class") || "";
    return new Set(raw.split(/\s+/).filter(Boolean));
  }
  _saveSet(set) {
    const next = [...set].join(" ");
    if (next) {
      this.element.attributes.set("class", next);
    } else {
      this.element.attributes.delete("class");
    }
  }
  add(...names) {
    const set = this._getSet();
    for (const n of names) if (n) set.add(n);
    this._saveSet(set);
  }
  remove(...names) {
    const set = this._getSet();
    for (const n of names) set.delete(n);
    this._saveSet(set);
  }
  contains(name) {
    return this._getSet().has(name);
  }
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
    this.listeners = new Map();
    this.value = "";
    this._textContent = null;
    this.selectionRange = null;
    this.rect = { left: 400, top: 8, width: 540, height: 40 };
    this.classList = new FakeClassList(this);
    this.style = {
      props: {},
      setProperty: (k, v) => {
        this.style.props[k] = v;
        this.style[k] = v;
      },
      getPropertyValue: (k) => this.style.props[k] || "",
      removeProperty: (k) => {
        delete this.style.props[k];
        delete this.style[k];
      },
    };
  }

  get isConnected() {
    let cur = this;
    while (cur) {
      if (cur === this.ownerDocument.documentElement) return true;
      cur = cur.parentElement;
    }
    return false;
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

  get textContent() {
    if (this._textContent !== null) {
      return this._textContent;
    }
    return this.children.map((c) => c.textContent).join(" ");
  }
  set textContent(val) {
    this._textContent = String(val);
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

  getBoundingClientRect() {
    return this.rect;
  }

  focus() {
    this.ownerDocument.activeElement = this;
    this.ownerDocument.dispatchEvent({ type: "focusin", target: this });
  }

  setSelectionRange(start, end) {
    this.selectionRange = [start, end];
  }

  contains(other) {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  addEventListener(type, fn, capture = false) {
    const key = `${type}:${Boolean(capture)}`;
    if (!this.listeners.has(key)) this.listeners.set(key, []);
    this.listeners.get(key).push(fn);
  }

  removeEventListener(type, fn, capture = false) {
    const key = `${type}:${Boolean(capture)}`;
    const list = this.listeners.get(key);
    if (!list) return;
    const idx = list.indexOf(fn);
    if (idx !== -1) list.splice(idx, 1);
  }

  dispatchEvent(event) {
    const ev = event;
    if (!ev.target) ev.target = this;
    if (typeof ev.preventDefault !== "function") {
      ev.defaultPrevented = false;
      ev.preventDefault = () => {
        ev.defaultPrevented = true;
      };
    }
    if (typeof ev.stopPropagation !== "function") {
      ev.propagationStopped = false;
      ev.stopPropagation = () => {
        ev.propagationStopped = true;
      };
    }
    for (const key of [`${ev.type}:true`, `${ev.type}:false`]) {
      for (const fn of [...(this.listeners.get(key) || [])]) {
        fn(ev);
      }
    }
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
    let remaining = part.trim();
    if (!remaining) return false;
    if (remaining === "*") return true;

    const notMatches = [];
    remaining = remaining.replace(/:not\(([^)]+)\)/g, (_, inner) => {
      notMatches.push(inner.trim());
      return "";
    });

    const attrMatches = [];
    remaining = remaining.replace(
      /\[([^\]=~^$*]+)(?:([*^]?=)"([^"]*)"(?:\s+(i))?)?\]/g,
      (_, name, op, val, flag) => {
        attrMatches.push([name.trim(), op || null, val, flag === "i"]);
        return "";
      },
    );

    const classMatches = [];
    remaining = remaining.replace(/\.([a-zA-Z0-9_-]+)/g, (_, cls) => {
      classMatches.push(cls);
      return "";
    });

    let idMatch = null;
    remaining = remaining.replace(/#([a-zA-Z0-9_-]+)/g, (_, id) => {
      idMatch = id;
      return "";
    });

    if (remaining && remaining !== "*" && this.localName !== remaining.toLowerCase()) {
      return false;
    }
    if (idMatch !== null && this.id !== idMatch) {
      return false;
    }
    for (const cls of classMatches) {
      if (!this.classList.contains(cls)) return false;
    }
    for (const [name, op, val, caseInsensitive] of attrMatches) {
      if (op === null) {
        if (!this.hasAttribute(name)) return false;
        continue;
      }
      const rawActual = this.getAttribute(name);
      if (rawActual === null) return false;
      const actual = caseInsensitive ? rawActual.toLowerCase() : rawActual;
      const expected = caseInsensitive ? val.toLowerCase() : val;
      if (op === "=" && actual !== expected) return false;
      if (op === "*=" && !actual.includes(expected)) return false;
      if (op === "^=" && !actual.startsWith(expected)) return false;
    }
    for (const inner of notMatches) {
      if (this.matches(inner)) return false;
    }
    return true;
  }

  matchesChain(chain) {
    const tokens = [];
    const normalized = chain.trim().replace(/\s*>\s*/g, " > ");
    for (const tok of normalized.split(/\s+/).filter(Boolean)) {
      tokens.push(tok);
    }
    let current = this;
    let i = tokens.length - 1;
    if (i < 0 || !current.matchesSelectorPart(tokens[i])) {
      return false;
    }
    i -= 1;
    while (i >= 0) {
      if (tokens[i] === ">") {
        i -= 1;
        if (i < 0 || !current.parentElement || !current.parentElement.matchesSelectorPart(tokens[i])) {
          return false;
        }
        current = current.parentElement;
      } else {
        let ancestor = current.parentElement;
        let matched = false;
        while (ancestor) {
          if (ancestor.matchesSelectorPart(tokens[i])) {
            current = ancestor;
            matched = true;
            break;
          }
          ancestor = ancestor.parentElement;
        }
        if (!matched) return false;
      }
      i -= 1;
    }
    return true;
  }

  matches(selectorList) {
    return selectorList
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .some((sel) => this.matchesChain(sel));
  }

  closest(selectorList) {
    const selectors = selectorList
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    let cur = this;
    while (cur) {
      for (const sel of selectors) {
        if (cur.matchesChain(sel)) return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(selector) {
    const selectors = selector
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const results = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (selectors.some((sel) => child.matchesChain(sel))) {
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
    this.listenerRegistrationCount = 0;
    this.hidden = false;
    this.activeElement = null;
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
  addEventListener(type, fn, capture = false) {
    const key = `${type}:${Boolean(capture)}`;
    if (!this.listeners.has(key)) this.listeners.set(key, []);
    this.listeners.get(key).push(fn);
    this.listenerRegistrationCount += 1;
  }
  removeEventListener(type, fn, capture = false) {
    const key = `${type}:${Boolean(capture)}`;
    const list = this.listeners.get(key);
    if (!list) return;
    const idx = list.indexOf(fn);
    if (idx !== -1) list.splice(idx, 1);
  }
  countListeners(type, capture = false) {
    const key = `${type}:${Boolean(capture)}`;
    return (this.listeners.get(key) || []).length;
  }
  dispatchEvent(event) {
    const ev = event;
    if (typeof ev.preventDefault !== "function") {
      ev.defaultPrevented = false;
      ev.preventDefault = () => {
        ev.defaultPrevented = true;
      };
    }
    if (typeof ev.stopPropagation !== "function") {
      ev.propagationStopped = false;
      ev.stopPropagation = () => {
        ev.propagationStopped = true;
      };
    }
    for (const key of [`${ev.type}:true`, `${ev.type}:false`]) {
      for (const fn of [...(this.listeners.get(key) || [])]) {
        fn(ev);
      }
    }
  }
}

test("dist/chrome and dist/firefox builds and manifests are valid", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  const releaseVersion = pkg.version;
  assert.equal(pkg.version, "1.3.0");
  assert.equal(releaseVersion, "1.3.0");
  for (const target of ["chrome", "firefox"]) {
    const distDir = join(ROOT, "dist", target);
    const manifestPath = join(distDir, "manifest.json");
    assert.ok(existsSync(manifestPath), `missing ${manifestPath}`);

    const manifestRaw = readFileSync(manifestPath, "utf8");
    assert.equal(manifestRaw.includes("__VERSION__"), false);
    const manifest = JSON.parse(manifestRaw);

    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.name, "TweakTube");
    assert.equal(manifest.version, "1.3.0");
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
        "142.0",
      );
      assert.deepEqual(
        manifest.browser_specific_settings.gecko.data_collection_permissions,
        { required: ["none"] },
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
    assert.ok(popupHtml.includes(`v${releaseVersion}`));
    assert.ok(errorHtml.includes(`v${releaseVersion}`));
    assert.ok(configJs.includes(`"${pkg.version}"`));

    const ext = target === "firefox" ? "xpi" : "zip";
    const zipPath = join(
      ROOT,
      "dist",
      `tweaktube-${target}-v${releaseVersion}.${ext}`,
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
    assert.ok(zipEntries.includes("content/immersive-search.js"));
    assert.ok(zipEntries.includes("styles/immersive-search.css"));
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
      assert.equal(
        zippedManifest.browser_specific_settings.gecko.id,
        "tweaktube-firefox@srikanthj13",
      );
      assert.equal(
        zippedManifest.browser_specific_settings.gecko.strict_min_version,
        "142.0",
      );
      assert.deepEqual(
        zippedManifest.browser_specific_settings.gecko.data_collection_permissions,
        { required: ["none"] },
      );
    }
  }
});

test("all 101 UI rules, branding, and Immersive Search match popup.html with unique IDs", () => {
  const config = loadConfig();
  assert.equal(config.ELEMENT_RULES.length, 101);
  const ruleIds = [...config.ELEMENT_RULES].map((r) => r.id);
  assert.equal(new Set(ruleIds).size, 101);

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

  // Every config setting ID (100 TubeMod + hide-ask-youtube + premium-branding + immersive-search = 103) has a checkbox & label
  const checkboxIds = [
    ...popupHtml.matchAll(/<input\s+type="checkbox"\s+id="([^"]+)"/g),
  ].map((m) => m[1]);
  const labelFors = [
    ...popupHtml.matchAll(/<label\s+class="setting-label"\s+for="([^"]+)"/g),
  ].map((m) => m[1]);

  assert.equal(checkboxIds.length, 103);
  assert.ok(checkboxIds.includes("youtube-music"));
  assert.ok(checkboxIds.includes("premium-branding"));
  assert.ok(checkboxIds.includes("immersive-search"));
  assert.ok(checkboxIds.includes("hide-ask-youtube"));
  assert.deepEqual(new Set(checkboxIds), new Set(config.ALL_SETTING_IDS));
  assert.deepEqual(new Set(labelFors), new Set(config.ALL_SETTING_IDS));

  // Every setting has a non-empty, unique description linked via aria-describedby
  const describedInputs = [
    ...popupHtml.matchAll(
      /<input\s+type="checkbox"\s+id="([^"]+)"\s+name="([^"]+)"\s+aria-describedby="([^"]+)"/g,
    ),
  ];
  assert.equal(describedInputs.length, 103);
  const descMap = new Map(
    [
      ...popupHtml.matchAll(
        /<p\s+class="setting-description"\s+id="([^"]+)">\s*([\s\S]*?)\s*<\/p>/g,
      ),
    ].map((m) => [m[1], m[2].replace(/\s+/g, " ").trim()]),
  );
  const seenDescs = new Set();
  for (const [, id, name, descId] of describedInputs) {
    assert.equal(id, name);
    const desc = descMap.get(descId);
    assert.ok(desc && desc.length > 0, `missing description for ${id}`);
    assert.equal(seenDescs.has(desc), false, `duplicate description for ${id}`);
    seenDescs.add(desc);
  }

  // Immersive Search and Hide Ask YouTube toggles reside in Top Bar with exact labels/descriptions
  const headerSectionMatch = popupHtml.match(
    /<div class="section-body" id="section-header" hidden>([\s\S]*?)<\/div>\s*<\/section>/,
  );
  assert.ok(headerSectionMatch, "Header section must exist");
  assert.ok(headerSectionMatch[1].includes('id="immersive-search"'));
  assert.ok(
    headerSectionMatch[1].includes(
      "Open YouTube search in a focused, blurred fullscreen experience.",
    ),
  );
  assert.ok(headerSectionMatch[1].includes('id="hide-ask-youtube"'));
  assert.ok(headerSectionMatch[1].includes(">Hide Ask YouTube</label>"));
  assert.ok(
    headerSectionMatch[1].includes(
      "Removes the Ask YouTube button from YouTube's search interface while keeping the normal search bar and search functionality intact.",
    ),
  );

  // Immersive Search stylesheet hides both legacy and updated AI suggestion containers while active
  const css = readFileSync(join(ROOT, "src/styles/immersive-search.css"), "utf8");
  assert.ok(css.includes(".ytSearchboxComponentSuggestionsContainer"));
  assert.ok(css.includes(".ytSearchboxComponentAiSuggestionsContainer"));
  assert.ok(css.includes('yt-searchbox [role="listbox"]'));
  assert.ok(css.includes('ytd-searchbox [role="listbox"]'));
  assert.ok(css.includes(".sbdd_a"));
  assert.ok(css.includes("#search-results.ytd-searchbox"));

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

  // Initial load creates all 103 defaults
  const initial = await storage.loadSettings();
  assert.equal(Object.keys(initial).length, 103);
  assert.equal(initial["premium-branding"], false);
  assert.equal(initial["immersive-search"], false);
  assert.equal(initial["hide-ask-youtube"], false);
  assert.equal(initial["youtube-music"], false);

  // Persist updates across simulated reload
  await storage.updateSetting("premium-branding", true);
  await storage.updateSetting("immersive-search", true);
  await storage.updateSetting("hide-ask-youtube", true);
  await storage.updateSetting("home-shorts", true);

  const reloaded = await storage.loadSettings();
  assert.equal(reloaded["premium-branding"], true);
  assert.equal(reloaded["immersive-search"], true);
  assert.equal(reloaded["hide-ask-youtube"], true);
  assert.equal(reloaded["home-shorts"], true);
  assert.equal(reloaded["logo"], false);

  // Export & re-import TweakTube payload
  const exported = await storage.exportSettingsPayload();
  const importedFromTweakTube = storage.parseImportedSettings(
    JSON.stringify(exported),
  );
  assert.equal(importedFromTweakTube["premium-branding"], true);
  assert.equal(importedFromTweakTube["immersive-search"], true);
  assert.equal(importedFromTweakTube["hide-ask-youtube"], true);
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
  assert.equal(afterReset["immersive-search"], false);
  assert.equal(afterReset["hide-ask-youtube"], false);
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

test("TweakTubeController integrates branding precedence, Immersive Search, SPA navigation, and storage sync", async () => {
  const fakeDoc = new FakeDocument();
  const masthead = fakeDoc.createElement("ytd-masthead");
  const renderer = fakeDoc.createElement("ytd-topbar-logo-renderer");
  const logoIcon = fakeDoc.createElement("yt-icon");
  logoIcon.id = "logo-icon";
  renderer.appendChild(logoIcon);
  masthead.appendChild(renderer);

  const searchbox = fakeDoc.createElement("yt-searchbox");
  const searchForm = fakeDoc.createElement("form");
  searchForm.setAttribute("action", "/results");
  const searchInput = fakeDoc.createElement("input");
  searchInput.setAttribute("name", "search_query");
  searchForm.appendChild(searchInput);
  searchbox.appendChild(searchForm);
  masthead.appendChild(searchbox);

  fakeDoc.body.appendChild(masthead);

  fakeDoc.evaluate = (xpath) => {
    let nodes = [];
    if (xpath === "//ytd-topbar-logo-renderer") {
      nodes = fakeDoc.querySelectorAll("ytd-topbar-logo-renderer");
    } else if (xpath === "//ytd-searchbox[@id='search'] | //yt-searchbox") {
      nodes = fakeDoc.querySelectorAll("yt-searchbox");
    }
    return { snapshotLength: nodes.length, snapshotItem: (i) => nodes[i] };
  };

  const chromeMock = createChromeStorageMock({
    tweaktube_version: "1.3.0",
    tweaktube_settings: {
      "premium-branding": true,
      logo: false,
      "immersive-search": true,
      "hide-ask-youtube": false,
      "search-bar": false,
    },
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
      location: { href: "https://www.youtube.com/watch?v=abc123", origin: "https://www.youtube.com" },
      addEventListener(type, fn) {
        if (!windowListeners.has(type)) windowListeners.set(type, []);
        windowListeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        const list = windowListeners.get(type);
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx !== -1) list.splice(idx, 1);
      },
    },
    MutationObserver: FakeMutationObserver,
  });

  runScript(context, "src/shared/config.js");
  runScript(context, "src/shared/storage.js");
  runScript(context, "src/content/premium-branding.js");
  runScript(context, "src/content/immersive-search.js");
  runScript(context, "src/content/ui-customizer.js");
  runScript(context, "src/content/main.js");

  // Wait microtask queue for controller.init()
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(renderer.querySelectorAll("nice-logo").length, 1);
  assert.equal(logoIcon.getAttribute("data-tweaktube-hidden-logo"), "true");
  assert.equal(context.TweakTube.immersiveSearch.isEnabled(), true);

  // Opening search activates Immersive Search overlay
  fakeDoc.dispatchEvent({ type: "click", target: searchInput });
  assert.equal(context.TweakTube.immersiveSearch.isOpen(), true);

  // Hide Search Bar ON overrides Immersive Search and tears down any active overlay
  onMessageCb({ type: "tweaktube:toggle", id: "search-bar", checked: true }, null, () => {});
  assert.equal(searchbox.style.display, "none");
  assert.equal(context.TweakTube.immersiveSearch.isEnabled(), false);
  assert.equal(context.TweakTube.immersiveSearch.isOpen(), false);
  assert.equal(fakeDoc.getElementById("tweaktube-immersive-search"), null);

  // Hide Search Bar OFF re-enables Immersive Search cleanly
  onChangedCb(
    {
      tweaktube_settings: {
        newValue: {
          "premium-branding": true,
          logo: false,
          "immersive-search": true,
          "search-bar": false,
        },
      },
    },
    "local",
  );
  assert.equal(searchbox.style.display, "");
  assert.equal(context.TweakTube.immersiveSearch.isEnabled(), true);

  // Toggle Hide YouTube Logo ON via runtime message -> overrides Premium branding
  onMessageCb({ type: "tweaktube:toggle", id: "logo", checked: true }, null, () => {});
  assert.equal(renderer.style.display, "none");
  assert.equal(renderer.querySelectorAll("nice-logo").length, 0);
  assert.equal(logoIcon.getAttribute("data-tweaktube-hidden-logo"), null);

  // Toggle Hide YouTube Logo OFF via storage.onChanged -> restores Premium branding
  onChangedCb(
    {
      tweaktube_settings: {
        newValue: {
          "premium-branding": true,
          logo: false,
          "immersive-search": true,
          "search-bar": false,
        },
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

test("Immersive Search lifecycle: minimal overlay, preserve text, Enter submit, Escape, backdrop, navigation, duplicate listener prevention", () => {
  const fakeDoc = new FakeDocument();
  const windowListeners = new Map();
  let windowAddCount = 0;
  const submitted = [];
  const navigatedUrls = [];

  const masthead = fakeDoc.createElement("ytd-masthead");
  const searchbox = fakeDoc.createElement("yt-searchbox");
  searchbox.rect = { left: 420, top: 8, width: 520, height: 40 };
  const form = fakeDoc.createElement("form");
  form.setAttribute("action", "/results");
  const submitBtn = fakeDoc.createElement("button");
  submitBtn.setAttribute("type", "submit");
  submitBtn.className = "ytSearchboxComponentSearchButton";
  const input = fakeDoc.createElement("input");
  input.setAttribute("name", "search_query");
  input.setAttribute("type", "text");
  input.value = "ambient music";
  input.form = form;
  form.requestSubmit = (btn) => {
    submitted.push({ value: input.value, btn });
  };
  form.appendChild(input);
  form.appendChild(submitBtn);
  searchbox.appendChild(form);
  masthead.appendChild(searchbox);
  fakeDoc.body.appendChild(masthead);

  const context = createBrowserContext({
    document: fakeDoc,
    window: {
      location: {
        href: "https://www.youtube.com/",
        origin: "https://www.youtube.com",
        assign: (url) => navigatedUrls.push(url),
      },
      matchMedia: () => ({ matches: true }),
      addEventListener(type, fn) {
        if (!windowListeners.has(type)) windowListeners.set(type, []);
        windowListeners.get(type).push(fn);
        windowAddCount += 1;
      },
      removeEventListener(type, fn) {
        const list = windowListeners.get(type);
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx !== -1) list.splice(idx, 1);
      },
    },
  });

  runScript(context, "src/content/immersive-search.js");
  const { immersiveSearch } = context.TweakTube;

  const dispatchWindow = (type, event = { type }) => {
    for (const fn of [...(windowListeners.get(type) || [])]) {
      fn(event);
    }
  };

  // 1. Disabled by default: clicking or focusing does nothing and attaches no listeners
  assert.equal(immersiveSearch.isEnabled(), false);
  assert.equal(fakeDoc.listenerRegistrationCount, 0);
  fakeDoc.dispatchEvent({ type: "click", target: input });
  fakeDoc.dispatchEvent({ type: "focusin", target: input });
  assert.equal(immersiveSearch.isOpen(), false);
  assert.equal(fakeDoc.getElementById("tweaktube-immersive-search"), null);

  // 2. Enable repeatedly: must not attach duplicate document/window listeners
  immersiveSearch.setEnabled(true);
  const docCountAfterEnable = fakeDoc.listenerRegistrationCount;
  const winCountAfterEnable = windowAddCount;
  immersiveSearch.setEnabled(true);
  immersiveSearch.setEnabled(true);
  assert.equal(fakeDoc.listenerRegistrationCount, docCountAfterEnable);
  assert.equal(windowAddCount, winCountAfterEnable);
  assert.equal(fakeDoc.countListeners("click", true), 1);
  assert.equal(fakeDoc.countListeners("focusin", true), 1);

  // 3. Clicking search input opens minimal overlay, preserves existing text, sets focus & FLIP vars
  fakeDoc.dispatchEvent({ type: "click", target: input });
  assert.equal(immersiveSearch.isOpen(), true);
  assert.equal(fakeDoc.documentElement.classList.contains("tt-immersive-search-active"), true);

  const overlay = fakeDoc.getElementById("tweaktube-immersive-search");
  assert.ok(overlay);
  assert.ok(overlay.classList.contains("is-open"));
  const overlayInput = overlay.querySelector("input.tt-is-input");
  const overlayForm = overlay.querySelector("form.tt-is-form");
  const backdrop = overlay.querySelector(".tt-is-backdrop");
  const surface = overlay.querySelector(".tt-is-surface");
  assert.ok(overlayInput);
  assert.ok(overlayForm);
  assert.ok(backdrop);
  assert.ok(surface);
  const overlaySubmitBtn = overlay.querySelector("button.tt-is-submit");
  assert.ok(overlaySubmitBtn);
  assert.equal(overlay.querySelectorAll("button").length, 1);
  assert.equal(overlaySubmitBtn.getAttribute("type"), "submit");
  assert.equal(overlaySubmitBtn.getAttribute("aria-label"), "Search");
  assert.equal(overlay.querySelectorAll("svg").length, 1);
  assert.equal(overlayInput.getAttribute("placeholder"), "Search");
  assert.equal(overlayInput.value, "ambient music");
  assert.equal(overlaySubmitBtn.disabled, false);
  assert.equal(overlaySubmitBtn.classList.contains("is-visible"), true);
  assert.deepEqual(overlayInput.selectionRange, [13, 13]);
  assert.equal(fakeDoc.activeElement, overlayInput);
  assert.ok(surface.style.getPropertyValue("--tt-is-dx"));

  // Typing unrelated shortcut keys stops propagation while active
  const shortcutEvent = { type: "keydown", key: "k", propagationStopped: false, stopPropagation() { this.propagationStopped = true; } };
  overlayInput.dispatchEvent(shortcutEvent);
  assert.equal(shortcutEvent.propagationStopped, true);

  // 4. Escape closes overlay, removes blur, restores focus to original input without re-opening
  const escEvent = { type: "keydown", key: "Escape" };
  overlayInput.dispatchEvent(escEvent);
  assert.equal(immersiveSearch.isOpen(), false);
  assert.equal(fakeDoc.getElementById("tweaktube-immersive-search"), null);
  assert.equal(fakeDoc.documentElement.classList.contains("tt-immersive-search-active"), false);
  assert.equal(fakeDoc.activeElement, input);
  assert.equal(fakeDoc.countListeners("keydown", true), 0);

  // 5. Trailing click on backdrop without pointerdown does not close; real backdrop click closes
  fakeDoc.dispatchEvent({ type: "focusin", target: input });
  assert.equal(immersiveSearch.isOpen(), true);
  const openOverlay = fakeDoc.getElementById("tweaktube-immersive-search");
  const openBackdrop = openOverlay.querySelector(".tt-is-backdrop");
  openBackdrop.dispatchEvent({ type: "click", target: openBackdrop });
  assert.equal(immersiveSearch.isOpen(), true);

  fakeDoc.activeElement = openOverlay.querySelector("input.tt-is-input");
  openBackdrop.dispatchEvent({ type: "pointerdown", target: openBackdrop });
  openBackdrop.dispatchEvent({ type: "click", target: openBackdrop });
  assert.equal(immersiveSearch.isOpen(), false);
  assert.equal(fakeDoc.documentElement.classList.contains("tt-immersive-search-active"), false);
  assert.notEqual(fakeDoc.activeElement, input);

  // 6. Empty / whitespace search submit does not navigate or submit
  fakeDoc.dispatchEvent({ type: "click", target: input });
  const emptyOverlay = fakeDoc.getElementById("tweaktube-immersive-search");
  const emptyInput = emptyOverlay.querySelector("input.tt-is-input");
  emptyInput.value = "   ";
  emptyOverlay.querySelector("form.tt-is-form").dispatchEvent({ type: "submit" });
  assert.equal(submitted.length, 0);
  assert.equal(navigatedUrls.length, 0);
  assert.equal(immersiveSearch.isOpen(), true);

  // 7. Non-empty submit syncs value to original input, closes overlay, and submits natively ONCE
  emptyInput.value = "lofi beats";
  emptyOverlay.querySelector("form.tt-is-form").dispatchEvent({ type: "submit" });
  assert.equal(immersiveSearch.isOpen(), false);
  assert.equal(fakeDoc.getElementById("tweaktube-immersive-search"), null);
  assert.equal(fakeDoc.documentElement.classList.contains("tt-immersive-search-active"), false);
  assert.equal(input.value, "lofi beats");
  assert.equal(submitted.length, 1);
  assert.equal(submitted[0].value, "lofi beats");
  assert.equal(submitted[0].btn, submitBtn);

  // Async focusin emitted while navigating must NOT reopen the overlay
  fakeDoc.dispatchEvent({ type: "yt-navigate-start" });
  fakeDoc.dispatchEvent({ type: "focusin", target: input });
  assert.equal(immersiveSearch.isOpen(), false);
  fakeDoc.dispatchEvent({ type: "yt-navigate-finish" });
  fakeDoc.dispatchEvent({ type: "focusin", target: input });
  assert.equal(immersiveSearch.isOpen(), false);

  // Manual click on input after navigation unlocks and opens cleanly
  fakeDoc.dispatchEvent({ type: "click", target: input });
  assert.equal(immersiveSearch.isOpen(), true);
  fakeDoc.dispatchEvent({ type: "yt-navigate-finish" });
  assert.equal(immersiveSearch.isOpen(), false);
  assert.equal(fakeDoc.documentElement.classList.contains("tt-immersive-search-active"), false);

  fakeDoc.dispatchEvent({ type: "click", target: input });
  assert.equal(immersiveSearch.isOpen(), true);
  dispatchWindow("popstate");
  assert.equal(immersiveSearch.isOpen(), false);
  assert.equal(fakeDoc.getElementById("tweaktube-immersive-search"), null);

  fakeDoc.dispatchEvent({ type: "click", target: input });
  assert.equal(immersiveSearch.isOpen(), true);
  dispatchWindow("pageshow", { type: "pageshow", persisted: true });
  assert.equal(immersiveSearch.isOpen(), false);

  // 9. Disabling cleans up all listeners and restores original YouTube search interaction
  fakeDoc.dispatchEvent({ type: "click", target: input });
  assert.equal(immersiveSearch.isOpen(), true);
  immersiveSearch.setEnabled(false);
  assert.equal(immersiveSearch.isEnabled(), false);
  assert.equal(immersiveSearch.isOpen(), false);
  assert.equal(fakeDoc.countListeners("click", true), 0);
  assert.equal(fakeDoc.countListeners("focusin", true), 0);
  assert.equal(fakeDoc.countListeners("yt-navigate-finish", false), 0);
  assert.equal((windowListeners.get("popstate") || []).length, 0);

  fakeDoc.dispatchEvent({ type: "click", target: input });
  assert.equal(immersiveSearch.isOpen(), false);
});

test("Immersive Search fallback submission navigates to /results when original form is unavailable", () => {
  const fakeDoc = new FakeDocument();
  const navigatedUrls = [];

  const searchbox = fakeDoc.createElement("yt-searchbox");
  const input = fakeDoc.createElement("input");
  input.setAttribute("name", "search_query");
  input.value = "retro synth";
  searchbox.appendChild(input);
  fakeDoc.body.appendChild(searchbox);

  const context = createBrowserContext({
    document: fakeDoc,
    window: {
      location: {
        href: "https://www.youtube.com/",
        origin: "https://www.youtube.com",
        assign: (url) => navigatedUrls.push(url),
      },
      matchMedia: () => ({ matches: true }),
      addEventListener() {},
      removeEventListener() {},
    },
  });

  runScript(context, "src/content/immersive-search.js");
  const { immersiveSearch } = context.TweakTube;
  immersiveSearch.setEnabled(true);
  fakeDoc.dispatchEvent({ type: "click", target: input });
  const overlay = fakeDoc.getElementById("tweaktube-immersive-search");
  overlay.querySelector("form.tt-is-form").dispatchEvent({ type: "submit" });

  assert.equal(immersiveSearch.isOpen(), false);
  assert.deepEqual(navigatedUrls, [
    "https://www.youtube.com/results?search_query=retro%20synth",
  ]);
  immersiveSearch.setEnabled(false);
});

test("Immersive Search Enter starts immediate smooth FLIP close and removes blur before yt-navigate-finish", () => {
  const fakeDoc = new FakeDocument();
  const rafQueue = [];
  const submitted = [];

  const searchbox = fakeDoc.createElement("yt-searchbox");
  searchbox.rect = { left: 470, top: 8, width: 620, height: 40 };
  const form = fakeDoc.createElement("form");
  form.rect = { left: 470, top: 8, width: 620, height: 40 };
  form.setAttribute("action", "/results");
  const input = fakeDoc.createElement("input");
  input.setAttribute("name", "search_query");
  input.form = form;
  form.requestSubmit = () => {
    submitted.push(input.value);
  };
  form.appendChild(input);
  searchbox.appendChild(form);
  fakeDoc.body.appendChild(searchbox);

  const context = createBrowserContext({
    document: fakeDoc,
    requestAnimationFrame: (cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    },
    cancelAnimationFrame: () => {},
    window: {
      location: { href: "https://www.youtube.com/", origin: "https://www.youtube.com" },
      matchMedia: () => ({ matches: false }),
      addEventListener() {},
      removeEventListener() {},
    },
  });

  runScript(context, "src/content/immersive-search.js");
  const { immersiveSearch } = context.TweakTube;
  immersiveSearch.setEnabled(true);

  fakeDoc.dispatchEvent({ type: "click", target: input });
  const overlay = fakeDoc.getElementById("tweaktube-immersive-search");
  const surface = overlay.querySelector(".tt-is-surface");
  const overlayInput = overlay.querySelector("input.tt-is-input");
  const overlayForm = overlay.querySelector("form.tt-is-form");
  surface.offsetWidth = 780;
  surface.offsetHeight = 66;
  surface.offsetLeft = 780;
  surface.offsetTop = 121;
  assert.equal(overlay.classList.contains("is-open"), false);

  // Flush double-rAF to start opening transition
  rafQueue.shift()();
  rafQueue.shift()();
  assert.equal(overlay.classList.contains("is-open"), true);

  // Animated Escape close computes exact untransformed FLIP deltas and cancels cleanly on reopen
  immersiveSearch.close({ restoreFocus: false });
  assert.equal(overlay.classList.contains("is-closing"), true);
  assert.equal(overlay.classList.contains("is-open"), false);
  assert.equal(surface.style.getPropertyValue("--tt-is-dx"), "0px");
  assert.equal(surface.style.getPropertyValue("--tt-is-dy"), "-126px");

  fakeDoc.dispatchEvent({ type: "click", target: input });
  assert.equal(overlay.classList.contains("is-closing"), false);
  assert.equal(overlay.classList.contains("is-open"), true);
  surface.dispatchEvent({ type: "transitionend", target: surface });
  assert.equal(immersiveSearch.isOpen(), true);

  // Submitting via Enter immediately begins closing animation and submits query ONCE
  overlayInput.value = "retro synth";
  overlayForm.dispatchEvent({ type: "submit" });
  overlayForm.dispatchEvent({ type: "submit" }); // double-submit ignored while closing
  assert.equal(immersiveSearch.isClosing(), true);
  assert.equal(overlay.classList.contains("is-closing"), true);
  assert.equal(overlay.classList.contains("is-open"), false);
  assert.deepEqual(submitted, ["retro synth"]);

  // yt-navigate-start while closing must NOT snap-kill the animation or clear submit lock
  fakeDoc.dispatchEvent({ type: "yt-navigate-start" });
  assert.equal(immersiveSearch.isClosing(), true);
  fakeDoc.dispatchEvent({ type: "focusin", target: input });
  assert.equal(immersiveSearch.isClosing(), true);

  // Child transitionend is ignored; surface transitionend removes blur & overlay before yt-navigate-finish
  const childSubmit = overlay.querySelector("button.tt-is-submit");
  surface.dispatchEvent({ type: "transitionend", target: childSubmit });
  assert.equal(immersiveSearch.isOpen(), true);
  surface.dispatchEvent({ type: "transitionend", target: surface });
  assert.equal(immersiveSearch.isOpen(), false);
  assert.equal(immersiveSearch.isClosing(), false);
  assert.equal(fakeDoc.getElementById("tweaktube-immersive-search"), null);
  assert.equal(fakeDoc.documentElement.classList.contains("tt-immersive-search-active"), false);
  assert.equal(input.value, "retro synth");

  // Programmatic focusin while results load AND right after yt-navigate-finish must NOT reopen
  fakeDoc.dispatchEvent({ type: "focusin", target: input });
  assert.equal(immersiveSearch.isOpen(), false);
  fakeDoc.dispatchEvent({ type: "yt-navigate-finish" });
  fakeDoc.dispatchEvent({ type: "focusin", target: input });
  assert.equal(immersiveSearch.isOpen(), false);

  // Pressing "/" after navigation unlocks submit state so future shortcut focus works
  fakeDoc.dispatchEvent({ type: "keydown", key: "/" });
  fakeDoc.dispatchEvent({ type: "focusin", target: input });
  assert.equal(immersiveSearch.isOpen(), true);

  immersiveSearch.setEnabled(false);
});

test("Immersive Search native clear (X) clears query before opening while normal clicks preserve text", async () => {
  const fakeDoc = new FakeDocument();
  let submitCount = 0;

  const searchbox = fakeDoc.createElement("yt-searchbox");
  const form = fakeDoc.createElement("form");
  form.setAttribute("action", "/results");
  form.addEventListener("submit", () => {
    submitCount += 1;
  });

  const input = fakeDoc.createElement("input");
  input.setAttribute("name", "search_query");
  input.setAttribute("type", "text");
  input.form = form;

  const clearBtn = fakeDoc.createElement("button");
  clearBtn.setAttribute("type", "button");
  clearBtn.className = "ytSearchboxComponentClearButton";
  clearBtn.setAttribute("aria-label", "Clear search query");
  // Simulate YouTube focusing input synchronously before clearing value on click
  clearBtn.addEventListener("click", () => {
    input.focus();
    input.value = "";
  });

  form.appendChild(input);
  searchbox.appendChild(form);
  searchbox.appendChild(clearBtn);
  fakeDoc.body.appendChild(searchbox);

  const context = createBrowserContext({
    document: fakeDoc,
    window: {
      location: { href: "https://www.youtube.com/", origin: "https://www.youtube.com" },
      matchMedia: () => ({ matches: true }),
      addEventListener() {},
      removeEventListener() {},
    },
  });

  runScript(context, "src/content/immersive-search.js");
  const { immersiveSearch } = context.TweakTube;
  immersiveSearch.setEnabled(true);
  immersiveSearch.setEnabled(true);
  assert.equal(fakeDoc.countListeners("pointerdown", true), 1);
  assert.equal(fakeDoc.countListeners("mousedown", true), 1);

  // 1. Existing text + normal search field click -> preserves "YouTube Premium"
  input.value = "YouTube Premium";
  fakeDoc.dispatchEvent({ type: "click", target: input });
  assert.equal(immersiveSearch.isOpen(), true);
  assert.equal(
    fakeDoc.getElementById("tweaktube-immersive-search").querySelector("input.tt-is-input").value,
    "YouTube Premium",
  );
  immersiveSearch.close({ immediate: true, restoreFocus: false });

  // 2. Existing text + click native X -> clears query, opens empty & focused, no submit
  input.value = "YouTube Premium";
  fakeDoc.dispatchEvent({ type: "pointerdown", target: clearBtn });
  fakeDoc.dispatchEvent({ type: "mousedown", target: clearBtn });
  // Even if YouTube focuses input BEFORE clearing value during mousedown, stay deferred
  fakeDoc.dispatchEvent({ type: "focusin", target: input });
  assert.equal(immersiveSearch.isOpen(), false);
  // Click completes on X: YouTube clears natively, then Immersive Search opens empty
  fakeDoc.dispatchEvent({ type: "click", target: clearBtn });
  clearBtn.dispatchEvent({ type: "click", target: clearBtn });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(immersiveSearch.isOpen(), true);
  const afterClearInput = fakeDoc
    .getElementById("tweaktube-immersive-search")
    .querySelector("input.tt-is-input");
  assert.equal(input.value, "");
  assert.equal(afterClearInput.value, "");
  assert.equal(fakeDoc.activeElement, afterClearInput);
  assert.equal(submitCount, 0);
  const afterClearSubmitBtn = fakeDoc
    .getElementById("tweaktube-immersive-search")
    .querySelector("button.tt-is-submit");
  assert.equal(afterClearSubmitBtn.disabled, true);
  assert.equal(afterClearSubmitBtn.classList.contains("is-visible"), false);
  immersiveSearch.close({ immediate: true, restoreFocus: false });

  // 3. Empty search field + click -> opens normally with empty focused input & hidden icon
  input.value = "";
  fakeDoc.dispatchEvent({ type: "click", target: input });
  assert.equal(immersiveSearch.isOpen(), true);
  const emptyOpenOverlay = fakeDoc.getElementById("tweaktube-immersive-search");
  const emptyOpenInput = emptyOpenOverlay.querySelector("input.tt-is-input");
  const emptyOpenSubmit = emptyOpenOverlay.querySelector("button.tt-is-submit");
  assert.equal(emptyOpenInput.value, "");
  assert.equal(fakeDoc.activeElement, emptyOpenInput);
  assert.equal(emptyOpenSubmit.disabled, true);
  assert.equal(emptyOpenSubmit.classList.contains("is-visible"), false);

  immersiveSearch.setEnabled(false);
  assert.equal(fakeDoc.countListeners("pointerdown", true), 0);
  assert.equal(fakeDoc.countListeners("mousedown", true), 0);
});

test("Immersive Search dynamic search icon toggles with input and submits once", () => {
  const fakeDoc = new FakeDocument();
  const submitted = [];

  const searchbox = fakeDoc.createElement("yt-searchbox");
  const form = fakeDoc.createElement("form");
  form.setAttribute("action", "/results");
  const input = fakeDoc.createElement("input");
  input.setAttribute("name", "search_query");
  input.form = form;
  form.requestSubmit = () => {
    submitted.push(input.value);
  };
  form.appendChild(input);
  searchbox.appendChild(form);
  fakeDoc.body.appendChild(searchbox);

  const context = createBrowserContext({
    document: fakeDoc,
    window: {
      location: { href: "https://www.youtube.com/", origin: "https://www.youtube.com" },
      matchMedia: () => ({ matches: true }),
      addEventListener() {},
      removeEventListener() {},
    },
  });

  runScript(context, "src/content/immersive-search.js");
  const { immersiveSearch } = context.TweakTube;
  immersiveSearch.setEnabled(true);

  fakeDoc.dispatchEvent({ type: "click", target: input });
  const overlay = fakeDoc.getElementById("tweaktube-immersive-search");
  const overlayInput = overlay.querySelector("input.tt-is-input");
  const overlayForm = overlay.querySelector("form.tt-is-form");
  const submitBtn = overlay.querySelector("button.tt-is-submit");

  // Hidden when empty
  assert.equal(submitBtn.disabled, true);
  assert.equal(submitBtn.getAttribute("aria-hidden"), "true");
  assert.equal(submitBtn.getAttribute("tabindex"), "-1");
  assert.equal(submitBtn.classList.contains("is-visible"), false);

  // Appears as soon as 1 character is entered
  overlayInput.value = "a";
  overlayInput.dispatchEvent({ type: "input", target: overlayInput });
  assert.equal(submitBtn.disabled, false);
  assert.equal(submitBtn.getAttribute("aria-hidden"), null);
  assert.equal(submitBtn.getAttribute("tabindex"), "0");
  assert.equal(submitBtn.classList.contains("is-visible"), true);

  // Remains visible for a full query
  overlayInput.value = "ambient piano";
  overlayInput.dispatchEvent({ type: "input", target: overlayInput });
  assert.equal(submitBtn.classList.contains("is-visible"), true);

  // Disappears again when cleared
  overlayInput.value = "";
  overlayInput.dispatchEvent({ type: "input", target: overlayInput });
  assert.equal(submitBtn.disabled, true);
  assert.equal(submitBtn.classList.contains("is-visible"), false);

  // Clicking submit button submits once and closes immediately without reopening
  overlayInput.value = "synthwave mix";
  overlayInput.dispatchEvent({ type: "input", target: overlayInput });
  overlayForm.dispatchEvent({ type: "submit", target: overlayForm });
  overlayForm.dispatchEvent({ type: "submit", target: overlayForm });
  assert.equal(immersiveSearch.isOpen(), false);
  assert.deepEqual(submitted, ["synthwave mix"]);
  fakeDoc.dispatchEvent({ type: "yt-navigate-start" });
  fakeDoc.dispatchEvent({ type: "focusin", target: input });
  fakeDoc.dispatchEvent({ type: "yt-navigate-finish" });
  fakeDoc.dispatchEvent({ type: "focusin", target: input });
  assert.equal(immersiveSearch.isOpen(), false);

  // Manual click reopens normally
  fakeDoc.dispatchEvent({ type: "click", target: input });
  assert.equal(immersiveSearch.isOpen(), true);
  immersiveSearch.setEnabled(false);
});

test("YouTube Studio icon adapts dynamically to YouTube dark/light themes and SPA navigation", () => {
  const fakeDoc = new FakeDocument();
  const themeObservers = [];
  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      this.disconnected = false;
      themeObservers.push(this);
    }
    observe(target, options) {
      this.disconnected = false;
      this.targets.push({ target, options });
    }
    disconnect() {
      this.disconnected = true;
    }
  }

  const app = fakeDoc.createElement("ytd-app");
  const masthead = fakeDoc.createElement("ytd-masthead");
  const buttons = fakeDoc.createElement("div");
  buttons.id = "buttons";
  const placeholderBtn = fakeDoc.createElement("div");
  buttons.appendChild(placeholderBtn);
  masthead.appendChild(buttons);
  app.appendChild(masthead);
  fakeDoc.body.appendChild(app);

  // Start in YouTube dark theme
  fakeDoc.documentElement.setAttribute("dark", "");

  const context = createBrowserContext({
    document: fakeDoc,
    window: {
      location: { href: "https://www.youtube.com/" },
      getComputedStyle: () => ({ backgroundColor: "rgb(255, 255, 255)" }),
    },
    MutationObserver: FakeMutationObserver,
  });

  runScript(context, "src/shared/config.js");
  runScript(context, "src/content/ui-customizer.js");
  const customizer = new context.TweakTube.UICustomizer();

  // 1. Dark theme -> white icon (#ffffff)
  customizer.syncStudioButton(true);
  const studioAnchor = fakeDoc.getElementById("studio-button-tweaktube");
  assert.ok(studioAnchor);
  const studioSvg = studioAnchor.querySelector("svg");
  const studioPath = studioAnchor.querySelector("path");
  const studioBtn = studioAnchor.querySelector("button");
  assert.equal(studioAnchor.style.color, "#ffffff");
  assert.equal(studioBtn.style.color, "#ffffff");
  assert.equal(studioSvg.getAttribute("fill"), "#ffffff");
  assert.equal(studioPath.getAttribute("fill"), "#ffffff");

  // 2. Theme switches dynamically to light mode without reload -> black icon (#000000)
  fakeDoc.documentElement.removeAttribute("dark");
  assert.ok(themeObservers.length >= 1);
  assert.ok(themeObservers[0].targets.every((t) => t.options.attributes === true && !t.options.subtree));
  themeObservers[0].cb([]);
  assert.equal(studioAnchor.style.color, "#000000");
  assert.equal(studioBtn.style.color, "#000000");
  assert.equal(studioSvg.getAttribute("fill"), "#000000");
  assert.equal(studioPath.getAttribute("fill"), "#000000");

  // 3. Switch back to dark via ytd-masthead dark attribute + SPA navigation sync -> white
  masthead.setAttribute("dark", "");
  customizer.syncStudioButton(true);
  assert.equal(studioAnchor.style.color, "#ffffff");
  assert.equal(studioSvg.getAttribute("fill"), "#ffffff");

  // 4. Computed background luminance fallback when no theme attributes exist
  masthead.removeAttribute("dark");
  context.window.getComputedStyle = () => ({ backgroundColor: "rgb(15, 15, 15)" });
  themeObservers[0].cb([]);
  assert.equal(studioSvg.getAttribute("fill"), "#ffffff");

  context.window.getComputedStyle = () => ({ backgroundColor: "rgb(255, 255, 255)" });
  themeObservers[0].cb([]);
  assert.equal(studioSvg.getAttribute("fill"), "#000000");

  // 5. Disable removes shortcut and disconnects theme observer
  customizer.syncStudioButton(false);
  assert.equal(fakeDoc.getElementById("studio-button-tweaktube"), null);
  assert.equal(themeObservers[0].disconnected, true);
});

test("Immersive Search works with legacy ytd-searchbox interface", async () => {
  const fakeDoc = new FakeDocument();
  const submitted = [];

  const searchbox = fakeDoc.createElement("ytd-searchbox");
  searchbox.id = "search";
  searchbox.rect = { left: 360, top: 8, width: 560, height: 40 };
  const form = fakeDoc.createElement("form");
  form.id = "search-form";
  form.setAttribute("action", "/results");

  const input = fakeDoc.createElement("input");
  input.id = "search";
  input.setAttribute("name", "search_query");
  input.setAttribute("type", "text");
  input.setAttribute("placeholder", "Search");
  input.value = "legacy query";
  input.form = form;

  const clearWrap = fakeDoc.createElement("div");
  clearWrap.id = "search-clear-button";
  const clearBtn = fakeDoc.createElement("button");
  clearBtn.setAttribute("type", "button");
  clearBtn.setAttribute("aria-label", "Clear search query");
  clearBtn.addEventListener("click", () => {
    input.value = "";
  });
  clearWrap.appendChild(clearBtn);

  const searchIconBtn = fakeDoc.createElement("button");
  searchIconBtn.id = "search-icon-legacy";
  searchIconBtn.setAttribute("type", "submit");
  searchIconBtn.setAttribute("aria-label", "Search");

  form.requestSubmit = (btn) => submitted.push({ value: input.value, btn });
  form.appendChild(input);
  form.appendChild(clearWrap);
  form.appendChild(searchIconBtn);
  searchbox.appendChild(form);
  fakeDoc.body.appendChild(searchbox);

  const context = createBrowserContext({
    document: fakeDoc,
    window: {
      location: { href: "https://www.youtube.com/", origin: "https://www.youtube.com" },
      matchMedia: () => ({ matches: true }),
      addEventListener() {},
      removeEventListener() {},
    },
  });

  runScript(context, "src/content/immersive-search.js");
  const { immersiveSearch } = context.TweakTube;
  immersiveSearch.setEnabled(true);

  // Opens and preserves existing query
  fakeDoc.dispatchEvent({ type: "click", target: input });
  assert.equal(immersiveSearch.isOpen(), true);
  let overlay = fakeDoc.getElementById("tweaktube-immersive-search");
  assert.equal(overlay.querySelector("input.tt-is-input").value, "legacy query");

  // Enter submits through legacy #search-icon-legacy
  overlay.querySelector("form.tt-is-form").dispatchEvent({ type: "submit" });
  assert.equal(immersiveSearch.isOpen(), false);
  assert.equal(submitted.length, 1);
  assert.equal(submitted[0].value, "legacy query");
  assert.equal(submitted[0].btn, searchIconBtn);

  // Native clear-X clears query and opens empty
  input.value = "old text";
  fakeDoc.dispatchEvent({ type: "pointerdown", target: clearBtn });
  fakeDoc.dispatchEvent({ type: "click", target: clearBtn });
  clearBtn.dispatchEvent({ type: "click", target: clearBtn });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(immersiveSearch.isOpen(), true);
  overlay = fakeDoc.getElementById("tweaktube-immersive-search");
  assert.equal(input.value, "");
  assert.equal(overlay.querySelector("input.tt-is-input").value, "");

  // Clicking outside backdrop closes
  const backdrop = overlay.querySelector(".tt-is-backdrop");
  backdrop.dispatchEvent({ type: "pointerdown", target: backdrop });
  backdrop.dispatchEvent({ type: "click", target: backdrop });
  assert.equal(immersiveSearch.isOpen(), false);

  immersiveSearch.setEnabled(false);
});

test("Immersive Search works with new YouTube 'Search or ask a question' interface, sibling submit button, textarea, and Ask guard", async () => {
  const fakeDoc = new FakeDocument();
  const submitted = [];
  const navigatedUrls = [];

  const masthead = fakeDoc.createElement("ytd-masthead");
  const center = fakeDoc.createElement("div");
  center.id = "center";

  // New yt-searchbox with zero rect on host (falls back to .ytSearchboxComponentInputBox rect)
  const searchbox = fakeDoc.createElement("yt-searchbox");
  searchbox.rect = { left: 0, top: 0, width: 0, height: 0 };

  const inputBox = fakeDoc.createElement("div");
  inputBox.className = "ytSearchboxComponentInputBox";
  inputBox.rect = { left: 380, top: 10, width: 580, height: 42 };

  const form = fakeDoc.createElement("form");
  form.className = "ytSearchboxComponentSearchForm";
  form.setAttribute("action", "/results");

  const input = fakeDoc.createElement("input");
  input.className = "ytSearchboxComponentInput";
  input.setAttribute("name", "search_query");
  input.setAttribute("type", "text");
  input.setAttribute("placeholder", "Search or ask a question");
  input.setAttribute("aria-label", "Search or ask a question");
  input.value = "new ui query";
  input.form = form;

  const askInBox = fakeDoc.createElement("button");
  askInBox.setAttribute("type", "button");
  askInBox.setAttribute("client-ve-type", "99999");
  askInBox.setAttribute("aria-label", "Ask YouTube");
  askInBox.textContent = "Ask YouTube";
  const askIcon = fakeDoc.createElement("span");
  askInBox.appendChild(askIcon);

  const clearWrap = fakeDoc.createElement("div");
  clearWrap.className = "ytSearchboxComponentClearButtonWrapper";
  const clearBtn = fakeDoc.createElement("button");
  clearBtn.setAttribute("type", "button");
  clearBtn.className = "ytSearchboxComponentClearButton";
  clearBtn.setAttribute("aria-label", "Clear search query");
  clearBtn.addEventListener("click", () => {
    input.value = "";
  });
  clearWrap.appendChild(clearBtn);

  // Sibling search submit button OUTSIDE <form> (type="button")
  const searchBtn = fakeDoc.createElement("button");
  searchBtn.setAttribute("type", "button");
  searchBtn.className = "ytSearchboxComponentSearchButton";
  searchBtn.setAttribute("aria-label", "Search");
  searchBtn.click = () => submitted.push({ via: "search-button-click", value: input.value });

  const aiSuggestions = fakeDoc.createElement("div");
  aiSuggestions.className = "ytSearchboxComponentAiSuggestionsContainer";

  form.appendChild(input);
  inputBox.appendChild(form);
  inputBox.appendChild(askInBox);
  inputBox.appendChild(clearWrap);
  searchbox.appendChild(inputBox);
  searchbox.appendChild(searchBtn);
  searchbox.appendChild(aiSuggestions);
  center.appendChild(searchbox);
  masthead.appendChild(center);
  fakeDoc.body.appendChild(masthead);

  const context = createBrowserContext({
    document: fakeDoc,
    window: {
      location: {
        href: "https://www.youtube.com/",
        origin: "https://www.youtube.com",
        assign: (url) => navigatedUrls.push(url),
      },
      matchMedia: () => ({ matches: true }),
      addEventListener() {},
      removeEventListener() {},
    },
  });

  runScript(context, "src/content/immersive-search.js");
  const { immersiveSearch } = context.TweakTube;
  immersiveSearch.setEnabled(true);

  // Clicking Ask YouTube (or its icon child) must NOT open Immersive Search even if focusin fires
  fakeDoc.dispatchEvent({ type: "pointerdown", target: askIcon });
  fakeDoc.dispatchEvent({ type: "click", target: askIcon });
  fakeDoc.dispatchEvent({ type: "focusin", target: input });
  assert.equal(immersiveSearch.isOpen(), false);

  // Clicking non-interactive padding inside .ytSearchboxComponentInputBox opens Immersive Search
  fakeDoc.dispatchEvent({ type: "click", target: inputBox });
  assert.equal(immersiveSearch.isOpen(), true);
  let overlay = fakeDoc.getElementById("tweaktube-immersive-search");
  assert.equal(overlay.querySelector("input.tt-is-input").value, "new ui query");
  assert.equal(input.getAttribute("placeholder"), "Search or ask a question");
  assert.ok(overlay.querySelector(".tt-is-surface").style.getPropertyValue("--tt-is-dx"));

  // Submitting clicks the sibling search button outside <form> once
  overlay.querySelector("form.tt-is-form").dispatchEvent({ type: "submit" });
  assert.equal(immersiveSearch.isOpen(), false);
  assert.deepEqual(submitted, [{ via: "search-button-click", value: "new ui query" }]);

  // Placeholder remains unchanged
  assert.equal(input.getAttribute("placeholder"), "Search or ask a question");

  // Guard: if a form contains ONLY an Ask YouTube type="submit" button, never submit it!
  searchBtn.remove();
  let askSubmitted = 0;
  const unsafeAskSubmit = fakeDoc.createElement("button");
  unsafeAskSubmit.setAttribute("type", "submit");
  unsafeAskSubmit.setAttribute("aria-label", "Ask YouTube");
  unsafeAskSubmit.click = () => {
    askSubmitted += 1;
  };
  form.requestSubmit = () => {
    askSubmitted += 1;
  };
  form.appendChild(unsafeAskSubmit);
  fakeDoc.dispatchEvent({ type: "click", target: input });
  overlay = fakeDoc.getElementById("tweaktube-immersive-search");
  overlay.querySelector("input.tt-is-input").value = "safe query";
  overlay.querySelector("form.tt-is-form").dispatchEvent({ type: "submit" });
  assert.equal(askSubmitted, 0);
  assert.deepEqual(navigatedUrls, [
    "https://www.youtube.com/results?search_query=safe%20query",
  ]);

  // Textarea search input variant works cleanly
  const textArea = fakeDoc.createElement("textarea");
  textArea.className = "ytSearchboxComponentInput";
  textArea.setAttribute("name", "search_query");
  textArea.setAttribute("placeholder", "Search or ask a question");
  textArea.value = "multiline query";
  form.appendChild(textArea);
  input.remove();
  unsafeAskSubmit.remove();
  fakeDoc.dispatchEvent({ type: "click", target: textArea });
  assert.equal(immersiveSearch.isOpen(), true);
  overlay = fakeDoc.getElementById("tweaktube-immersive-search");
  assert.equal(overlay.querySelector("input.tt-is-input").value, "multiline query");
  overlay.querySelector("input.tt-is-input").value = "updated textarea";
  overlay.querySelector("input.tt-is-input").dispatchEvent({ type: "keydown", key: "Escape" });
  assert.equal(textArea.value, "updated textarea");

  immersiveSearch.setEnabled(false);
});

test("Immersive Search suppresses SPA navigation reopen and handles dynamic DOM replacement", async () => {
  const fakeDoc = new FakeDocument();
  const submitted = [];

  function mountSearchbox(initialValue, label) {
    const sb = fakeDoc.createElement("yt-searchbox");
    const box = fakeDoc.createElement("div");
    box.className = "ytSearchboxComponentInputBox";
    const frm = fakeDoc.createElement("form");
    frm.setAttribute("action", "/results");
    const inp = fakeDoc.createElement("input");
    inp.className = "ytSearchboxComponentInput";
    inp.setAttribute("name", "search_query");
    inp.setAttribute("placeholder", "Search or ask a question");
    inp.value = initialValue;
    inp.form = frm;
    const btn = fakeDoc.createElement("button");
    btn.setAttribute("type", "button");
    btn.className = "ytSearchboxComponentSearchButton";
    btn.setAttribute("aria-label", "Search");
    btn.click = () => submitted.push({ label, value: inp.value });
    frm.appendChild(inp);
    box.appendChild(frm);
    sb.appendChild(box);
    sb.appendChild(btn);
    fakeDoc.body.appendChild(sb);
    return { sb, inp, btn };
  }

  let current = mountSearchbox("initial", "v1");

  const context = createBrowserContext({
    document: fakeDoc,
    window: {
      location: { href: "https://www.youtube.com/", origin: "https://www.youtube.com" },
      matchMedia: () => ({ matches: true }),
      addEventListener() {},
      removeEventListener() {},
    },
  });

  runScript(context, "src/content/immersive-search.js");
  const { immersiveSearch } = context.TweakTube;
  immersiveSearch.setEnabled(true);

  // 1. Non-search SPA navigation must not reopen on programmatic focusin
  fakeDoc.dispatchEvent({ type: "yt-navigate-start" });
  fakeDoc.dispatchEvent({ type: "focusin", target: current.inp });
  assert.equal(immersiveSearch.isOpen(), false);
  fakeDoc.dispatchEvent({ type: "yt-navigate-finish" });
  fakeDoc.dispatchEvent({ type: "focusin", target: current.inp });
  assert.equal(immersiveSearch.isOpen(), false);

  // Intentional click immediately unlocks and opens
  fakeDoc.dispatchEvent({ type: "click", target: current.inp });
  assert.equal(immersiveSearch.isOpen(), true);

  // 2. Dynamic DOM replacement while overlay is open -> submit uses NEW live input & button
  const overlay = fakeDoc.getElementById("tweaktube-immersive-search");
  overlay.querySelector("input.tt-is-input").value = "replaced dom search";
  current.sb.remove();
  current = mountSearchbox("", "v2");
  overlay.querySelector("form.tt-is-form").dispatchEvent({ type: "submit" });
  assert.equal(immersiveSearch.isOpen(), false);
  assert.equal(current.inp.value, "replaced dom search");
  assert.deepEqual(submitted, [{ label: "v2", value: "replaced dom search" }]);

  // 3. Dynamic DOM replacement while open -> Escape restores focus & draft to NEW live input
  fakeDoc.dispatchEvent({ type: "click", target: current.inp });
  const overlay2 = fakeDoc.getElementById("tweaktube-immersive-search");
  overlay2.querySelector("input.tt-is-input").value = "draft after swap";
  current.sb.remove();
  current = mountSearchbox("", "v3");
  overlay2.querySelector("input.tt-is-input").dispatchEvent({ type: "keydown", key: "Escape" });
  assert.equal(immersiveSearch.isOpen(), false);
  assert.equal(current.inp.value, "draft after swap");
  assert.equal(fakeDoc.activeElement, current.inp);

  immersiveSearch.setEnabled(false);
});

test("Hide Ask YouTube hides only Ask YouTube buttons, preserves normal controls, handles dynamic replacement, and restores live", () => {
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

  const masthead = fakeDoc.createElement("ytd-masthead");
  const center = fakeDoc.createElement("div");
  center.id = "center";

  const searchbox = fakeDoc.createElement("yt-searchbox");
  const inputBox = fakeDoc.createElement("div");
  inputBox.className = "ytSearchboxComponentInputBox";

  const form = fakeDoc.createElement("form");
  form.setAttribute("action", "/results");
  const input = fakeDoc.createElement("input");
  input.className = "ytSearchboxComponentInput";
  input.setAttribute("name", "search_query");
  input.setAttribute("placeholder", "Search or ask a question");
  form.appendChild(input);

  // Variant 1: wrapper + aria-label Ask YouTube inside inputBox with pre-existing inline display
  const askWrapper = fakeDoc.createElement("yt-button-view-model");
  askWrapper.style.display = "inline-flex";
  const askBtn1 = fakeDoc.createElement("button");
  askBtn1.setAttribute("aria-label", "Ask YouTube");
  askBtn1.textContent = "Ask YouTube";
  askWrapper.appendChild(askBtn1);

  // Variant 2: direct child with client-ve-type inside inputBox (icon-only Ask button)
  const askClientVe = fakeDoc.createElement("div");
  askClientVe.setAttribute("client-ve-type", "12345");
  const askIconOnly = fakeDoc.createElement("button");
  askClientVe.appendChild(askIconOnly);

  // Protected clear button wrapper carrying client-ve-type must NEVER be hidden
  const clearWrap = fakeDoc.createElement("div");
  clearWrap.className = "ytSearchboxComponentClearButtonWrapper";
  clearWrap.setAttribute("client-ve-type", "77777");
  const clearBtn = fakeDoc.createElement("button");
  clearBtn.className = "ytSearchboxComponentClearButton";
  clearBtn.setAttribute("aria-label", "Clear search query");
  clearWrap.appendChild(clearBtn);

  // Variant 3: actions button with client-ve-type inside .ytSearchboxComponentActions
  const actions = fakeDoc.createElement("div");
  actions.className = "ytSearchboxComponentActions";
  const askActionBtn = fakeDoc.createElement("button");
  askActionBtn.className = "ytSearchboxComponentActionsButton";
  askActionBtn.setAttribute("client-ve-type", "54321");
  actions.appendChild(askActionBtn);

  const searchBtn = fakeDoc.createElement("button");
  searchBtn.className = "ytSearchboxComponentSearchButton";
  searchBtn.setAttribute("aria-label", "Search");
  actions.appendChild(searchBtn);

  const suggestions = fakeDoc.createElement("div");
  suggestions.className = "ytSearchboxComponentSuggestionsContainer";
  const suggestionBtn = fakeDoc.createElement("button");
  suggestionBtn.textContent = "Ask YouTube";
  suggestions.appendChild(suggestionBtn);

  const voiceBtn = fakeDoc.createElement("div");
  voiceBtn.id = "voice-search-button";

  // Variant 4: sibling Ask YouTube button inside ytd-masthead #center
  const siblingAskWrap = fakeDoc.createElement("yt-button-shape");
  const siblingAskBtn = fakeDoc.createElement("button");
  siblingAskBtn.setAttribute("aria-label", "Ask YouTube");
  siblingAskWrap.appendChild(siblingAskBtn);

  inputBox.appendChild(form);
  inputBox.appendChild(askWrapper);
  inputBox.appendChild(askClientVe);
  inputBox.appendChild(clearWrap);
  searchbox.appendChild(inputBox);
  searchbox.appendChild(actions);
  searchbox.appendChild(suggestions);
  center.appendChild(searchbox);
  center.appendChild(voiceBtn);
  center.appendChild(siblingAskWrap);
  masthead.appendChild(center);
  fakeDoc.body.appendChild(masthead);

  const context = createBrowserContext({
    document: fakeDoc,
    window: { location: { href: "https://www.youtube.com/" } },
    MutationObserver: FakeMutationObserver,
  });

  runScript(context, "src/shared/config.js");
  runScript(context, "src/content/ui-customizer.js");
  const customizer = new context.TweakTube.UICustomizer();

  // Enable Hide Ask YouTube
  customizer.setRule("hide-ask-youtube", true);
  assert.equal(askWrapper.style.display, "none");
  assert.equal(askClientVe.style.display, "none");
  assert.equal(askActionBtn.style.display, "none");
  assert.equal(siblingAskWrap.style.display, "none");

  // Normal search controls, placeholder, mic, clear-X, and suggestions stay untouched
  assert.equal(input.style.display || "", "");
  assert.equal(input.getAttribute("placeholder"), "Search or ask a question");
  assert.equal(form.style.display || "", "");
  assert.equal(searchBtn.style.display || "", "");
  assert.equal(clearWrap.style.display || "", "");
  assert.equal(clearBtn.style.display || "", "");
  assert.equal(voiceBtn.style.display || "", "");
  assert.equal(suggestions.style.display || "", "");
  assert.equal(suggestionBtn.style.display || "", "");

  // Dynamically inserted Ask YouTube button is hidden when observer triggers active rules
  const dynamicAsk = fakeDoc.createElement("button");
  dynamicAsk.setAttribute("aria-label", "Ask YouTube");
  inputBox.appendChild(dynamicAsk);
  assert.ok(observers.length >= 1);
  customizer.applyActiveRules();
  assert.equal(dynamicAsk.style.display, "none");

  // Disable restores every Ask YouTube button (including original inline display) without reload
  customizer.setRule("hide-ask-youtube", false);
  assert.equal(askWrapper.style.display, "inline-flex");
  assert.equal(askClientVe.style.display, "");
  assert.equal(askActionBtn.style.display, "");
  assert.equal(siblingAskWrap.style.display, "");
  assert.equal(dynamicAsk.style.display, "");
  assert.equal(askWrapper.getAttribute("data-tweaktube-hidden-ask-youtube"), null);
  assert.equal(customizer.observer, null);
});

test("Immersive Search and Hide Ask YouTube operate independently and simultaneously via TweakTubeController", async () => {
  const fakeDoc = new FakeDocument();
  const masthead = fakeDoc.createElement("ytd-masthead");
  const searchbox = fakeDoc.createElement("yt-searchbox");
  const inputBox = fakeDoc.createElement("div");
  inputBox.className = "ytSearchboxComponentInputBox";
  const form = fakeDoc.createElement("form");
  form.setAttribute("action", "/results");
  const input = fakeDoc.createElement("input");
  input.className = "ytSearchboxComponentInput";
  input.setAttribute("name", "search_query");
  input.setAttribute("placeholder", "Search or ask a question");
  input.value = "dual feature test";
  input.form = form;
  form.appendChild(input);

  const askBtn = fakeDoc.createElement("button");
  askBtn.setAttribute("type", "button");
  askBtn.setAttribute("aria-label", "Ask YouTube");
  askBtn.textContent = "Ask YouTube";

  const searchBtn = fakeDoc.createElement("button");
  searchBtn.setAttribute("type", "button");
  searchBtn.className = "ytSearchboxComponentSearchButton";
  searchBtn.setAttribute("aria-label", "Search");
  const submitted = [];
  searchBtn.click = () => submitted.push(input.value);

  inputBox.appendChild(form);
  inputBox.appendChild(askBtn);
  searchbox.appendChild(inputBox);
  searchbox.appendChild(searchBtn);
  masthead.appendChild(searchbox);
  fakeDoc.body.appendChild(masthead);

  fakeDoc.evaluate = (xpath) => {
    const nodes =
      xpath === "//ytd-searchbox[@id='search'] | //yt-searchbox"
        ? fakeDoc.querySelectorAll("yt-searchbox")
        : [];
    return { snapshotLength: nodes.length, snapshotItem: (i) => nodes[i] };
  };

  const chromeMock = createChromeStorageMock({
    tweaktube_version: "1.3.0",
    tweaktube_settings: {
      "immersive-search": false,
      "hide-ask-youtube": true,
      "search-bar": false,
    },
  });
  let onMessageCb = null;
  chromeMock.runtime.onMessage = { addListener: (cb) => (onMessageCb = cb) };
  chromeMock.storage.onChanged = { addListener: () => {} };

  class FakeMutationObserver {
    observe() {}
    disconnect() {}
  }

  const context = createBrowserContext({
    chrome: chromeMock,
    document: fakeDoc,
    window: {
      location: { href: "https://www.youtube.com/", origin: "https://www.youtube.com" },
      matchMedia: () => ({ matches: true }),
      addEventListener() {},
      removeEventListener() {},
    },
    MutationObserver: FakeMutationObserver,
  });

  runScript(context, "src/shared/config.js");
  runScript(context, "src/shared/storage.js");
  runScript(context, "src/content/premium-branding.js");
  runScript(context, "src/content/immersive-search.js");
  runScript(context, "src/content/ui-customizer.js");
  runScript(context, "src/content/main.js");

  await new Promise((r) => setTimeout(r, 0));

  // 1. Hide Ask YouTube ON, Immersive Search OFF
  assert.equal(askBtn.style.display, "none");
  assert.equal(context.TweakTube.immersiveSearch.isEnabled(), false);
  fakeDoc.dispatchEvent({ type: "click", target: input });
  assert.equal(context.TweakTube.immersiveSearch.isOpen(), false);

  // 2. Both ON simultaneously
  onMessageCb({ type: "tweaktube:toggle", id: "immersive-search", checked: true }, null, () => {});
  assert.equal(askBtn.style.display, "none");
  assert.equal(context.TweakTube.immersiveSearch.isEnabled(), true);
  fakeDoc.dispatchEvent({ type: "click", target: input });
  assert.equal(context.TweakTube.immersiveSearch.isOpen(), true);
  const overlay = fakeDoc.getElementById("tweaktube-immersive-search");
  assert.equal(overlay.querySelector("input.tt-is-input").value, "dual feature test");

  // 3. Turning Hide Ask YouTube OFF restores button live without closing Immersive Search
  onMessageCb({ type: "tweaktube:toggle", id: "hide-ask-youtube", checked: false }, null, () => {});
  assert.equal(askBtn.style.display, "");
  assert.equal(context.TweakTube.immersiveSearch.isOpen(), true);

  // Submitting still works cleanly
  overlay.querySelector("form.tt-is-form").dispatchEvent({ type: "submit" });
  assert.equal(context.TweakTube.immersiveSearch.isOpen(), false);
  assert.deepEqual(submitted, ["dual feature test"]);
  assert.equal(input.getAttribute("placeholder"), "Search or ask a question");

  context.TweakTube.immersiveSearch.setEnabled(false);
});

