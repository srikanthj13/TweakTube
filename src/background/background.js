(() => {
  "use strict";

  const POPUP_MAIN = "popup/popup.html";
  const POPUP_ERROR = "popup/error.html";

  function isYouTubeUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== "string") {
      return false;
    }
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return false;
      }
      return (
        parsed.hostname === "www.youtube.com" ||
        parsed.hostname === "m.youtube.com"
      );
    } catch {
      return false;
    }
  }

  function updatePopupForTab(tabId, url) {
    if (typeof tabId !== "number" || tabId < 0) {
      return;
    }
    const popup = isYouTubeUrl(url) ? POPUP_MAIN : POPUP_ERROR;
    chrome.action.setPopup({ tabId, popup }, () => {
      if (chrome.runtime && chrome.runtime.lastError) {
        // Tab may have been closed before setPopup completed.
      }
    });
  }

  function syncAllTabs() {
    chrome.tabs.query({}, (tabs) => {
      if (chrome.runtime && chrome.runtime.lastError) {
        return;
      }
      if (!Array.isArray(tabs)) {
        return;
      }
      for (const tab of tabs) {
        updatePopupForTab(tab.id, tab.url);
      }
    });
  }

  chrome.tabs.onActivated.addListener((activeInfo) => {
    if (!activeInfo || typeof activeInfo.tabId !== "number") {
      return;
    }
    chrome.tabs.get(activeInfo.tabId, (tab) => {
      if (chrome.runtime && chrome.runtime.lastError) {
        return;
      }
      if (tab) {
        updatePopupForTab(tab.id, tab.url);
      }
    });
  });

  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.url) {
      updatePopupForTab(tabId, changeInfo.url);
      return;
    }
    if (changeInfo.status === "complete" && tab) {
      updatePopupForTab(tabId, tab.url);
    }
  });

  if (chrome.runtime && chrome.runtime.onInstalled) {
    chrome.runtime.onInstalled.addListener(syncAllTabs);
  }

  if (chrome.runtime && chrome.runtime.onStartup) {
    chrome.runtime.onStartup.addListener(syncAllTabs);
  }
})();
