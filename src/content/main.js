(() => {
  "use strict";

  const root = (globalThis.TweakTube = globalThis.TweakTube || {});
  const { config, storage, premiumBranding, immersiveSearch, UICustomizer } = root;

  if (!config || !storage || !premiumBranding || !immersiveSearch || !UICustomizer) {
    throw new Error("TweakTube modules failed to initialize in order.");
  }

  const {
    PREMIUM_BRANDING_ID,
    IMMERSIVE_SEARCH_ID,
    HIDE_LOGO_ID,
    HIDE_SEARCH_BAR_ID,
    STORAGE_KEYS,
  } = config;

  class TweakTubeController {
    constructor() {
      this.customizer = new UICustomizer();
      this.currentSettings = storage.getDefaultSettings();
      this.initialized = false;
      this.setupListeners();
    }

    async init() {
      try {
        const loaded = await storage.loadSettings();
        this.applyAllSettings(loaded);
      } catch (err) {
        console.error("[TweakTube] Failed to load settings:", err);
      } finally {
        this.initialized = true;
      }
    }

    applyAllSettings(settingsMap) {
      this.currentSettings = storage.normalizeSettingsMap(settingsMap);
      this.customizer.setSettings(this.currentSettings);
      this.syncBrandingPrecedence();
      this.syncImmersiveSearchPrecedence();
    }

    applySingleSetting(id, checked) {
      const normalized = Boolean(checked);
      this.currentSettings[id] = normalized;

      if (id === PREMIUM_BRANDING_ID || id === HIDE_LOGO_ID) {
        if (id === HIDE_LOGO_ID) {
          this.customizer.setRule(HIDE_LOGO_ID, normalized);
        }
        this.syncBrandingPrecedence();
        return;
      }

      if (id === IMMERSIVE_SEARCH_ID || id === HIDE_SEARCH_BAR_ID) {
        if (id === HIDE_SEARCH_BAR_ID) {
          this.customizer.setRule(HIDE_SEARCH_BAR_ID, normalized);
        }
        this.syncImmersiveSearchPrecedence();
        return;
      }

      this.customizer.setRule(id, normalized);
    }

    /**
     * Hide YouTube Logo takes deterministic precedence over Premium branding.
     */
    syncBrandingPrecedence() {
      const hideLogo = Boolean(this.currentSettings[HIDE_LOGO_ID]);
      const wantPremium = Boolean(this.currentSettings[PREMIUM_BRANDING_ID]);
      premiumBranding.setEnabled(wantPremium && !hideLogo);
    }

    /**
     * Hide Search Bar takes deterministic precedence over Immersive Search.
     */
    syncImmersiveSearchPrecedence() {
      const hideSearchBar = Boolean(this.currentSettings[HIDE_SEARCH_BAR_ID]);
      const wantImmersive = Boolean(this.currentSettings[IMMERSIVE_SEARCH_ID]);
      immersiveSearch.setEnabled(wantImmersive && !hideSearchBar);
    }

    handleMessage(request, _sender, sendResponse) {
      if (!request || typeof request !== "object") {
        return false;
      }

      if (request.type === "tweaktube:toggle") {
        this.applySingleSetting(request.id, request.checked);
        if (typeof sendResponse === "function") {
          sendResponse({ ok: true });
        }
        return false;
      }

      if (request.type === "tweaktube:syncAll" && request.settings) {
        this.applyAllSettings(request.settings);
        if (typeof sendResponse === "function") {
          sendResponse({ ok: true });
        }
        return false;
      }

      return false;
    }

    handleStorageChange(changes, areaName) {
      if (areaName !== "local") {
        return;
      }
      const nextRaw =
        changes[STORAGE_KEYS.SETTINGS] &&
        changes[STORAGE_KEYS.SETTINGS].newValue;
      if (!nextRaw) {
        return;
      }
      const normalized = storage.normalizeSettingsMap(nextRaw);
      const unchanged =
        this.initialized &&
        Object.keys(normalized).every(
          (key) => normalized[key] === this.currentSettings[key],
        );
      if (!unchanged) {
        this.applyAllSettings(normalized);
      }
    }

    handleNavigation() {
      this.customizer.applyActiveRules();
      this.syncBrandingPrecedence();
      this.syncImmersiveSearchPrecedence();
    }

    setupListeners() {
      if (
        typeof chrome !== "undefined" &&
        chrome.runtime &&
        chrome.runtime.onMessage
      ) {
        chrome.runtime.onMessage.addListener(this.handleMessage.bind(this));
      }

      if (
        typeof chrome !== "undefined" &&
        chrome.storage &&
        chrome.storage.onChanged
      ) {
        chrome.storage.onChanged.addListener(
          this.handleStorageChange.bind(this),
        );
      }

      document.addEventListener("DOMContentLoaded", () =>
        this.handleNavigation(),
      );
      document.addEventListener("yt-navigate-finish", () =>
        this.handleNavigation(),
      );
      window.addEventListener("popstate", () => this.handleNavigation());
      window.addEventListener("load", () => this.handleNavigation());
      window.addEventListener("pageshow", (event) => {
        if (event.persisted || this.initialized) {
          this.handleNavigation();
        }
      });
    }
  }

  const controller = new TweakTubeController();
  controller.init();

  root.controller = controller;
})();
