(() => {
  "use strict";

  const root = (globalThis.TweakTube = globalThis.TweakTube || {});
  const config =
    root.config ||
    (typeof require === "function" ? require("./config.js") : null);

  if (!config) {
    throw new Error("TweakTube config must be loaded before storage.js");
  }

  const {
    VERSION,
    STORAGE_KEYS,
    ALL_SETTING_IDS,
    KNOWN_SETTING_ID_SET,
  } = config;

  function getDefaultSettings() {
    const defaults = {};
    for (const id of ALL_SETTING_IDS) {
      defaults[id] = false;
    }
    return defaults;
  }

  function normalizeSettingsMap(rawMap) {
    const normalized = getDefaultSettings();
    if (!rawMap || typeof rawMap !== "object" || Array.isArray(rawMap)) {
      return normalized;
    }
    for (const id of ALL_SETTING_IDS) {
      if (Object.prototype.hasOwnProperty.call(rawMap, id)) {
        normalized[id] = Boolean(rawMap[id]);
      }
    }
    return normalized;
  }

  function parseLegacyElementsArray(rawElements) {
    const parsed =
      typeof rawElements === "string" ? JSON.parse(rawElements) : rawElements;
    if (!Array.isArray(parsed)) {
      throw new Error("Invalid legacy settings array format.");
    }
    const map = getDefaultSettings();
    let matchedCount = 0;
    for (const entry of parsed) {
      if (
        entry &&
        typeof entry === "object" &&
        typeof entry.id === "string" &&
        KNOWN_SETTING_ID_SET.has(entry.id)
      ) {
        map[entry.id] = Boolean(entry.checked);
        matchedCount += 1;
      }
    }
    if (matchedCount === 0 && parsed.length > 0) {
      throw new Error("No recognized TweakTube settings found.");
    }
    return map;
  }

  function parseImportedSettings(rawText) {
    if (typeof rawText !== "string" || rawText.trim().length === 0) {
      throw new Error("Settings file is empty.");
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error("Invalid JSON file.");
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Settings file must contain a JSON object.");
    }

    if (
      parsed[STORAGE_KEYS.SETTINGS] &&
      typeof parsed[STORAGE_KEYS.SETTINGS] === "object" &&
      !Array.isArray(parsed[STORAGE_KEYS.SETTINGS])
    ) {
      return normalizeSettingsMap(parsed[STORAGE_KEYS.SETTINGS]);
    }

    if (Object.prototype.hasOwnProperty.call(parsed, STORAGE_KEYS.LEGACY_TUBEMOD_ELEMENTS)) {
      return parseLegacyElementsArray(
        parsed[STORAGE_KEYS.LEGACY_TUBEMOD_ELEMENTS],
      );
    }

    if (Object.prototype.hasOwnProperty.call(parsed, STORAGE_KEYS.LEGACY_ELEMENTS)) {
      return parseLegacyElementsArray(parsed[STORAGE_KEYS.LEGACY_ELEMENTS]);
    }

    throw new Error("Unrecognized settings file format.");
  }

  function getChromeStorageLocal() {
    if (
      typeof chrome !== "undefined" &&
      chrome.storage &&
      chrome.storage.local
    ) {
      return chrome.storage.local;
    }
    return null;
  }

  function storageGet(keys) {
    const area = getChromeStorageLocal();
    if (!area) {
      return Promise.reject(new Error("chrome.storage.local is unavailable."));
    }
    return new Promise((resolve, reject) => {
      area.get(keys, (result) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve(result || {});
      });
    });
  }

  function storageSet(items) {
    const area = getChromeStorageLocal();
    if (!area) {
      return Promise.reject(new Error("chrome.storage.local is unavailable."));
    }
    return new Promise((resolve, reject) => {
      area.set(items, () => {
        if (chrome.runtime && chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve();
      });
    });
  }

  function storageRemove(keys) {
    const area = getChromeStorageLocal();
    if (!area) {
      return Promise.reject(new Error("chrome.storage.local is unavailable."));
    }
    return new Promise((resolve, reject) => {
      area.remove(keys, () => {
        if (chrome.runtime && chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve();
      });
    });
  }

  async function loadSettings() {
    const keysToFetch = [
      STORAGE_KEYS.SETTINGS,
      STORAGE_KEYS.VERSION,
      STORAGE_KEYS.LEGACY_TUBEMOD_ELEMENTS,
      STORAGE_KEYS.LEGACY_ELEMENTS,
    ];
    const result = await storageGet(keysToFetch);

    if (
      result[STORAGE_KEYS.SETTINGS] &&
      typeof result[STORAGE_KEYS.SETTINGS] === "object"
    ) {
      const normalized = normalizeSettingsMap(result[STORAGE_KEYS.SETTINGS]);
      if (result[STORAGE_KEYS.VERSION] !== VERSION) {
        await storageSet({
          [STORAGE_KEYS.SETTINGS]: normalized,
          [STORAGE_KEYS.VERSION]: VERSION,
        });
      }
      return normalized;
    }

    const legacySource =
      result[STORAGE_KEYS.LEGACY_TUBEMOD_ELEMENTS] ??
      result[STORAGE_KEYS.LEGACY_ELEMENTS];

    if (legacySource !== undefined) {
      try {
        const migrated = parseLegacyElementsArray(legacySource);
        await storageSet({
          [STORAGE_KEYS.SETTINGS]: migrated,
          [STORAGE_KEYS.VERSION]: VERSION,
        });
        return migrated;
      } catch {
        // Fall through to clean defaults if legacy data is malformed.
      }
    }

    const defaults = getDefaultSettings();
    await storageSet({
      [STORAGE_KEYS.SETTINGS]: defaults,
      [STORAGE_KEYS.VERSION]: VERSION,
    });
    return defaults;
  }

  async function saveSettingsMap(settingsMap) {
    const normalized = normalizeSettingsMap(settingsMap);
    await storageSet({
      [STORAGE_KEYS.SETTINGS]: normalized,
      [STORAGE_KEYS.VERSION]: VERSION,
    });
    return normalized;
  }

  async function updateSetting(id, checked) {
    if (!KNOWN_SETTING_ID_SET.has(id)) {
      throw new Error(`Unknown setting id: ${id}`);
    }
    const current = await loadSettings();
    current[id] = Boolean(checked);
    return saveSettingsMap(current);
  }

  async function resetSettings() {
    const defaults = getDefaultSettings();
    await storageSet({
      [STORAGE_KEYS.SETTINGS]: defaults,
      [STORAGE_KEYS.VERSION]: VERSION,
    });
    await storageRemove([
      STORAGE_KEYS.LEGACY_TUBEMOD_ELEMENTS,
      STORAGE_KEYS.LEGACY_TUBEMOD_VERSION,
      STORAGE_KEYS.LEGACY_ELEMENTS,
    ]);
    return defaults;
  }

  async function exportSettingsPayload() {
    const settings = await loadSettings();
    return {
      [STORAGE_KEYS.VERSION]: VERSION,
      [STORAGE_KEYS.SETTINGS]: settings,
    };
  }

  root.storage = {
    getDefaultSettings,
    normalizeSettingsMap,
    parseImportedSettings,
    loadSettings,
    saveSettingsMap,
    updateSetting,
    resetSettings,
    exportSettingsPayload,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = root.storage;
  }
})();
