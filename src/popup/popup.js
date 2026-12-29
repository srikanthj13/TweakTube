(() => {
  "use strict";

  const { config, storage } = globalThis.TweakTube || {};
  if (!config || !storage) {
    return;
  }

  const {
    HIDE_LOGO_ID,
    PREMIUM_BRANDING_ID,
    HIDE_SEARCH_BAR_ID,
    IMMERSIVE_SEARCH_ID,
    isYouTubeUrl,
  } = config;

  let statusTimer = null;

  function showStatus(message) {
    const statusEl = document.getElementById("status-message");
    if (!statusEl) {
      return;
    }
    statusEl.textContent = message;
    clearTimeout(statusTimer);
    if (message) {
      statusTimer = setTimeout(() => {
        statusEl.textContent = "";
      }, 3000);
    }
  }

  function updateBrandingNote(settings) {
    const noteEl = document.getElementById("premium-branding-note");
    if (!noteEl) {
      return;
    }
    if (settings[HIDE_LOGO_ID]) {
      noteEl.textContent =
        "Paused while Blank Brand Corner is enabled.";
      noteEl.classList.add("is-warning");
    } else {
      noteEl.textContent =
        "Swaps the top-bar logo for the classic Premium wordmark without unlocking Premium perks.";
      noteEl.classList.remove("is-warning");
    }
  }

  function updateImmersiveSearchNote(settings) {
    const noteEl = document.getElementById("immersive-search-desc");
    if (!noteEl) {
      return;
    }
    if (settings[HIDE_SEARCH_BAR_ID]) {
      noteEl.textContent =
        "Paused while Hide Search Box is enabled.";
      noteEl.classList.add("is-warning");
    } else {
      noteEl.textContent =
        "Open YouTube search in a focused, blurred fullscreen experience.";
      noteEl.classList.remove("is-warning");
    }
  }

  function updateSectionCounts() {
    const countBadges = document.querySelectorAll("[data-count-for]");
    for (const badge of countBadges) {
      const sectionId = badge.getAttribute("data-count-for");
      const section = sectionId ? document.getElementById(sectionId) : null;
      if (!section) {
        continue;
      }
      const checkboxes = section.querySelectorAll('input[type="checkbox"]');
      let active = 0;
      for (const box of checkboxes) {
        if (box.checked) {
          active += 1;
        }
      }
      badge.textContent = active > 0 ? `${active} on` : "";
      badge.classList.toggle("has-active", active > 0);
    }
  }

  function applySettingsToPopup(settings) {
    const checkboxes = document.querySelectorAll('input[type="checkbox"]');
    for (const checkbox of checkboxes) {
      if (Object.prototype.hasOwnProperty.call(settings, checkbox.id)) {
        checkbox.checked = Boolean(settings[checkbox.id]);
      }
    }
    updateBrandingNote(settings);
    updateImmersiveSearchNote(settings);
    updateSectionCounts();
  }

  function sendMessageToTab(tabId, payload) {
    return new Promise((resolve) => {
      chrome.tabs.sendMessage(tabId, payload, () => {
        if (chrome.runtime && chrome.runtime.lastError) {
          // Ignore tabs where the content script is not yet attached.
          resolve(false);
          return;
        }
        resolve(true);
      });
    });
  }

  async function broadcastToYouTubeTabs(payload) {
    if (typeof chrome === "undefined" || !chrome.tabs) {
      return;
    }
    return new Promise((resolve) => {
      chrome.tabs.query({}, async (tabs) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          resolve();
          return;
        }
        if (!Array.isArray(tabs)) {
          resolve();
          return;
        }
        const youtubeTabs = tabs.filter(
          (tab) => typeof tab.id === "number" && isYouTubeUrl(tab.url),
        );
        await Promise.all(
          youtubeTabs.map((tab) => sendMessageToTab(tab.id, payload)),
        );
        resolve();
      });
    });
  }

  function setupAccordions() {
    const toggles = document.querySelectorAll(".section-toggle");
    for (const toggle of toggles) {
      toggle.addEventListener("click", () => {
        const targetId = toggle.getAttribute("aria-controls");
        const body = targetId ? document.getElementById(targetId) : null;
        if (!body) {
          return;
        }
        const isExpanded = toggle.getAttribute("aria-expanded") === "true";
        toggle.setAttribute("aria-expanded", String(!isExpanded));
        body.hidden = isExpanded;
      });
    }
  }

  function setupToggleHandlers() {
    const checkboxes = document.querySelectorAll('input[type="checkbox"]');
    for (const checkbox of checkboxes) {
      checkbox.addEventListener("change", async () => {
        const id = checkbox.id;
        const checked = checkbox.checked;
        try {
          const updated = await storage.updateSetting(id, checked);
          if (id === HIDE_LOGO_ID || id === PREMIUM_BRANDING_ID) {
            updateBrandingNote(updated);
          }
          if (id === HIDE_SEARCH_BAR_ID || id === IMMERSIVE_SEARCH_ID) {
            updateImmersiveSearchNote(updated);
          }
          updateSectionCounts();
          await broadcastToYouTubeTabs({
            type: "tweaktube:toggle",
            id,
            checked,
          });
        } catch (err) {
          console.error("[TweakTube] Failed to persist setting:", err);
          showStatus("Failed to save setting.");
        }
      });
    }
  }

  function setupUtilityButtons() {
    const exportBtn = document.getElementById("save-settings");
    const importInput = document.getElementById("import-settings");
    const importLabel = document.querySelector('label[for="import-settings"]');
    const resetBtn = document.getElementById("reset-settings");

    if (importLabel && importInput) {
      importLabel.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          importInput.click();
        }
      });
    }

    if (exportBtn) {
      exportBtn.addEventListener("click", async () => {
        try {
          const payload = await storage.exportSettingsPayload();
          const blob = new Blob([JSON.stringify(payload, null, 2)], {
            type: "application/json",
          });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement("a");
          anchor.href = url;
          anchor.download = "tweaktube-settings.json";
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          URL.revokeObjectURL(url);
          showStatus("Settings exported.");
        } catch (err) {
          console.error("[TweakTube] Export failed:", err);
          showStatus("Export failed.");
        }
      });
    }

    if (importInput) {
      importInput.addEventListener("change", async (event) => {
        const file =
          event.target.files && event.target.files.length > 0
            ? event.target.files[0]
            : null;
        if (!file) {
          return;
        }
        try {
          const text = await file.text();
          const parsed = storage.parseImportedSettings(text);
          const saved = await storage.saveSettingsMap(parsed);
          applySettingsToPopup(saved);
          await broadcastToYouTubeTabs({
            type: "tweaktube:syncAll",
            settings: saved,
          });
          showStatus("Settings imported.");
        } catch (err) {
          console.error("[TweakTube] Import failed:", err);
          showStatus(err && err.message ? err.message : "Invalid settings file.");
        } finally {
          importInput.value = "";
        }
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener("click", async () => {
        try {
          const defaults = await storage.resetSettings();
          applySettingsToPopup(defaults);
          await broadcastToYouTubeTabs({
            type: "tweaktube:syncAll",
            settings: defaults,
          });
          showStatus("Default settings restored.");
        } catch (err) {
          console.error("[TweakTube] Reset failed:", err);
          showStatus("Failed to reset settings.");
        }
      });
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    setupAccordions();
    setupToggleHandlers();
    setupUtilityButtons();

    try {
      const settings = await storage.loadSettings();
      applySettingsToPopup(settings);
    } catch (err) {
      console.error("[TweakTube] Failed to load settings in popup:", err);
      showStatus("Failed to load settings.");
    }
  });
})();
