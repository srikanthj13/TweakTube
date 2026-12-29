(() => {
  "use strict";

  const root = (globalThis.TweakTube = globalThis.TweakTube || {});

  const OVERLAY_ID = "tweaktube-immersive-search";
  const ACTIVE_CLASS = "tt-immersive-search-active";
  const OPEN_CLASS = "is-open";
  const CLOSING_CLASS = "is-closing";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const CLOSE_FALLBACK_MS = 280;
  const CLEAR_PENDING_MS = 350;

  const SEARCH_INPUT_SELECTOR = [
    'yt-searchbox input[name="search_query"]',
    'ytd-searchbox input[name="search_query"]',
    'form[action="/results"] input[name="search_query"]',
    'input#search[name="search_query"]',
  ].join(", ");

  const SEARCH_CONTAINER_SELECTOR = "yt-searchbox, ytd-searchbox, form";
  const CLEAR_BUTTON_SELECTOR = [
    "button.ytSearchboxComponentClearButton",
    ".ytSearchboxComponentClearButton",
    ".ytSearchboxComponentClearButtonWrapper button",
    "#search-clear-button button",
    "#search-clear-button",
    'button[aria-label="Clear search query"]',
    'button[aria-label*="Clear" i]',
  ].join(", ");
  const SEARCH_SUBMIT_SELECTOR = [
    'button[type="submit"]',
    "button.ytSearchboxComponentSearchButton",
    "button#search-icon-legacy",
  ].join(", ");

  let enabled = false;
  let listenersAttached = false;
  let isOpen = false;
  let isClosing = false;
  let isRestoringFocus = false;
  let submitLocked = false;
  let isDispatchingSubmit = false;
  let unlockKeyListenerAttached = false;
  let clearPending = false;
  let pendingClearInput = null;
  let backdropPressStarted = false;

  let overlayEl = null;
  let backdropEl = null;
  let surfaceEl = null;
  let overlayInputEl = null;
  let overlaySubmitBtnEl = null;
  let sourceInputEl = null;

  let openRaf1 = null;
  let openRaf2 = null;
  let closeTimer = null;
  let clearPendingTimer = null;
  let clearOpenTimer = null;
  let pendingCloseCleanup = null;
  let keydownAttached = false;

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function prefersReducedMotion() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    try {
      return Boolean(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch {
      return false;
    }
  }

  function getSearchInputFromTarget(target) {
    if (!target || target.nodeType !== 1) {
      return null;
    }
    if (overlayEl && typeof overlayEl.contains === "function" && overlayEl.contains(target)) {
      return null;
    }
    if (typeof target.matches === "function" && target.matches(SEARCH_INPUT_SELECTOR)) {
      return target;
    }
    if (typeof target.closest === "function") {
      const matched = target.closest(SEARCH_INPUT_SELECTOR);
      if (matched) {
        return matched;
      }
    }
    return null;
  }

  function getSearchContainer(input) {
    if (!input) {
      return null;
    }
    if (typeof input.closest === "function") {
      return input.closest(SEARCH_CONTAINER_SELECTOR) || input;
    }
    return input;
  }

  function getClearButtonFromTarget(target) {
    if (!target || target.nodeType !== 1) {
      return null;
    }
    if (overlayEl && typeof overlayEl.contains === "function" && overlayEl.contains(target)) {
      return null;
    }
    let clearBtn = null;
    if (typeof target.matches === "function" && target.matches(CLEAR_BUTTON_SELECTOR)) {
      clearBtn = target;
    } else if (typeof target.closest === "function") {
      clearBtn = target.closest(CLEAR_BUTTON_SELECTOR);
    }
    if (!clearBtn) {
      return null;
    }
    if (typeof clearBtn.closest === "function" && !clearBtn.closest(SEARCH_CONTAINER_SELECTOR)) {
      return null;
    }
    return clearBtn;
  }

  function getSearchInputInContainer(el) {
    const container =
      el && typeof el.closest === "function"
        ? el.closest(SEARCH_CONTAINER_SELECTOR)
        : null;
    if (container && typeof container.querySelector === "function") {
      const matched = container.querySelector('input[name="search_query"], input#search');
      if (matched) {
        return matched;
      }
    }
    if (pendingClearInput && pendingClearInput.isConnected !== false) {
      return pendingClearInput;
    }
    return typeof document !== "undefined" && typeof document.querySelector === "function"
      ? document.querySelector(SEARCH_INPUT_SELECTOR)
      : null;
  }

  function clearPendingState() {
    if (clearPendingTimer !== null) {
      clearTimeout(clearPendingTimer);
      clearPendingTimer = null;
    }
    if (clearOpenTimer !== null) {
      clearTimeout(clearOpenTimer);
      clearOpenTimer = null;
    }
    clearPending = false;
    pendingClearInput = null;
  }

  function markClearPending(clearBtn) {
    if (clearPendingTimer !== null) {
      clearTimeout(clearPendingTimer);
    }
    clearPending = true;
    pendingClearInput = getSearchInputInContainer(clearBtn);
    clearPendingTimer = setTimeout(() => {
      clearPendingTimer = null;
      clearPending = false;
      pendingClearInput = null;
    }, CLEAR_PENDING_MS);
  }

  function getElementRect(el) {
    if (!el || typeof el.getBoundingClientRect !== "function") {
      return null;
    }
    try {
      const rect = el.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) {
        return null;
      }
      return rect;
    } catch {
      return null;
    }
  }

  function setNativeInputValue(input, value) {
    if (!input) {
      return;
    }
    const nextValue = String(value);
    const proto =
      typeof HTMLInputElement !== "undefined" ? HTMLInputElement.prototype : null;
    const descriptor = proto
      ? Object.getOwnPropertyDescriptor(proto, "value")
      : null;
    if (descriptor && typeof descriptor.set === "function") {
      descriptor.set.call(input, nextValue);
    } else {
      input.value = nextValue;
    }
  }

  function dispatchValueEvents(input) {
    if (!input || typeof input.dispatchEvent !== "function") {
      return;
    }
    if (typeof Event === "function") {
      input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      input.dispatchEvent({ type: "input", bubbles: true });
      input.dispatchEvent({ type: "change", bubbles: true });
    }
  }

  function syncValueToSource(input, value, emitEvents) {
    if (!input || input.isConnected === false) {
      return;
    }
    if (input.value !== value) {
      setNativeInputValue(input, value);
      if (emitEvents) {
        dispatchValueEvents(input);
      }
    } else if (emitEvents) {
      dispatchValueEvents(input);
    }
  }

  function focusSafely(el) {
    if (!el || typeof el.focus !== "function") {
      return;
    }
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
  }

  function applyFlipOffsets(sourceEl, targetEl) {
    if (!targetEl || !targetEl.style || typeof targetEl.style.setProperty !== "function") {
      return;
    }
    const sourceRect = getElementRect(getSearchContainer(sourceEl));
    const targetRect = getElementRect(targetEl);
    if (!sourceRect) {
      targetEl.style.setProperty("--tt-is-dx", "0px");
      targetEl.style.setProperty("--tt-is-dy", "-16px");
      targetEl.style.setProperty("--tt-is-sx", "0.92");
      targetEl.style.setProperty("--tt-is-sy", "0.85");
      return;
    }

    // Prefer untransformed layout metrics so initial FLIP deltas match the resting box.
    const targetWidth = targetEl.offsetWidth || (targetRect ? targetRect.width : 0);
    const targetHeight = targetEl.offsetHeight || (targetRect ? targetRect.height : 0);
    if (targetWidth <= 0 || targetHeight <= 0) {
      targetEl.style.setProperty("--tt-is-dx", "0px");
      targetEl.style.setProperty("--tt-is-dy", "-16px");
      targetEl.style.setProperty("--tt-is-sx", "0.92");
      targetEl.style.setProperty("--tt-is-sy", "0.85");
      return;
    }

    const hasLayoutPosition = targetEl.offsetWidth > 0 && targetEl.offsetHeight > 0;
    const targetCenterX = hasLayoutPosition
      ? targetEl.offsetLeft
      : targetRect.left + targetRect.width / 2;
    const targetCenterY = hasLayoutPosition
      ? targetEl.offsetTop + targetHeight / 2
      : targetRect.top + targetRect.height / 2;

    const dx = sourceRect.left + sourceRect.width / 2 - targetCenterX;
    const dy = sourceRect.top + sourceRect.height / 2 - targetCenterY;
    const sx = clamp(sourceRect.width / targetWidth, 0.35, 1.25);
    const sy = clamp(sourceRect.height / targetHeight, 0.45, 1.25);

    targetEl.style.setProperty("--tt-is-dx", `${Math.round(dx * 100) / 100}px`);
    targetEl.style.setProperty("--tt-is-dy", `${Math.round(dy * 100) / 100}px`);
    targetEl.style.setProperty("--tt-is-sx", String(Math.round(sx * 1000) / 1000));
    targetEl.style.setProperty("--tt-is-sy", String(Math.round(sy * 1000) / 1000));
  }

  function cancelPendingFrames() {
    const cancelRaf =
      typeof cancelAnimationFrame === "function" ? cancelAnimationFrame : null;
    if (openRaf1 !== null) {
      if (cancelRaf) cancelRaf(openRaf1);
      openRaf1 = null;
    }
    if (openRaf2 !== null) {
      if (cancelRaf) cancelRaf(openRaf2);
      openRaf2 = null;
    }
  }

  function clearCloseTimer() {
    if (closeTimer !== null) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  }

  function cancelPendingClose() {
    clearCloseTimer();
    if (pendingCloseCleanup) {
      const cleanup = pendingCloseCleanup;
      pendingCloseCleanup = null;
      cleanup();
    }
  }

  function handleSubmitUnlockKeyDown(event) {
    if (!submitLocked) {
      detachUnlockKeyListener();
      return;
    }
    if (isClosing || isDispatchingSubmit) {
      return;
    }
    if (event && (event.key === "/" || event.key === "Tab")) {
      clearSubmitLock();
    }
  }

  function attachUnlockKeyListener() {
    if (unlockKeyListenerAttached) {
      return;
    }
    unlockKeyListenerAttached = true;
    document.addEventListener("keydown", handleSubmitUnlockKeyDown, true);
  }

  function detachUnlockKeyListener() {
    if (!unlockKeyListenerAttached) {
      return;
    }
    unlockKeyListenerAttached = false;
    if (typeof document.removeEventListener === "function") {
      document.removeEventListener("keydown", handleSubmitUnlockKeyDown, true);
    }
  }

  function clearSubmitLock() {
    submitLocked = false;
    detachUnlockKeyListener();
  }

  function lockForSubmitNavigation() {
    submitLocked = true;
    attachUnlockKeyListener();
  }

  function syncSubmitButtonState() {
    if (!overlaySubmitBtnEl) {
      return;
    }
    const rawValue =
      overlayInputEl && typeof overlayInputEl.value === "string"
        ? overlayInputEl.value
        : "";
    const hasQuery = rawValue.trim().length > 0;
    overlaySubmitBtnEl.disabled = !hasQuery;
    if (overlaySubmitBtnEl.classList) {
      if (hasQuery) {
        overlaySubmitBtnEl.classList.add("is-visible");
      } else {
        overlaySubmitBtnEl.classList.remove("is-visible");
      }
    }
    if (hasQuery) {
      overlaySubmitBtnEl.removeAttribute("aria-hidden");
      overlaySubmitBtnEl.setAttribute("tabindex", "0");
    } else {
      overlaySubmitBtnEl.setAttribute("aria-hidden", "true");
      overlaySubmitBtnEl.setAttribute("tabindex", "-1");
    }
  }

  function setRootActiveClass(active) {
    const docEl = document && document.documentElement;
    if (!docEl || !docEl.classList) {
      return;
    }
    if (active) {
      docEl.classList.add(ACTIVE_CLASS);
    } else {
      docEl.classList.remove(ACTIVE_CLASS);
    }
  }

  function stopEventPropagation(event) {
    if (event && typeof event.stopPropagation === "function") {
      event.stopPropagation();
    }
  }

  function buildOverlay() {
    const container = document.createElement("div");
    container.id = OVERLAY_ID;
    container.setAttribute("role", "dialog");
    container.setAttribute("aria-modal", "true");
    container.setAttribute("aria-label", "Search YouTube");

    const backdrop = document.createElement("div");
    backdrop.className = "tt-is-backdrop";
    backdrop.setAttribute("data-tt-is-backdrop", "true");

    const surface = document.createElement("div");
    surface.className = "tt-is-surface";

    const form = document.createElement("form");
    form.className = "tt-is-form";
    form.setAttribute("action", "/results");
    form.setAttribute("method", "get");
    form.setAttribute("role", "search");

    const input = document.createElement("input");
    input.className = "tt-is-input";
    input.setAttribute("type", "text");
    input.setAttribute("name", "search_query");
    input.setAttribute("placeholder", "Search");
    input.setAttribute("autocomplete", "off");
    input.setAttribute("autocapitalize", "none");
    input.setAttribute("spellcheck", "false");
    input.setAttribute("enterkeyhint", "search");
    input.setAttribute("aria-label", "Search");

    const submitBtn = document.createElement("button");
    submitBtn.className = "tt-is-submit";
    submitBtn.setAttribute("type", "submit");
    submitBtn.setAttribute("aria-label", "Search");
    submitBtn.setAttribute("title", "Search");
    submitBtn.setAttribute("aria-hidden", "true");
    submitBtn.setAttribute("tabindex", "-1");
    submitBtn.disabled = true;

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.75");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const circle = document.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", "10.5");
    circle.setAttribute("cy", "10.5");
    circle.setAttribute("r", "6.75");

    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", "M15.6 15.6L20.5 20.5");

    svg.appendChild(circle);
    svg.appendChild(path);
    submitBtn.appendChild(svg);

    form.appendChild(input);
    form.appendChild(submitBtn);
    surface.appendChild(form);
    container.appendChild(backdrop);
    container.appendChild(surface);

    backdrop.addEventListener("pointerdown", (event) => {
      if (event.target === backdrop) {
        backdropPressStarted = true;
      }
      if (typeof event.preventDefault === "function") event.preventDefault();
      stopEventPropagation(event);
    });

    backdrop.addEventListener("mousedown", (event) => {
      if (event.target === backdrop) {
        backdropPressStarted = true;
      }
      if (typeof event.preventDefault === "function") event.preventDefault();
      stopEventPropagation(event);
    });

    backdrop.addEventListener("click", (event) => {
      if (typeof event.preventDefault === "function") event.preventDefault();
      stopEventPropagation(event);
      if (event.target === backdrop && backdropPressStarted) {
        backdropPressStarted = false;
        close({ restoreFocus: false });
      }
    });

    surface.addEventListener("click", (event) => {
      stopEventPropagation(event);
      const clickedSubmit =
        submitBtn &&
        typeof submitBtn.contains === "function" &&
        submitBtn.contains(event.target);
      if (event.target !== input && !clickedSubmit) {
        focusSafely(input);
      }
    });

    input.addEventListener("input", syncSubmitButtonState);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (typeof event.preventDefault === "function") event.preventDefault();
        stopEventPropagation(event);
        close({ restoreFocus: true });
        return;
      }
      // Prevent YouTube global shortcuts (k, f, space, /, j, l, m) while typing.
      stopEventPropagation(event);
    });

    input.addEventListener("keyup", stopEventPropagation);
    input.addEventListener("keypress", stopEventPropagation);
    submitBtn.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (typeof event.preventDefault === "function") event.preventDefault();
        stopEventPropagation(event);
        close({ restoreFocus: true });
        return;
      }
      // Keep Space/Enter on the submit button from hitting YouTube watch shortcuts.
      stopEventPropagation(event);
    });
    submitBtn.addEventListener("keyup", stopEventPropagation);
    form.addEventListener("submit", handleFormSubmit);

    return { container, backdrop, surface, input, submitBtn };
  }

  function submitOriginalSearch(sourceInput, trimmedQuery) {
    if (sourceInput && sourceInput.isConnected !== false) {
      syncValueToSource(sourceInput, trimmedQuery, true);

      const form =
        sourceInput.form ||
        (typeof sourceInput.closest === "function"
          ? sourceInput.closest("form")
          : null);

      if (form) {
        const submitBtn =
          typeof form.querySelector === "function"
            ? form.querySelector(SEARCH_SUBMIT_SELECTOR)
            : null;

        if (typeof form.requestSubmit === "function") {
          try {
            if (submitBtn) {
              form.requestSubmit(submitBtn);
            } else {
              form.requestSubmit();
            }
            return;
          } catch {
            // Fall through to click/submit if requestSubmit rejects.
          }
        }

        if (submitBtn && typeof submitBtn.click === "function") {
          submitBtn.click();
          return;
        }

        if (typeof form.submit === "function") {
          form.submit();
          return;
        }
      }
    }

    if (typeof window !== "undefined" && window.location) {
      const origin =
        window.location.origin && window.location.origin !== "null"
          ? window.location.origin
          : "https://www.youtube.com";
      const targetUrl = `${origin}/results?search_query=${encodeURIComponent(trimmedQuery)}`;
      if (typeof window.location.assign === "function") {
        window.location.assign(targetUrl);
      } else {
        window.location.href = targetUrl;
      }
    }
  }

  function handleFormSubmit(event) {
    if (event && typeof event.preventDefault === "function") {
      event.preventDefault();
    }
    stopEventPropagation(event);

    if (isClosing || submitLocked || isDispatchingSubmit) {
      return;
    }

    const rawValue = overlayInputEl ? overlayInputEl.value : "";
    const trimmed = rawValue.trim();
    if (!trimmed) {
      focusSafely(overlayInputEl);
      return;
    }

    const activeSource = sourceInputEl;
    if (overlayInputEl && typeof overlayInputEl.blur === "function") {
      overlayInputEl.blur();
    }

    // Lock this session against focus/navigation reopen until the user
    // intentionally interacts with search again, and start closing immediately.
    lockForSubmitNavigation();
    close({ restoreFocus: false, syncValue: false });
    isDispatchingSubmit = true;
    try {
      submitOriginalSearch(activeSource, trimmed);
    } finally {
      isDispatchingSubmit = false;
    }
  }

  function handleActiveKeyDown(event) {
    if (!isOpen) {
      return;
    }
    if (event.key === "Escape") {
      if (typeof event.preventDefault === "function") event.preventDefault();
      stopEventPropagation(event);
      close({ restoreFocus: true });
    }
  }

  function attachKeydownListener() {
    if (keydownAttached) {
      return;
    }
    keydownAttached = true;
    document.addEventListener("keydown", handleActiveKeyDown, true);
  }

  function detachKeydownListener() {
    if (!keydownAttached) {
      return;
    }
    keydownAttached = false;
    if (typeof document.removeEventListener === "function") {
      document.removeEventListener("keydown", handleActiveKeyDown, true);
    }
  }

  function finalizeTeardown({ restoreFocus, previousSource, syncValue, draftValue }) {
    cancelPendingFrames();
    cancelPendingClose();
    detachKeydownListener();

    if (overlayEl && typeof overlayEl.remove === "function") {
      overlayEl.remove();
    }
    overlayEl = null;
    backdropEl = null;
    surfaceEl = null;
    overlayInputEl = null;
    overlaySubmitBtnEl = null;
    sourceInputEl = null;
    backdropPressStarted = false;
    isOpen = false;
    isClosing = false;

    setRootActiveClass(false);

    if (syncValue && previousSource && previousSource.isConnected !== false) {
      syncValueToSource(previousSource, draftValue, false);
    }

    if (restoreFocus && previousSource && previousSource.isConnected !== false) {
      isRestoringFocus = true;
      try {
        focusSafely(previousSource);
      } finally {
        isRestoringFocus = false;
      }
    }
  }

  function open(targetInput, options = {}) {
    if (!enabled || submitLocked || isDispatchingSubmit || isRestoringFocus) {
      return;
    }
    if (typeof document === "undefined" || !document.body) {
      return;
    }

    const { forceEmpty = false } = options;
    const input = targetInput || document.querySelector(SEARCH_INPUT_SELECTOR);
    if (!input) {
      return;
    }

    const existingValue = forceEmpty
      ? ""
      : typeof input.value === "string"
        ? input.value
        : "";

    if (isOpen && overlayEl && overlayInputEl) {
      sourceInputEl = input;
      if (forceEmpty) {
        overlayInputEl.value = "";
        syncSubmitButtonState();
      }
      if (isClosing) {
        cancelPendingClose();
        isClosing = false;
        overlayEl.classList.remove(CLOSING_CLASS);
        overlayEl.classList.add(OPEN_CLASS);
      }
      focusSafely(overlayInputEl);
      return;
    }

    cancelPendingFrames();
    cancelPendingClose();

    const stale = document.getElementById(OVERLAY_ID);
    if (stale && typeof stale.remove === "function") {
      stale.remove();
    }

    sourceInputEl = input;
    backdropPressStarted = false;
    isOpen = true;
    isClosing = false;

    const parts = buildOverlay();
    overlayEl = parts.container;
    backdropEl = parts.backdrop;
    surfaceEl = parts.surface;
    overlayInputEl = parts.input;
    overlaySubmitBtnEl = parts.submitBtn;

    overlayInputEl.value = existingValue;
    syncSubmitButtonState();
    setRootActiveClass(true);
    document.body.appendChild(overlayEl);

    applyFlipOffsets(sourceInputEl, surfaceEl);
    attachKeydownListener();

    focusSafely(overlayInputEl);
    if (existingValue.length > 0 && typeof overlayInputEl.setSelectionRange === "function") {
      try {
        overlayInputEl.setSelectionRange(existingValue.length, existingValue.length);
      } catch {
        // Ignore inputs that reject selection updates.
      }
    }

    if (prefersReducedMotion() || typeof requestAnimationFrame !== "function") {
      overlayEl.classList.add(OPEN_CLASS);
      return;
    }

    openRaf1 = requestAnimationFrame(() => {
      openRaf1 = null;
      if (!isOpen || isClosing || !overlayEl) {
        return;
      }
      openRaf2 = requestAnimationFrame(() => {
        openRaf2 = null;
        if (!isOpen || isClosing || !overlayEl) {
          return;
        }
        overlayEl.classList.add(OPEN_CLASS);
      });
    });
  }

  function close(options = {}) {
    if (!isOpen && !overlayEl) {
      setRootActiveClass(false);
      detachKeydownListener();
      return;
    }

    const {
      immediate = false,
      restoreFocus = false,
      syncValue = true,
    } = options;

    const previousSource = sourceInputEl;
    const draftValue = overlayInputEl ? overlayInputEl.value : "";

    if (immediate || prefersReducedMotion() || !overlayEl || !surfaceEl) {
      finalizeTeardown({ restoreFocus, previousSource, syncValue, draftValue });
      return;
    }

    if (isClosing) {
      return;
    }

    cancelPendingFrames();
    isClosing = true;

    applyFlipOffsets(previousSource, surfaceEl);
    overlayEl.classList.remove(OPEN_CLASS);
    overlayEl.classList.add(CLOSING_CLASS);

    let finished = false;
    const cleanupTransition = () => {
      if (surfaceEl && typeof surfaceEl.removeEventListener === "function") {
        surfaceEl.removeEventListener("transitionend", onTransitionEnd);
      }
    };

    const completeClose = () => {
      if (finished) {
        return;
      }
      finished = true;
      if (pendingCloseCleanup === cancelTransition) {
        pendingCloseCleanup = null;
      }
      cleanupTransition();
      finalizeTeardown({ restoreFocus, previousSource, syncValue, draftValue });
    };

    const cancelTransition = () => {
      finished = true;
      cleanupTransition();
    };

    const onTransitionEnd = (event) => {
      if (!event || event.target === surfaceEl) {
        completeClose();
      }
    };

    pendingCloseCleanup = cancelTransition;
    if (typeof surfaceEl.addEventListener === "function") {
      surfaceEl.addEventListener("transitionend", onTransitionEnd);
    }
    closeTimer = setTimeout(completeClose, CLOSE_FALLBACK_MS);
  }

  function handleClearPointerDown(event) {
    if (!enabled || isDispatchingSubmit || isRestoringFocus || isOpen) {
      return;
    }
    const target = event && event.target;
    const clearBtn = getClearButtonFromTarget(target);
    if (clearBtn) {
      if (submitLocked && !isClosing) {
        clearSubmitLock();
      }
      // Defer opening until YouTube's native clear click handler completes so
      // the backdrop does not swallow the click or snapshot stale input text.
      markClearPending(clearBtn);
      return;
    }
    if (submitLocked && !isClosing && getSearchInputFromTarget(target)) {
      clearSubmitLock();
    }
  }

  function handleSearchTrigger(event) {
    if (!enabled || isDispatchingSubmit || isRestoringFocus) {
      return;
    }
    if (typeof document !== "undefined" && document.hidden) {
      return;
    }

    const target = event && event.target;
    const clearBtn = getClearButtonFromTarget(target);
    if (clearBtn) {
      if (event.type === "click" && !isOpen) {
        if (submitLocked && !isClosing) {
          clearSubmitLock();
        }
        const inputForClear = getSearchInputInContainer(clearBtn);
        markClearPending(clearBtn);
        if (clearOpenTimer !== null) {
          clearTimeout(clearOpenTimer);
        }
        clearOpenTimer = setTimeout(() => {
          clearOpenTimer = null;
          clearPendingState();
          if (!enabled || submitLocked || isDispatchingSubmit || isRestoringFocus) {
            return;
          }
          if (typeof document !== "undefined" && document.hidden) {
            return;
          }
          if (inputForClear && inputForClear.isConnected !== false && inputForClear.value !== "") {
            syncValueToSource(inputForClear, "", true);
          }
          open(inputForClear, { forceEmpty: true });
        }, 0);
      }
      return;
    }

    const input = getSearchInputFromTarget(target);
    if (!input) {
      return;
    }
    if (submitLocked) {
      // Only a fresh intentional click (never programmatic focusin) unlocks a
      // submitted session, and never while its closing animation is still running.
      if (event.type !== "click" || isClosing) {
        return;
      }
      clearSubmitLock();
    }
    if (clearPending) {
      pendingClearInput = input;
      return;
    }
    open(input);
  }

  function handleNavigation(event) {
    clearPendingState();
    const isNavStart = event && event.type === "yt-navigate-start";
    if (isNavStart && submitLocked && isClosing) {
      // Let the smooth submit-closing animation finish without snapping shut.
      return;
    }
    if (isOpen || overlayEl) {
      close({ immediate: true, restoreFocus: false, syncValue: false });
    }
  }

  function attachListeners() {
    if (listenersAttached) {
      return;
    }
    listenersAttached = true;
    document.addEventListener("pointerdown", handleClearPointerDown, true);
    document.addEventListener("mousedown", handleClearPointerDown, true);
    document.addEventListener("click", handleSearchTrigger, true);
    document.addEventListener("focusin", handleSearchTrigger, true);
    document.addEventListener("yt-navigate-start", handleNavigation);
    document.addEventListener("yt-navigate-finish", handleNavigation);
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("popstate", handleNavigation);
      window.addEventListener("pagehide", handleNavigation);
      window.addEventListener("pageshow", handleNavigation);
    }
  }

  function detachListeners() {
    if (!listenersAttached) {
      return;
    }
    listenersAttached = false;
    if (typeof document.removeEventListener === "function") {
      document.removeEventListener("pointerdown", handleClearPointerDown, true);
      document.removeEventListener("mousedown", handleClearPointerDown, true);
      document.removeEventListener("click", handleSearchTrigger, true);
      document.removeEventListener("focusin", handleSearchTrigger, true);
      document.removeEventListener("yt-navigate-start", handleNavigation);
      document.removeEventListener("yt-navigate-finish", handleNavigation);
    }
    if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
      window.removeEventListener("popstate", handleNavigation);
      window.removeEventListener("pagehide", handleNavigation);
      window.removeEventListener("pageshow", handleNavigation);
    }
  }

  function teardown() {
    enabled = false;
    clearSubmitLock();
    clearPendingState();
    detachListeners();
    close({ immediate: true, restoreFocus: false, syncValue: false });
  }

  function setEnabled(nextEnabled) {
    const normalized = Boolean(nextEnabled);
    if (normalized) {
      enabled = true;
      attachListeners();
    } else {
      teardown();
    }
  }

  root.immersiveSearch = {
    setEnabled,
    open,
    close,
    teardown,
    isEnabled: () => enabled,
    isOpen: () => isOpen,
    isClosing: () => isClosing,
    OVERLAY_ID,
    ACTIVE_CLASS,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = root.immersiveSearch;
  }
})();
