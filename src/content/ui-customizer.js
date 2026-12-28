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
  const MUTATION_DEBOUNCE_MS = 100;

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

    syncStudioButton(show) {
      const existing = document.getElementById(STUDIO_BUTTON_ID);
      if (!show) {
        if (existing) {
          existing.remove();
        }
        return;
      }

      if (existing) {
        return;
      }

      const headerButtons = document.querySelector("ytd-masthead div#buttons");
      if (!headerButtons) {
        return;
      }

      const anchor = document.createElement("a");
      anchor.setAttribute("href", "https://studio.youtube.com/");
      anchor.setAttribute("id", STUDIO_BUTTON_ID);
      anchor.setAttribute("title", "YouTube Studio");
      anchor.setAttribute("aria-label", "YouTube Studio");
      anchor.setAttribute(
        "style",
        "margin-right: 8px; color: var(--yt-spec-text-primary, currentColor);",
      );

      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("fill", "currentColor");
      svg.setAttribute("width", "24");
      svg.setAttribute("height", "24");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute(
        "style",
        "pointer-events: none; display: inherit; width: 100%; height: 100%;",
      );

      const path = document.createElementNS(svgNS, "path");
      path.setAttribute(
        "d",
        "M10 9.35 15 12l-5 2.65ZM12 3a.73.73 0 00-.31.06L4.3 7.28a.79.79 0 00-.3.52v8.4a.79.79 0 00.3.52l7.39 4.22a.83.83 0 00.62 0l7.39-4.22a.79.79 0 00.3-.52V7.8a.79.79 0 00-.3-.52l-7.39-4.22A.73.73 0 0012 3m0-1a1.6 1.6 0 01.8.19l7.4 4.22A1.77 1.77 0 0121 7.8v8.4a1.77 1.77 0 01-.8 1.39l-7.4 4.22a1.78 1.78 0 01-1.6 0l-7.4-4.22A1.77 1.77 0 013 16.2V7.8a1.77 1.77 0 01.8-1.39l7.4-4.22A1.6 1.6 0 0112 2Zm0 4a.42.42 0 00-.17 0l-4.7 2.8a.59.59 0 00-.13.39v5.61a.65.65 0 00.13.37l4.7 2.8A.42.42 0 0012 18a.34.34 0 00.17 0l4.7-2.81a.56.56 0 00.13-.39V9.19a.62.62 0 00-.13-.37L12.17 6A.34.34 0 0012 6m0-1a1.44 1.44 0 01.69.17L17.39 8A1.46 1.46 0 0118 9.19v5.61a1.46 1.46 0 01-.61 1.2l-4.7 2.81A1.44 1.44 0 0112 19a1.44 1.44 0 01-.68-.17L6.62 16A1.47 1.47 0 016 14.8V9.19A1.47 1.47 0 016.62 8l4.7-2.8A1.4 1.4 0 0112 5Z",
      );
      svg.appendChild(path);

      const div = document.createElement("div");
      div.setAttribute(
        "style",
        "width: 24px; height: 24px; display: block; fill: currentcolor;",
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
        "display: inline-block; vertical-align: middle; justify-items: center; color: inherit; outline: none; background: none; margin: 0; border: none; padding: 0; width: 100%; height: 100%; line-height: 0; cursor: pointer;",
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
    }
  }

  root.UICustomizer = UICustomizer;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { UICustomizer };
  }
})();
