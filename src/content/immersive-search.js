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
  const ACTION_PENDING_MS = 350;
  const NAV_FOCUS_SUPPRESS_MS = 450;
  const NAV_STUCK_FALLBACK_MS = 2000;

  const SEARCH_INPUT_SELECTOR = [
    'yt-searchbox input[name="search_query"]',
    'yt-searchbox textarea[name="search_query"]',
    "yt-searchbox input.ytSearchboxComponentInput",
    "yt-searchbox textarea.ytSearchboxComponentInput",
    'yt-searchbox input[placeholder="Search or ask a question"]',
    'yt-searchbox textarea[placeholder="Search or ask a question"]',
    'yt-searchbox input[aria-label*="Search" i]',
    'yt-searchbox textarea[aria-label*="Search" i]',
    'ytd-searchbox input[name="search_query"]',
    'ytd-searchbox textarea[name="search_query"]',
    "ytd-searchbox input#search",
    'form[action="/results"] input[name="search_query"]',
    'form[action="/results"] textarea[name="search_query"]',
    'input#search[name="search_query"]',
    "input#search",
  ].join(", ");

  const SEARCH_HOST_SELECTOR = "yt-searchbox, ytd-searchbox";
  const SEARCH_CONTAINER_SELECTOR = "yt-searchbox, ytd-searchbox, form";
  const SEARCH_RECT_CONTAINER_SELECTOR =
    "yt-searchbox, ytd-searchbox, .ytSearchboxComponentInputBox, form";
  const SUGGESTIONS_CONTAINER_SELECTOR = [
    ".ytSearchboxComponentSuggestionsContainer",
    ".ytSearchboxComponentAiSuggestionsContainer",
    "#search-results",
    ".sbdd_a",
    '[role="listbox"]',
  ].join(", ");
  const CLEAR_BUTTON_SELECTOR = [
    "button.ytSearchboxComponentClearButton",
    ".ytSearchboxComponentClearButton",
    ".ytSearchboxComponentClearButtonWrapper button",
    "#search-clear-button button",
    "#search-clear-button",
    'button[aria-label="Clear search query"]',
    'button[aria-label*="Clear" i]',
  ].join(", ");
  const VOICE_BUTTON_SELECTOR = [
    "#voice-search-button",
    'button[aria-label*="voice" i]',
    'button[aria-label*="microphone" i]',
  ].join(", ");
  const SEARCH_SUBMIT_PRIORITY_SELECTOR = [
    "button.ytSearchboxComponentSearchButton",
    "button#search-icon-legacy",
    'button[aria-label="Search"]',
    'button[title="Search"]',
  ].join(", ");
  const GENERIC_SUBMIT_SELECTOR = 'button[type="submit"], input[type="submit"]';
  const INTERACTIVE_CONTROL_SELECTOR =
    'button, a, [role="button"], yt-button-view-model, yt-button-shape, ytd-button-renderer, tp-yt-paper-button';
  const IGNORED_INPUT_TYPES = new Set([
    "hidden",
    "submit",
    "button",
    "checkbox",
    "radio",
    "file",
    "image",
    "reset",
  ]);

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
  let actionPending = false;
  let isNavigating = false;
  let navFocusSuppressed = false;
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
  let actionPendingTimer = null;
  let navSuppressTimer = null;
  let navStuckTimer = null;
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

  function getLowerAttr(el, name) {
    if (!el || typeof el.getAttribute !== "function") {
      return "";
    }
    const raw = el.getAttribute(name);
    return typeof raw === "string" ? raw.trim().toLowerCase() : "";
  }

  function getNormalizedText(el) {
    if (!el || typeof el.textContent !== "string") {
      return "";
    }
    return el.textContent.replace(/\s+/g, " ").trim().toLowerCase();
  }

  function isElementInsideOverlay(el) {
    return Boolean(
      overlayEl && typeof overlayEl.contains === "function" && overlayEl.contains(el),
    );
  }

  function matchesSafe(el, selector) {
    if (!el || typeof el.matches !== "function") {
      return false;
    }
    try {
      return Boolean(el.matches(selector));
    } catch {
      return false;
    }
  }

  function closestSafe(el, selector) {
    if (!el || typeof el.closest !== "function") {
      return null;
    }
    try {
      return el.closest(selector);
    } catch {
      return null;
    }
  }

  function isEditableSearchField(el) {
    if (!el || el.nodeType !== 1 || el.isConnected === false) {
      return false;
    }
    if (isElementInsideOverlay(el)) {
      return false;
    }
    const tag =
      typeof el.localName === "string" && el.localName
        ? el.localName.toLowerCase()
        : String(el.tagName || "").toLowerCase();
    if (tag === "textarea") {
      return true;
    }
    if (tag === "input") {
      const type = getLowerAttr(el, "type");
      return !IGNORED_INPUT_TYPES.has(type);
    }
    return false;
  }

  function isClearControl(el) {
    if (!el || el.nodeType !== 1) {
      return false;
    }
    if (matchesSafe(el, CLEAR_BUTTON_SELECTOR)) {
      return true;
    }
    if (el.classList && el.classList.contains("ytSearchboxComponentClearButton")) {
      return true;
    }
    if (el.id === "search-clear-button") {
      return true;
    }
    const aria = getLowerAttr(el, "aria-label");
    return aria.includes("clear");
  }

  function isVoiceControl(el) {
    if (!el || el.nodeType !== 1) {
      return false;
    }
    if (matchesSafe(el, VOICE_BUTTON_SELECTOR)) {
      return true;
    }
    const aria = getLowerAttr(el, "aria-label");
    return aria.includes("voice") || aria.includes("microphone");
  }

  function isSearchSubmitControl(el) {
    if (!el || el.nodeType !== 1) {
      return false;
    }
    if (el.classList && el.classList.contains("ytSearchboxComponentSearchButton")) {
      return true;
    }
    if (el.id === "search-icon-legacy") {
      return true;
    }
    const aria = getLowerAttr(el, "aria-label");
    const title = getLowerAttr(el, "title");
    return aria === "search" || title === "search";
  }

  function isProtectedSearchControl(el) {
    if (!el || el.nodeType !== 1) {
      return false;
    }
    const tag =
      typeof el.localName === "string" && el.localName
        ? el.localName.toLowerCase()
        : String(el.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "form") {
      return true;
    }
    if (isClearControl(el) || isVoiceControl(el) || isSearchSubmitControl(el)) {
      return true;
    }
    if (
      el.classList &&
      (el.classList.contains("ytSearchboxComponentClearButtonWrapper") ||
        el.classList.contains("ytSearchboxComponentInput") ||
        el.classList.contains("ytSearchboxComponentSuggestionsContainer") ||
        el.classList.contains("ytSearchboxComponentAiSuggestionsContainer"))
    ) {
      return true;
    }
    return false;
  }

  function isAskYouTubeControl(el) {
    if (!el || el.nodeType !== 1 || isElementInsideOverlay(el)) {
      return false;
    }
    if (!closestSafe(el, SEARCH_HOST_SELECTOR)) {
      return false;
    }
    if (closestSafe(el, SUGGESTIONS_CONTAINER_SELECTOR)) {
      return false;
    }
    if (isProtectedSearchControl(el)) {
      return false;
    }
    if (
      typeof el.querySelector === "function" &&
      el.querySelector(
        "input, textarea, form, button.ytSearchboxComponentSearchButton, button#search-icon-legacy, button.ytSearchboxComponentClearButton, #search-clear-button, #voice-search-button, .ytSearchboxComponentSuggestionsContainer, .ytSearchboxComponentAiSuggestionsContainer",
      )
    ) {
      return false;
    }

    const aria = getLowerAttr(el, "aria-label");
    const title = getLowerAttr(el, "title");
    const text = getNormalizedText(el);
    if (
      aria.includes("ask youtube") ||
      aria === "ask" ||
      aria.startsWith("ask ") ||
      title.includes("ask youtube") ||
      title === "ask" ||
      title.startsWith("ask ") ||
      text === "ask youtube" ||
      text === "ask"
    ) {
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

  function getNonSearchActionFromTarget(target) {
    let cur = target && target.nodeType === 1 ? target : null;
    while (cur && !isElementInsideOverlay(cur)) {
      if (
        isSearchSubmitControl(cur) ||
        isVoiceControl(cur) ||
        isAskYouTubeControl(cur)
      ) {
        if (closestSafe(cur, SEARCH_HOST_SELECTOR) || isVoiceControl(cur)) {
          return cur;
        }
      }
      if (matchesSafe(cur, SEARCH_HOST_SELECTOR)) {
        break;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function getSearchInputFromTarget(target) {
    if (!target || target.nodeType !== 1 || isElementInsideOverlay(target)) {
      return null;
    }
    if (closestSafe(target, SUGGESTIONS_CONTAINER_SELECTOR)) {
      return null;
    }
    if (matchesSafe(target, SEARCH_INPUT_SELECTOR) && isEditableSearchField(target)) {
      return target;
    }
    const matched = closestSafe(target, SEARCH_INPUT_SELECTOR);
    if (matched && isEditableSearchField(matched)) {
      return matched;
    }
    // Allow clicking non-interactive padding inside the new input box wrapper
    // without hijacking the Ask YouTube, clear, voice, or submit buttons.
    if (
      closestSafe(target, INTERACTIVE_CONTROL_SELECTOR) ||
      getClearButtonFromTarget(target) ||
      getNonSearchActionFromTarget(target)
    ) {
      return null;
    }
    const inputBox = closestSafe(target, ".ytSearchboxComponentInputBox");
    if (inputBox && typeof inputBox.querySelector === "function") {
      const candidates =
        typeof inputBox.querySelectorAll === "function"
          ? inputBox.querySelectorAll(SEARCH_INPUT_SELECTOR)
          : [inputBox.querySelector(SEARCH_INPUT_SELECTOR)];
      for (const candidate of candidates) {
        if (isEditableSearchField(candidate)) {
          return candidate;
        }
      }
    }
    return null;
  }

  function resolveLiveSearchInput(preferredInput) {
    if (preferredInput && isEditableSearchField(preferredInput)) {
      return preferredInput;
    }
    if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") {
      return null;
    }
    const candidates = document.querySelectorAll(SEARCH_INPUT_SELECTOR);
    let fallback = null;
    for (const candidate of candidates) {
      if (!isEditableSearchField(candidate)) {
        continue;
      }
      if (closestSafe(candidate, SEARCH_HOST_SELECTOR)) {
        return candidate;
      }
      if (!fallback) {
        fallback = candidate;
      }
    }
    return fallback;
  }

  function getSearchContainer(input) {
    if (!input) {
      return null;
    }
    const order = [
      closestSafe(input, "yt-searchbox"),
      closestSafe(input, "ytd-searchbox"),
      closestSafe(input, ".ytSearchboxComponentInputBox"),
      closestSafe(input, "form"),
      input,
    ];
    for (const candidate of order) {
      if (candidate && getElementRect(candidate)) {
        return candidate;
      }
    }
    return closestSafe(input, SEARCH_RECT_CONTAINER_SELECTOR) || input;
  }

  function getClearButtonFromTarget(target) {
    if (!target || target.nodeType !== 1 || isElementInsideOverlay(target)) {
      return null;
    }
    let clearBtn = null;
    if (matchesSafe(target, CLEAR_BUTTON_SELECTOR)) {
      clearBtn = target;
    } else {
      clearBtn = closestSafe(target, CLEAR_BUTTON_SELECTOR);
    }
    if (!clearBtn) {
      return null;
    }
    if (!closestSafe(clearBtn, SEARCH_CONTAINER_SELECTOR)) {
      return null;
    }
    return clearBtn;
  }

  function getSearchInputInContainer(el) {
    const container = closestSafe(el, SEARCH_CONTAINER_SELECTOR);
    if (container && typeof container.querySelector === "function") {
      const matched = container.querySelector(
        'input[name="search_query"], textarea[name="search_query"], input.ytSearchboxComponentInput, textarea.ytSearchboxComponentInput, input#search',
      );
      if (matched && isEditableSearchField(matched)) {
        return matched;
      }
    }
    return resolveLiveSearchInput(pendingClearInput);
  }

  function isValidSearchSubmitButton(btn) {
    if (!btn || btn.nodeType !== 1) {
      return false;
    }
    if (isClearControl(btn) || isVoiceControl(btn) || isAskYouTubeControl(btn)) {
      return false;
    }
    return true;
  }

  function findValidButtonIn(rootEl, selector) {
    if (!rootEl || typeof rootEl.querySelectorAll !== "function") {
      return null;
    }
    for (const candidate of rootEl.querySelectorAll(selector)) {
      if (isValidSearchSubmitButton(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  function findSearchSubmitButton(form, container) {
    return (
      findValidButtonIn(form, SEARCH_SUBMIT_PRIORITY_SELECTOR) ||
      findValidButtonIn(container, SEARCH_SUBMIT_PRIORITY_SELECTOR) ||
      findValidButtonIn(form, GENERIC_SUBMIT_SELECTOR) ||
      findValidButtonIn(container, GENERIC_SUBMIT_SELECTOR)
    );
  }

  function hasUnsafeSubmitterInForm(form) {
    if (!form || typeof form.querySelectorAll !== "function") {
      return false;
    }
    for (const btn of form.querySelectorAll(GENERIC_SUBMIT_SELECTOR)) {
      if (isAskYouTubeControl(btn)) {
        return true;
      }
    }
    return false;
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

  function clearActionPendingState() {
    if (actionPendingTimer !== null) {
      clearTimeout(actionPendingTimer);
      actionPendingTimer = null;
    }
    actionPending = false;
  }

  function markActionPending() {
    if (actionPendingTimer !== null) {
      clearTimeout(actionPendingTimer);
    }
    actionPending = true;
    actionPendingTimer = setTimeout(() => {
      actionPendingTimer = null;
      actionPending = false;
    }, ACTION_PENDING_MS);
  }

  function clearNavigationSuppressState() {
    if (navSuppressTimer !== null) {
      clearTimeout(navSuppressTimer);
      navSuppressTimer = null;
    }
    if (navStuckTimer !== null) {
      clearTimeout(navStuckTimer);
      navStuckTimer = null;
    }
    isNavigating = false;
    navFocusSuppressed = false;
    if (!submitLocked) {
      detachUnlockKeyListener();
    }
  }

  function markNavigationStarted() {
    if (navSuppressTimer !== null) {
      clearTimeout(navSuppressTimer);
      navSuppressTimer = null;
    }
    if (navStuckTimer !== null) {
      clearTimeout(navStuckTimer);
    }
    isNavigating = true;
    navFocusSuppressed = true;
    attachUnlockKeyListener();
    navStuckTimer = setTimeout(() => {
      navStuckTimer = null;
      isNavigating = false;
      navFocusSuppressed = false;
      if (!submitLocked) {
        detachUnlockKeyListener();
      }
    }, NAV_STUCK_FALLBACK_MS);
  }

  function markNavigationFinished() {
    if (navStuckTimer !== null) {
      clearTimeout(navStuckTimer);
      navStuckTimer = null;
    }
    if (navSuppressTimer !== null) {
      clearTimeout(navSuppressTimer);
    }
    isNavigating = false;
    navFocusSuppressed = true;
    attachUnlockKeyListener();
    navSuppressTimer = setTimeout(() => {
      navSuppressTimer = null;
      navFocusSuppressed = false;
      if (!submitLocked) {
        detachUnlockKeyListener();
      }
    }, NAV_FOCUS_SUPPRESS_MS);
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
    const isTextArea =
      typeof input.localName === "string"
        ? input.localName.toLowerCase() === "textarea"
        : String(input.tagName || "").toUpperCase() === "TEXTAREA";
    const proto = isTextArea
      ? typeof HTMLTextAreaElement !== "undefined"
        ? HTMLTextAreaElement.prototype
        : null
      : typeof HTMLInputElement !== "undefined"
        ? HTMLInputElement.prototype
        : null;
    const descriptor = proto
      ? Object.getOwnPropertyDescriptor(proto, "value")
      : null;
    if (
      descriptor &&
      typeof descriptor.set === "function" &&
      typeof proto.isPrototypeOf === "function" &&
      proto.isPrototypeOf(input)
    ) {
      descriptor.set.call(input, nextValue);
      return;
    }
    input.value = nextValue;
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
    if (!submitLocked && !isNavigating && !navFocusSuppressed) {
      detachUnlockKeyListener();
      return;
    }
    if (isClosing || isDispatchingSubmit) {
      return;
    }
    if (event && (event.key === "/" || event.key === "Tab")) {
      clearSubmitLock();
      clearNavigationSuppressState();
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
    if (!isNavigating && !navFocusSuppressed) {
      detachUnlockKeyListener();
    }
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
    const liveInput = resolveLiveSearchInput(sourceInput);
    if (liveInput) {
      syncValueToSource(liveInput, trimmedQuery, true);

      const form = liveInput.form || closestSafe(liveInput, "form");
      const container = closestSafe(liveInput, SEARCH_HOST_SELECTOR);
      const submitBtn = findSearchSubmitButton(form, container);

      const submitBtnAssociatedWithForm = Boolean(
        form &&
          submitBtn &&
          ((typeof form.contains === "function" && form.contains(submitBtn)) ||
            submitBtn.form === form),
      );
      const isNativeSubmitBtn = Boolean(
        submitBtn &&
          (getLowerAttr(submitBtn, "type") === "submit" ||
            submitBtn.type === "submit"),
      );

      if (
        form &&
        submitBtnAssociatedWithForm &&
        isNativeSubmitBtn &&
        typeof form.requestSubmit === "function"
      ) {
        try {
          form.requestSubmit(submitBtn);
          return;
        } catch {
          // Fall through to click/submit if requestSubmit rejects.
        }
      }

      if (submitBtn && typeof submitBtn.click === "function") {
        submitBtn.click();
        return;
      }

      if (form && !hasUnsafeSubmitterInForm(form)) {
        if (typeof form.requestSubmit === "function") {
          try {
            form.requestSubmit();
            return;
          } catch {
            // Fall through to form.submit().
          }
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

    const liveSource =
      syncValue || restoreFocus ? resolveLiveSearchInput(previousSource) : null;

    if (syncValue && liveSource) {
      syncValueToSource(liveSource, draftValue, false);
    }

    if (restoreFocus && liveSource) {
      isRestoringFocus = true;
      try {
        focusSafely(liveSource);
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
    const input = resolveLiveSearchInput(targetInput);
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

    applyFlipOffsets(resolveLiveSearchInput(previousSource), surfaceEl);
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
      clearActionPendingState();
      if (submitLocked && !isClosing) {
        clearSubmitLock();
      }
      // Defer opening until YouTube's native clear click handler completes so
      // the backdrop does not swallow the click or snapshot stale input text.
      markClearPending(clearBtn);
      return;
    }
    if (getNonSearchActionFromTarget(target)) {
      markActionPending();
      return;
    }
    if (!isClosing && getSearchInputFromTarget(target)) {
      clearActionPendingState();
      clearNavigationSuppressState();
      if (submitLocked) {
        clearSubmitLock();
      }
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
        clearActionPendingState();
        clearNavigationSuppressState();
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
          const liveInput = resolveLiveSearchInput(inputForClear);
          if (liveInput && liveInput.value !== "") {
            syncValueToSource(liveInput, "", true);
          }
          open(liveInput, { forceEmpty: true });
        }, 0);
      }
      return;
    }

    if (getNonSearchActionFromTarget(target)) {
      if (!isOpen) {
        markActionPending();
      }
      return;
    }

    const input = getSearchInputFromTarget(target);
    if (!input) {
      return;
    }
    if (event.type === "focusin" && (actionPending || isNavigating || navFocusSuppressed)) {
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
    if (event.type === "click") {
      clearActionPendingState();
      clearNavigationSuppressState();
    }
    if (clearPending) {
      pendingClearInput = input;
      return;
    }
    open(input);
  }

  function handleNavigation(event) {
    clearPendingState();
    clearActionPendingState();
    const type = event && event.type;
    if (type === "yt-navigate-start") {
      markNavigationStarted();
      if (submitLocked && isClosing) {
        // Let the smooth submit-closing animation finish without snapping shut.
        return;
      }
    } else if (
      type === "yt-navigate-finish" ||
      type === "popstate" ||
      type === "pageshow" ||
      type === "pagehide"
    ) {
      markNavigationFinished();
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
    clearActionPendingState();
    clearNavigationSuppressState();
    detachListeners();
    detachUnlockKeyListener();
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
