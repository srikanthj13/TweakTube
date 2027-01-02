(() => {
  "use strict";

  const root = (globalThis.TweakTube = globalThis.TweakTube || {});
  const config =
    root.config ||
    (typeof require === "function" ? require("../shared/config.js") : null);

  if (!config) {
    throw new Error("TweakTube config must be loaded before ui-customizer.js");
  }

  const { ELEMENT_RULES, getPageTypeFromUrl } = config;

  const STUDIO_BUTTON_ID = "studio-button-tweaktube";
  const VIDEO_THUMBNAIL_WRAPPER_ID = "video-thumbnail-wrapper-tweaktube";
  const VIDEO_THUMBNAIL_IMG_ID = "video-thumbnail-tweaktube";
  const HIDDEN_ASK_YOUTUBE_ATTR = "data-tweaktube-hidden-ask-youtube";
  const PREV_DISPLAY_ATTR = "data-tweaktube-prev-display";
  const ASK_SEARCH_ROOT_SELECTOR = "yt-searchbox, ytd-searchbox";
  const ASK_MASTHEAD_CENTER_SELECTOR = "ytd-masthead #center";
  const ASK_SUGGESTIONS_SELECTOR =
    '.ytSearchboxComponentSuggestionsContainer, .ytSearchboxComponentAiSuggestionsContainer, #search-results, .sbdd_a, [role="listbox"]';
  const ASK_PROTECTED_DESCENDANT_SELECTOR =
    "input, textarea, form, button.ytSearchboxComponentSearchButton, button#search-icon-legacy, button.ytSearchboxComponentClearButton, #search-clear-button, #voice-search-button, .ytSearchboxComponentSuggestionsContainer, .ytSearchboxComponentAiSuggestionsContainer";
  const ASK_WRAPPER_TAGS = new Set([
    "yt-button-view-model",
    "yt-button-shape",
    "ytd-button-renderer",
  ]);
  const ASK_INTERACTIVE_TAGS = new Set([
    "button",
    "a",
    "yt-button-view-model",
    "yt-button-shape",
    "ytd-button-renderer",
    "tp-yt-paper-button",
  ]);
  const MUTATION_DEBOUNCE_MS = 100;
  const STUDIO_DARK_COLOR = "#ffffff";
  const STUDIO_LIGHT_COLOR = "#000000";

  function getLowerAttr(el, name) {
    if (!el || typeof el.getAttribute !== "function") {
      return "";
    }
    const raw = el.getAttribute(name);
    return typeof raw === "string" ? raw.trim().toLowerCase() : "";
  }

  function getElementTag(el) {
    if (!el) {
      return "";
    }
    return typeof el.localName === "string" && el.localName
      ? el.localName.toLowerCase()
      : String(el.tagName || "").toLowerCase();
  }

  function getNormalizedText(el) {
    if (!el || typeof el.textContent !== "string") {
      return "";
    }
    return el.textContent.replace(/\s+/g, " ").trim().toLowerCase();
  }

  function isProtectedSearchElement(el) {
    if (!el || el.nodeType !== 1) {
      return false;
    }
    const tag = getElementTag(el);
    if (tag === "input" || tag === "textarea" || tag === "form") {
      return true;
    }
    const id = el.id || "";
    if (
      id === "search-icon-legacy" ||
      id === "search-clear-button" ||
      id === "voice-search-button" ||
      id === "search-form" ||
      id === "search-input"
    ) {
      return true;
    }
    if (
      el.classList &&
      (el.classList.contains("ytSearchboxComponentSearchButton") ||
        el.classList.contains("ytSearchboxComponentClearButton") ||
        el.classList.contains("ytSearchboxComponentClearButtonWrapper") ||
        el.classList.contains("ytSearchboxComponentInput") ||
        el.classList.contains("ytSearchboxComponentSuggestionsContainer") ||
        el.classList.contains("ytSearchboxComponentAiSuggestionsContainer"))
    ) {
      return true;
    }
    const aria = getLowerAttr(el, "aria-label");
    const title = getLowerAttr(el, "title");
    if (
      aria === "search" ||
      title === "search" ||
      aria.includes("clear") ||
      aria.includes("voice") ||
      aria.includes("microphone")
    ) {
      return true;
    }
    return false;
  }

  function containsProtectedSearchElement(el) {
    if (!el || typeof el.querySelector !== "function") {
      return false;
    }
    if (el.querySelector(ASK_PROTECTED_DESCENDANT_SELECTOR)) {
      return true;
    }
    if (typeof el.querySelectorAll === "function") {
      for (const child of el.querySelectorAll("button, a, [aria-label]")) {
        if (isProtectedSearchElement(child)) {
          return true;
        }
      }
    }
    return false;
  }

  function isInsideSuggestions(el) {
    return Boolean(
      el &&
        typeof el.closest === "function" &&
        el.closest(ASK_SUGGESTIONS_SELECTOR),
    );
  }

  function isExplicitAskYouTubeElement(el, allowShortAskLabel) {
    const tag = getElementTag(el);
    const isInteractive =
      ASK_INTERACTIVE_TAGS.has(tag) || getLowerAttr(el, "role") === "button";
    if (!isInteractive) {
      return false;
    }
    const aria = getLowerAttr(el, "aria-label");
    const title = getLowerAttr(el, "title");
    const text = getNormalizedText(el);

    if (
      aria.includes("ask youtube") ||
      title.includes("ask youtube") ||
      text === "ask youtube"
    ) {
      return true;
    }
    if (!allowShortAskLabel) {
      return false;
    }
    return (
      aria === "ask" ||
      aria.startsWith("ask ") ||
      title === "ask" ||
      title.startsWith("ask ") ||
      text === "ask"
    );
  }

  function isAskYouTubeSearchElement(el) {
    if (!el || el.nodeType !== 1) {
      return false;
    }
    if (isInsideSuggestions(el)) {
      return false;
    }
    if (isProtectedSearchElement(el) || containsProtectedSearchElement(el)) {
      return false;
    }
    if (isExplicitAskYouTubeElement(el, true)) {
      return true;
    }
    const hasClientVe =
      typeof el.hasAttribute === "function" && el.hasAttribute("client-ve-type");
    const parent = el.parentElement;
    if (hasClientVe && parent && parent.classList) {
      if (parent.classList.contains("ytSearchboxComponentInputBox")) {
        return true;
      }
      if (
        parent.classList.contains("ytSearchboxComponentActions") &&
        el.classList &&
        el.classList.contains("ytSearchboxComponentActionsButton")
      ) {
        return true;
      }
    }
    return false;
  }

  function promoteAskYouTubeTarget(el, boundaryRoot) {
    let target = el;
    let cur = el.parentElement;
    while (cur && cur !== boundaryRoot) {
      const tag = getElementTag(cur);
      if (!ASK_WRAPPER_TAGS.has(tag)) {
        break;
      }
      if (isProtectedSearchElement(cur) || containsProtectedSearchElement(cur)) {
        break;
      }
      target = cur;
      cur = cur.parentElement;
    }
    return target;
  }

  function collectAskYouTubeTargets() {
    const targets = new Set();

    const searchRoots = document.querySelectorAll(ASK_SEARCH_ROOT_SELECTOR);
    for (const rootEl of searchRoots) {
      const candidates = rootEl.querySelectorAll("*");
      for (const el of candidates) {
        if (isAskYouTubeSearchElement(el)) {
          targets.add(promoteAskYouTubeTarget(el, rootEl));
        }
      }
    }

    const centers = document.querySelectorAll(ASK_MASTHEAD_CENTER_SELECTOR);
    for (const centerEl of centers) {
      const candidates = centerEl.querySelectorAll(
        'button, a, [role="button"], yt-button-view-model, yt-button-shape, ytd-button-renderer, tp-yt-paper-button',
      );
      for (const el of candidates) {
        if (
          typeof el.closest === "function" &&
          (el.closest(ASK_SEARCH_ROOT_SELECTOR) ||
            el.closest("#voice-search-button") ||
            el.closest(ASK_SUGGESTIONS_SELECTOR))
        ) {
          continue;
        }
        if (isProtectedSearchElement(el) || containsProtectedSearchElement(el)) {
          continue;
        }
        if (isExplicitAskYouTubeElement(el, false)) {
          targets.add(promoteAskYouTubeTarget(el, centerEl));
        }
      }
    }

    return targets;
  }

  function parseThemeAttribute(el) {
    if (!el || typeof el.getAttribute !== "function") {
      return null;
    }
    const darkAttr = el.getAttribute("dark");
    if (darkAttr !== null) {
      return darkAttr !== "false";
    }
    const themeAttr = el.getAttribute("theme") || el.getAttribute("data-theme");
    if (typeof themeAttr === "string") {
      const normalized = themeAttr.trim().toLowerCase();
      if (normalized === "dark") {
        return true;
      }
      if (normalized === "light") {
        return false;
      }
    }
    return null;
  }

  function isColorDark(rawColor) {
    if (!rawColor || typeof rawColor !== "string") {
      return null;
    }
    const match = rawColor.match(
      /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i,
    );
    if (!match) {
      return null;
    }
    const alpha = match[4] === undefined ? 1 : Number(match[4]);
    if (Number.isNaN(alpha) || alpha <= 0) {
      return null;
    }
    const r = Number(match[1]);
    const g = Number(match[2]);
    const b = Number(match[3]);
    if ([r, g, b].some(Number.isNaN)) {
      return null;
    }
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
  }

  function isYouTubeDarkTheme() {
    const masthead = document.querySelector("ytd-masthead");
    const app = document.querySelector("ytd-app");
    const candidates = [document.documentElement, masthead, app];
    for (const el of candidates) {
      const explicit = parseThemeAttribute(el);
      if (explicit !== null) {
        return explicit;
      }
    }

    if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      for (const el of [masthead, document.body, document.documentElement]) {
        if (!el) {
          continue;
        }
        try {
          const bg = window.getComputedStyle(el).backgroundColor;
          const dark = isColorDark(bg);
          if (dark !== null) {
            return dark;
          }
        } catch {
          // Ignore environments without computed style support.
        }
      }
    }

    return false;
  }

  function applyStudioButtonColor(anchor, color) {
    if (!anchor) {
      return;
    }
    if (anchor.style && typeof anchor.style.setProperty === "function") {
      anchor.style.setProperty("color", color);
    }
    const button =
      typeof anchor.querySelector === "function"
        ? anchor.querySelector("button")
        : null;
    if (button && button.style && typeof button.style.setProperty === "function") {
      button.style.setProperty("color", color);
    }
    const iconDiv =
      typeof anchor.querySelector === "function"
        ? anchor.querySelector("span div")
        : null;
    if (iconDiv && iconDiv.style && typeof iconDiv.style.setProperty === "function") {
      iconDiv.style.setProperty("fill", color);
    }
    const svg =
      typeof anchor.querySelector === "function"
        ? anchor.querySelector("svg")
        : null;
    if (svg) {
      svg.setAttribute("fill", color);
      if (svg.style && typeof svg.style.setProperty === "function") {
        svg.style.setProperty("color", color);
        svg.style.setProperty("fill", color);
      }
    }
    const path =
      typeof anchor.querySelector === "function"
        ? anchor.querySelector("path")
        : null;
    if (path) {
      path.setAttribute("fill", color);
    }
  }

  function debounce(fn, waitMs) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), waitMs);
    };
  }

  function evaluateXPath(xpath) {
    return document.evaluate(
      xpath,
      document,
      null,
      XPathResult.UNORDERED_NODE_SNAPSHOT_TYPE,
      null,
    );
  }

  function isOwnInjectedMutation(mutation) {
    const target =
      mutation.target && mutation.target.nodeType === 1
        ? mutation.target
        : mutation.target && mutation.target.parentElement;
    if (!target || typeof target.closest !== "function") {
      return false;
    }
    return Boolean(
      target.closest(
        `nice-logo, #${STUDIO_BUTTON_ID}, #${VIDEO_THUMBNAIL_WRAPPER_ID}`,
      ),
    );
  }

  class UICustomizer {
    constructor() {
      this.rules = ELEMENT_RULES.map((rule) => ({ ...rule, checked: false }));
      this.ruleById = new Map(this.rules.map((rule) => [rule.id, rule]));
      this.observer = null;
      this.themeObserver = null;
      this.observedThemeTargets = new WeakSet();
      this.waitingForBody = false;
      this.debouncedMutate = debounce(
        () => this.applyActiveRules(),
        MUTATION_DEBOUNCE_MS,
      );
    }

    hasAnyEnabledRule() {
      return this.rules.some((rule) => rule.checked);
    }

    setSettings(settingsMap) {
      const changedToDisabled = [];
      for (const rule of this.rules) {
        const nextChecked = Boolean(
          settingsMap && Object.prototype.hasOwnProperty.call(settingsMap, rule.id)
            ? settingsMap[rule.id]
            : false,
        );
        if (rule.checked && !nextChecked) {
          changedToDisabled.push(rule);
        }
        rule.checked = nextChecked;
      }

      for (const rule of changedToDisabled) {
        this.applyRule(rule, false);
      }
      this.applyActiveRules();
      this.updateObserverState();
    }

    setRule(id, checked) {
      const rule = this.ruleById.get(id);
      if (!rule) {
        return;
      }
      rule.checked = Boolean(checked);
      this.handleRuleVisibility(rule, rule.checked);
      this.updateObserverState();
    }

    applyActiveRules() {
      const pageType = getPageTypeFromUrl(window.location.href);
      for (const rule of this.rules) {
        if (!rule.checked) {
          continue;
        }
        this.handleRuleVisibility(rule, true, pageType);
      }
    }

    handleRuleVisibility(rule, hide, pageType = getPageTypeFromUrl(window.location.href)) {
      if (rule.pageTypes.length > 0 && !rule.pageTypes.includes(pageType)) {
        return;
      }
      this.applyRule(rule, hide);
    }

    applyRule(rule, hide) {
      if (rule.property && rule.style) {
        const snapshot = evaluateXPath(rule.selector);
        for (let i = 0; i < snapshot.snapshotLength; i++) {
          const node = snapshot.snapshotItem(i);
          if (node && node.style) {
            node.style[rule.property] = hide ? rule.style : "";
          }
        }
      }

      this.applyRuleSideEffects(rule.id, hide);
    }

    applyRuleSideEffects(id, hide) {
      if (id === "channel-trailer" && hide) {
        const video =
          document.querySelector("#c4-player video") ||
          document.querySelector("video");
        if (video && typeof video.pause === "function") {
          video.pause();
        }
        return;
      }

      if (id === "home-posts") {
        const postsElement = document.querySelector(
          "ytd-rich-section-renderer:has(ytd-post-renderer)",
        );
        if (postsElement) {
          postsElement.disabled = Boolean(hide);
        }
        return;
      }

      if (id === "video-views") {
        const viewsElement = document.getElementById("view-count");
        if (viewsElement) {
          viewsElement.disabled = Boolean(hide);
        }
        return;
      }

      if (id === "video-shorts-description") {
        const descriptionShorts = document.querySelector(
          "ytd-structured-description-content-renderer > div#items > ytd-reel-shelf-renderer",
        );
        if (descriptionShorts) {
          descriptionShorts.disabled = Boolean(hide);
        }
        return;
      }

      if (id === "tabs") {
        const frostedBar = document.getElementById("frosted-glass");
        if (frostedBar) {
          frostedBar.style.setProperty("height", hide ? "56px" : "");
        }
        return;
      }

      if (id === "you") {
        const elementWithTopBorder = document.querySelector(
          "ytd-guide-collapsible-section-entry-renderer",
        );
        if (elementWithTopBorder) {
          elementWithTopBorder.style.borderTop = hide
            ? "none"
            : "1px solid var(--yt-spec-10-percent-layer)";
        }
        return;
      }

      if (id === "my-clips") {
        const elementWithBottomBorder = document.querySelector(
          "ytd-guide-section-renderer",
        );
        if (elementWithBottomBorder) {
          elementWithBottomBorder.style.borderBottom = hide
            ? "none"
            : "1px solid var(--yt-spec-10-percent-layer)";
        }
        return;
      }

      if (id === "video-thumbnail") {
        this.syncVideoThumbnail(hide);
        return;
      }

      if (id === "sidebar") {
        const videoContainer = document.querySelector(
          "ytd-app[guide-persistent-and-visible] ytd-page-manager.ytd-app",
        );
        if (videoContainer) {
          videoContainer.style.marginLeft = hide ? "0" : "";
        }
        return;
      }

      if (id === "studio-button") {
        this.syncStudioButton(hide);
        return;
      }

      if (id === "hide-ask-youtube") {
        this.syncAskYouTubeButton(hide);
      }
    }

    syncAskYouTubeButton(hide) {
      if (!hide) {
        const hiddenNodes = document.querySelectorAll(
          `[${HIDDEN_ASK_YOUTUBE_ATTR}="true"]`,
        );
        for (const node of hiddenNodes) {
          if (node.style) {
            const prevDisplay = node.getAttribute(PREV_DISPLAY_ATTR);
            node.style.display = prevDisplay !== null ? prevDisplay : "";
          }
          node.removeAttribute(PREV_DISPLAY_ATTR);
          node.removeAttribute(HIDDEN_ASK_YOUTUBE_ATTR);
        }
        return;
      }

      const targets = collectAskYouTubeTargets();
      for (const node of targets) {
        if (node.getAttribute(HIDDEN_ASK_YOUTUBE_ATTR) !== "true") {
          const currentDisplay =
            node.style && typeof node.style.display === "string"
              ? node.style.display
              : "";
          if (currentDisplay) {
            node.setAttribute(PREV_DISPLAY_ATTR, currentDisplay);
          }
          node.setAttribute(HIDDEN_ASK_YOUTUBE_ATTR, "true");
        }
        if (node.style) {
          node.style.display = "none";
        }
      }
    }

    syncVideoThumbnail(hide) {
      const existingWrapper = document.getElementById(VIDEO_THUMBNAIL_WRAPPER_ID);
      if (!hide) {
        if (existingWrapper) {
          existingWrapper.remove();
        }
        return;
      }

      let videoId = null;
      try {
        videoId = new URL(window.location.href).searchParams.get("v");
      } catch {
        videoId = null;
      }
      if (!videoId) {
        return;
      }

      const mqSource = `https://img.youtube.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;
      const maxResSource = `https://img.youtube.com/vi/${encodeURIComponent(videoId)}/maxresdefault.jpg`;

      if (existingWrapper) {
        const anchor = existingWrapper.querySelector("a");
        const img = document.getElementById(VIDEO_THUMBNAIL_IMG_ID);
        if (anchor && anchor.getAttribute("href") !== maxResSource) {
          anchor.setAttribute("href", maxResSource);
        }
        if (img && img.getAttribute("src") !== mqSource) {
          img.setAttribute("src", mqSource);
        }
        return;
      }

      const items = document.querySelector(
        "ytd-watch-next-secondary-results-renderer div#items",
      );
      if (!items) {
        return;
      }

      const ytImage = document.createElement("ytd-thumbnail");
      ytImage.setAttribute("id", VIDEO_THUMBNAIL_WRAPPER_ID);

      const anchorTag = document.createElement("a");
      anchorTag.setAttribute("target", "_blank");
      anchorTag.setAttribute("rel", "noopener noreferrer");
      anchorTag.setAttribute("href", maxResSource);

      const image = document.createElement("img");
      image.setAttribute("id", VIDEO_THUMBNAIL_IMG_ID);
      image.setAttribute("src", mqSource);
      image.setAttribute(
        "class",
        "yt-core-image--fill-parent-width yt-core-image--loaded",
      );
      image.setAttribute("style", "border-radius: 8px; margin-bottom: 8px;");

      anchorTag.appendChild(image);
      ytImage.appendChild(anchorTag);
      items.prepend(ytImage);
    }

    updateStudioButtonTheme() {
      const anchor = document.getElementById(STUDIO_BUTTON_ID);
      if (!anchor) {
        return;
      }
      const color = isYouTubeDarkTheme()
        ? STUDIO_DARK_COLOR
        : STUDIO_LIGHT_COLOR;
      applyStudioButtonColor(anchor, color);
    }

    syncStudioThemeObserver(show) {
      if (!show) {
        if (this.themeObserver) {
          this.themeObserver.disconnect();
          this.themeObserver = null;
        }
        this.observedThemeTargets = new WeakSet();
        return;
      }

      if (typeof MutationObserver !== "function") {
        return;
      }

      if (!this.themeObserver) {
        this.themeObserver = new MutationObserver(() => {
          this.updateStudioButtonTheme();
        });
      }

      const targets = [
        document.documentElement,
        document.querySelector("ytd-app"),
        document.querySelector("ytd-masthead"),
      ].filter(Boolean);

      for (const target of targets) {
        if (this.observedThemeTargets.has(target)) {
          continue;
        }
        this.observedThemeTargets.add(target);
        this.themeObserver.observe(target, {
          attributes: true,
          attributeFilter: ["dark", "theme", "data-theme", "style", "class"],
        });
      }
    }

    syncStudioButton(show) {
      const existing = document.getElementById(STUDIO_BUTTON_ID);
      if (!show) {
        this.syncStudioThemeObserver(false);
        if (existing) {
          existing.remove();
        }
        return;
      }

      if (existing) {
        this.updateStudioButtonTheme();
        this.syncStudioThemeObserver(true);
        return;
      }

      const headerButtons = document.querySelector("ytd-masthead div#buttons");
      if (!headerButtons) {
        this.syncStudioThemeObserver(false);
        return;
      }

      const iconColor = isYouTubeDarkTheme()
        ? STUDIO_DARK_COLOR
        : STUDIO_LIGHT_COLOR;

      const anchor = document.createElement("a");
      anchor.setAttribute("href", "https://studio.youtube.com/");
      anchor.setAttribute("id", STUDIO_BUTTON_ID);
      anchor.setAttribute("title", "YouTube Studio");
      anchor.setAttribute("aria-label", "YouTube Studio");
      anchor.setAttribute("style", `margin-right: 8px; color: ${iconColor};`);

      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("fill", iconColor);
      svg.setAttribute("width", "24");
      svg.setAttribute("height", "24");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute(
        "style",
        "pointer-events: none; display: inherit; width: 100%; height: 100%;",
      );

      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("fill", iconColor);
      path.setAttribute(
        "d",
        "M10 9.35 15 12l-5 2.65ZM12 3a.73.73 0 00-.31.06L4.3 7.28a.79.79 0 00-.3.52v8.4a.79.79 0 00.3.52l7.39 4.22a.83.83 0 00.62 0l7.39-4.22a.79.79 0 00.3-.52V7.8a.79.79 0 00-.3-.52l-7.39-4.22A.73.73 0 0012 3m0-1a1.6 1.6 0 01.8.19l7.4 4.22A1.77 1.77 0 0121 7.8v8.4a1.77 1.77 0 01-.8 1.39l-7.4 4.22a1.78 1.78 0 01-1.6 0l-7.4-4.22A1.77 1.77 0 013 16.2V7.8a1.77 1.77 0 01.8-1.39l7.4-4.22A1.6 1.6 0 0112 2Zm0 4a.42.42 0 00-.17 0l-4.7 2.8a.59.59 0 00-.13.39v5.61a.65.65 0 00.13.37l4.7 2.8A.42.42 0 0012 18a.34.34 0 00.17 0l4.7-2.81a.56.56 0 00.13-.39V9.19a.62.62 0 00-.13-.37L12.17 6A.34.34 0 0012 6m0-1a1.44 1.44 0 01.69.17L17.39 8A1.46 1.46 0 0118 9.19v5.61a1.46 1.46 0 01-.61 1.2l-4.7 2.81A1.44 1.44 0 0112 19a1.44 1.44 0 01-.68-.17L6.62 16A1.47 1.47 0 016 14.8V9.19A1.47 1.47 0 016.62 8l4.7-2.8A1.4 1.4 0 0112 5Z",
      );
      svg.appendChild(path);

      const div = document.createElement("div");
      div.setAttribute(
        "style",
        `width: 24px; height: 24px; display: block; fill: ${iconColor};`,
      );
      div.appendChild(svg);

      const span = document.createElement("span");
      span.setAttribute(
        "class",
        "yt-icon-shape style-scope yt-icon yt-spec-icon-shape",
      );
      span.appendChild(div);

      const button = document.createElement("button");
      button.setAttribute("type", "button");
      button.setAttribute(
        "style",
        `display: inline-block; vertical-align: middle; justify-items: center; color: ${iconColor}; outline: none; background: none; margin: 0; border: none; padding: 0; width: 100%; height: 100%; line-height: 0; cursor: pointer;`,
      );
      button.appendChild(span);

      const ytIconButton = document.createElement("div");
      ytIconButton.setAttribute("style", "height: 40px; width: 40px;");
      ytIconButton.appendChild(button);

      anchor.appendChild(ytIconButton);

      const headerChildren = Array.from(headerButtons.children);
      if (headerChildren.length > 1) {
        headerButtons.insertBefore(anchor, headerChildren[1]);
      } else {
        headerButtons.appendChild(anchor);
      }

      applyStudioButtonColor(anchor, iconColor);
      this.syncStudioThemeObserver(true);
    }

    updateObserverState() {
      if (!this.hasAnyEnabledRule()) {
        if (this.observer) {
          this.observer.disconnect();
          this.observer = null;
        }
        return;
      }

      if (this.observer) {
        return;
      }

      if (!document.body) {
        if (!this.waitingForBody) {
          this.waitingForBody = true;
          document.addEventListener(
            "DOMContentLoaded",
            () => {
              this.waitingForBody = false;
              this.updateObserverState();
              this.applyActiveRules();
            },
            { once: true },
          );
        }
        return;
      }

      this.observer = new MutationObserver((mutations) => {
        if (!this.hasAnyEnabledRule()) {
          return;
        }
        const hasRelevantMutation = mutations.some(
          (mutation) =>
            mutation.type === "childList" &&
            mutation.addedNodes.length > 0 &&
            !isOwnInjectedMutation(mutation),
        );
        if (hasRelevantMutation) {
          this.debouncedMutate();
        }
      });

      this.observer.observe(document.body, {
        childList: true,
        subtree: true,
      });
    }

    teardown() {
      if (this.observer) {
        this.observer.disconnect();
        this.observer = null;
      }
      this.syncStudioThemeObserver(false);
    }
  }

  root.UICustomizer = UICustomizer;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { UICustomizer };
  }
})();
