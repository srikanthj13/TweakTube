(() => {
  "use strict";

  const root = (globalThis.TweakTube = globalThis.TweakTube || {});

  const SVG_NS = "http://www.w3.org/2000/svg";
  const BOOTSTRAP_TIMEOUT_MS = 15000;
  const HIDDEN_LOGO_ATTR = "data-tweaktube-hidden-logo";

  const PLAY_ICON_PATHS = [
    {
      d: "M27.9704 3.12324C27.6411 1.89323 26.6745 0.926623 25.4445 0.597366C23.2173 2.24288e-07 14.2827 0 14.2827 0C14.2827 0 5.34807 2.24288e-07 3.12088 0.597366C1.89323 0.926623 0.924271 1.89323 0.595014 3.12324C-2.8036e-07 5.35042 0 10 0 10C0 10 -1.57002e-06 14.6496 0.597364 16.8768C0.926621 18.1068 1.89323 19.0734 3.12324 19.4026C5.35042 20 14.285 20 14.285 20C14.285 20 23.2197 20 25.4468 19.4026C26.6769 19.0734 27.6435 18.1068 27.9727 16.8768C28.5701 14.6496 28.5701 10 28.5701 10C28.5701 10 28.5677 5.35042 27.9704 3.12324Z",
      fill: "#FF0000",
    },
    {
      d: "M11.4275 14.2854L18.8475 10.0004L11.4275 5.71533V14.2854Z",
      fill: "white",
    },
  ];

  const WORDMARK_PATHS = [
    "M40.0566 6.34524V7.03668C40.0566 10.4915 38.5255 12.5118 35.1742 12.5118H34.6638V18.5583H31.9263V1.42285H35.414C38.6078 1.42285 40.0566 2.7728 40.0566 6.34524ZM37.1779 6.59218C37.1779 4.09924 36.7287 3.50658 35.1765 3.50658H34.6662V10.4727H35.1365C36.6064 10.4727 37.1803 9.40968 37.1803 7.10253L37.1779 6.59218Z",
    "M46.5336 5.8345L46.3901 9.08238C45.2259 8.83779 44.264 9.02123 43.836 9.77382V18.5579H41.1196V6.0391H43.2857L43.5303 8.75312H43.6337C43.9183 6.77288 44.8379 5.771 46.0232 5.771C46.1949 5.7757 46.3666 5.79687 46.5336 5.8345Z",
    "M49.6567 13.2456V13.8782C49.6567 16.0842 49.779 16.8415 50.7198 16.8415C51.6182 16.8415 51.8228 16.1501 51.8439 14.7178L54.2734 14.8613C54.4568 17.5565 53.0481 18.763 50.6586 18.763C47.7588 18.763 46.9004 16.8627 46.9004 13.4126V11.223C46.9004 7.58707 47.8599 5.80908 50.7409 5.80908C53.6407 5.80908 54.3769 7.32131 54.3769 11.0984V13.2456H49.6567ZM49.6567 10.6703V11.5687H51.7193V10.675C51.7193 8.37258 51.5547 7.71172 50.6821 7.71172C49.8096 7.71172 49.6567 8.38669 49.6567 10.675V10.6703Z",
    "M68.4103 9.09902V18.5557H65.5928V9.30834C65.5928 8.28764 65.327 7.77729 64.7132 7.77729C64.2216 7.77729 63.7724 8.06186 63.4667 8.59338C63.4832 8.76271 63.4902 8.93439 63.4879 9.10373V18.5605H60.668V9.30834C60.668 8.28764 60.4022 7.77729 59.7884 7.77729C59.2969 7.77729 58.8665 8.06186 58.5631 8.57456V18.5628H55.7456V6.03929H57.9728L58.2221 7.63383H58.2621C58.8947 6.42969 59.9178 5.77588 61.1219 5.77588C62.3072 5.77588 62.9799 6.36854 63.288 7.43157C63.9418 6.34973 64.9225 5.77588 66.0443 5.77588C67.7564 5.77588 68.4103 7.00119 68.4103 9.09902Z",
    "M69.8191 2.8338C69.8191 1.4862 70.3106 1.09814 71.3501 1.09814C72.4132 1.09814 72.8812 1.54734 72.8812 2.8338C72.8812 4.22373 72.4108 4.57181 71.3501 4.57181C70.3106 4.56945 69.8191 4.22138 69.8191 2.8338ZM69.9837 6.03935H72.6789V18.5629H69.9837V6.03935Z",
    "M81.891 6.03955V18.5631H79.6849L79.4403 17.032H79.3792C78.7466 18.2573 77.827 18.7677 76.684 18.7677C75.0095 18.7677 74.2522 17.7046 74.2522 15.3975V6.0419H77.0697V15.2352C77.0697 16.3382 77.3002 16.7874 77.867 16.7874C78.3844 16.7663 78.8477 16.4582 79.0688 15.9902V6.0419H81.891V6.03955Z",
    "M96.1901 9.09893V18.5557H93.3726V9.30825C93.3726 8.28755 93.1068 7.7772 92.493 7.7772C92.0015 7.7772 91.5523 8.06177 91.2465 8.59329C91.263 8.76027 91.2701 8.9296 91.2677 9.09893V18.5557H88.4502V9.30825C88.4502 8.28755 88.1845 7.7772 87.5706 7.7772C87.0791 7.7772 86.6487 8.06177 86.3453 8.57447V18.5627H83.5278V6.0392H85.7527L85.9973 7.63139H86.0372C86.6699 6.42725 87.6929 5.77344 88.8971 5.77344C90.0824 5.77344 90.755 6.3661 91.0631 7.42913C91.7169 6.34729 92.6976 5.77344 93.8194 5.77344C95.541 5.77579 96.1901 7.0011 96.1901 9.09893Z",
    "M40.0566 6.34524V7.03668C40.0566 10.4915 38.5255 12.5118 35.1742 12.5118H34.6638V18.5583H31.9263V1.42285H35.414C38.6078 1.42285 40.0566 2.7728 40.0566 6.34524ZM37.1779 6.59218C37.1779 4.09924 36.7287 3.50658 35.1765 3.50658H34.6662V10.4727H35.1365C36.6064 10.4727 37.1803 9.40968 37.1803 7.10253L37.1779 6.59218Z",
  ];

  let enabled = false;
  let logoPrototype = null;
  let bootstrapObserver = null;
  let bootstrapTimer = null;
  let syncScheduled = false;
  let listenersAttached = false;
  let observedRenderers = new WeakSet();

  /**
   * Build the exact <nice-logo> element programmatically to avoid innerHTML
   * and comply with YouTube's Trusted Types CSP.
   */
  function createNiceLogo(assignPrimaryId) {
    if (!logoPrototype) {
      const container = document.createElement("nice-logo");
      container.className = "style-scope ytd-topbar-logo-renderer";

      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("viewBox", "0 0 97 20");
      svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
      svg.setAttribute("focusable", "false");
      svg.setAttribute("class", "style-scope yt-icon");
      svg.setAttribute(
        "style",
        "pointer-events: none; display: block; width: 100%; height: 100%;",
      );

      const outerGroup = document.createElementNS(SVG_NS, "g");
      outerGroup.setAttribute("viewBox", "0 0 97 20");
      outerGroup.setAttribute("preserveAspectRatio", "xMidYMid meet");
      outerGroup.setAttribute("class", "style-scope yt-icon");

      const playGroup = document.createElementNS(SVG_NS, "g");
      playGroup.setAttribute("class", "style-scope yt-icon");
      for (const spec of PLAY_ICON_PATHS) {
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("d", spec.d);
        path.setAttribute("fill", spec.fill);
        path.setAttribute("class", "style-scope yt-icon");
        playGroup.appendChild(path);
      }

      const wordmarkGroup = document.createElementNS(SVG_NS, "g");
      wordmarkGroup.setAttribute("id", "youtube-red-paths");
      wordmarkGroup.setAttribute("class", "style-scope yt-icon");
      for (const d of WORDMARK_PATHS) {
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("d", d);
        path.setAttribute("class", "style-scope yt-icon");
        wordmarkGroup.appendChild(path);
      }

      outerGroup.appendChild(playGroup);
      outerGroup.appendChild(wordmarkGroup);
      svg.appendChild(outerGroup);
      container.appendChild(svg);
      logoPrototype = container;
    }

    const clone = logoPrototype.cloneNode(true);
    if (assignPrimaryId && !document.getElementById("tweaktube-premium-logo")) {
      clone.id = "tweaktube-premium-logo";
    }
    return clone;
  }

  /**
   * Hide any unreplaced #logo-icon reversibly (excluding hidden yoodle slots)
   * and insert <nice-logo> alongside it.
   */
  function replaceLogoInRoot(targetRoot, isPrimary) {
    if (!enabled) {
      return;
    }
    const icons = targetRoot.querySelectorAll("#logo-icon");
    for (const icon of icons) {
      if (icon.closest("ytd-yoodle-renderer")) {
        continue;
      }
      const parent = icon.parentElement;
      if (!parent) {
        continue;
      }
      if (!parent.querySelector("nice-logo")) {
        icon.after(createNiceLogo(isPrimary));
      }
      icon.setAttribute(HIDDEN_LOGO_ATTR, "true");
      icon.setAttribute("aria-hidden", "true");
    }
  }

  function restoreOriginalLogos() {
    const niceLogos = document.querySelectorAll("nice-logo");
    for (const logo of niceLogos) {
      logo.remove();
    }

    const hiddenIcons = document.querySelectorAll(`[${HIDDEN_LOGO_ATTR}="true"]`);
    for (const icon of hiddenIcons) {
      icon.removeAttribute(HIDDEN_LOGO_ATTR);
      icon.removeAttribute("aria-hidden");
    }
  }

  const rendererObserver = new MutationObserver((mutations) => {
    if (!enabled) {
      return;
    }
    const dirtyRenderers = new Set();
    for (const mutation of mutations) {
      if (mutation.type !== "childList" || mutation.addedNodes.length === 0) {
        continue;
      }
      const targetEl =
        mutation.target.nodeType === 1
          ? mutation.target
          : mutation.target.parentElement;
      if (!targetEl || targetEl.closest("nice-logo")) {
        continue;
      }
      const renderer = targetEl.closest("ytd-topbar-logo-renderer");
      if (renderer) {
        dirtyRenderers.add(renderer);
      }
    }
    for (const renderer of dirtyRenderers) {
      replaceLogoInRoot(renderer, Boolean(renderer.closest("ytd-masthead")));
    }
  });

  function observeRenderer(renderer) {
    if (observedRenderers.has(renderer)) {
      return;
    }
    observedRenderers.add(renderer);
    rendererObserver.observe(renderer, { childList: true, subtree: true });
  }

  function hasMastheadPremiumLogo() {
    return Boolean(
      document.querySelector("ytd-masthead ytd-topbar-logo-renderer nice-logo"),
    );
  }

  function syncLogos() {
    syncScheduled = false;
    if (!enabled) {
      return false;
    }

    const renderers = document.querySelectorAll("ytd-topbar-logo-renderer");
    if (renderers.length === 0) {
      const fallbackIcon = document.getElementById("logo-icon");
      if (
        fallbackIcon &&
        !fallbackIcon.closest("ytd-yoodle-renderer") &&
        fallbackIcon.parentElement
      ) {
        if (!fallbackIcon.parentElement.querySelector("nice-logo")) {
          fallbackIcon.after(createNiceLogo(true));
        }
        fallbackIcon.setAttribute(HIDDEN_LOGO_ATTR, "true");
        fallbackIcon.setAttribute("aria-hidden", "true");
      }
      return hasMastheadPremiumLogo();
    }

    for (const renderer of renderers) {
      observeRenderer(renderer);
      replaceLogoInRoot(renderer, Boolean(renderer.closest("ytd-masthead")));
    }

    if (hasMastheadPremiumLogo()) {
      stopBootstrapObserver();
      return true;
    }
    return false;
  }

  function scheduleSync() {
    if (!enabled || syncScheduled) {
      return;
    }
    syncScheduled = true;
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(syncLogos);
    } else {
      setTimeout(syncLogos, 0);
    }
  }

  function stopBootstrapObserver() {
    if (bootstrapObserver) {
      bootstrapObserver.disconnect();
      bootstrapObserver = null;
    }
    if (bootstrapTimer) {
      clearTimeout(bootstrapTimer);
      bootstrapTimer = null;
    }
  }

  function startBootstrapObserver() {
    if (!enabled || bootstrapObserver || hasMastheadPremiumLogo()) {
      return;
    }
    const target = document.body || document.documentElement;
    if (!target) {
      return;
    }

    bootstrapObserver = new MutationObserver(() => {
      scheduleSync();
    });
    bootstrapObserver.observe(target, { childList: true, subtree: true });

    bootstrapTimer = setTimeout(stopBootstrapObserver, BOOTSTRAP_TIMEOUT_MS);
  }

  function handleNavigateFinish() {
    if (!enabled) {
      return;
    }
    if (!syncLogos()) {
      startBootstrapObserver();
    }
  }

  function handleDocumentClick(event) {
    if (!enabled) {
      return;
    }
    const target = event.target;
    if (
      target &&
      target.nodeType === 1 &&
      typeof target.closest === "function" &&
      target.closest("#guide-button")
    ) {
      scheduleSync();
    }
  }

  function handlePageShow(event) {
    if (!enabled) {
      return;
    }
    if (event.persisted || !hasMastheadPremiumLogo()) {
      if (!syncLogos()) {
        startBootstrapObserver();
      }
    }
  }

  function attachListeners() {
    if (listenersAttached) {
      return;
    }
    listenersAttached = true;
    document.addEventListener("yt-navigate-finish", handleNavigateFinish);
    document.addEventListener("click", handleDocumentClick, {
      capture: true,
      passive: true,
    });
    window.addEventListener("pageshow", handlePageShow);
  }

  function teardown() {
    enabled = false;
    syncScheduled = false;
    stopBootstrapObserver();
    rendererObserver.disconnect();
    observedRenderers = new WeakSet();
    restoreOriginalLogos();
  }

  function setEnabled(nextEnabled) {
    const normalized = Boolean(nextEnabled);
    if (normalized) {
      attachListeners();
      enabled = true;
      if (!syncLogos()) {
        startBootstrapObserver();
      }
    } else {
      teardown();
    }
  }

  root.premiumBranding = {
    setEnabled,
    sync: syncLogos,
    teardown,
    isEnabled: () => enabled,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = root.premiumBranding;
  }
})();
