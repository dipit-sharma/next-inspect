const ID_WATERFALL_CONTAINER = "cnt-waterfall";
const ID_WATERFALL_XAXIS = "xaxis-waterfall";
const ID_LOG_TABLE = "log-rows";
const ID_WATERFALL_ACCORDION = "waterfall-accordion";
const STORAGE_KEY_WATERFALL_OPEN = "next-inspect:waterfall-open";
const ID_FILTER_INPUT = "filter-input";
const ID_CLEAR_BUTTON = "clear-btn";
const ID_COUNTER = "counter";
const ID_STATUS_PILL = "status-pill";
const FILTER_DEBOUNCE_MS = 250;

const UID = "consumer-25012001";

const CLASS_MARKING_WATERFALL = "marking-waterfall";
const CLASS_API_WATERFALL = "api-waterfall";
const CLASS_TOOLTIP_OPEN = "tooltip-open";
const CLASS_API_ROW_GREY = "api-row-grey";
const CLASS_API_ROW_GREEN = "api-row-green";
const CLASS_API_ROW_YELLOW = "api-row-yellow";
const CLASS_API_ROW_RED = "api-row-red";
const CLASS_API_ROW_CACHED = "api-row-cached";
const CLASS_ROW_ACTIVE = "active";
const CLASS_TOAST = "toast";
const ID_TOAST_CONTAINER = "toast-container";
const TOAST_DURATION_MS = 2500;

const DEFAULT_MAX_OF_RANGE = 100;
const DEFAULT_MIN_OF_RANGE = Number.POSITIVE_INFINITY;

// Headers the browser refuses to set on fetch(); sending them would throw or be dropped.
const FORBIDDEN_REPLAY_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
  "accept-encoding",
  "cookie",
  "cookie2",
  "origin",
  "referer",
  "te",
  "trailer",
  "expect",
  "date",
  "via",
]);

try {
  // id of the request currently highlighted in the list (survives re-renders)
  let selectedId = null;

  function getHeader(headers, name) {
    if (!headers) return undefined;
    const target = name.toLowerCase();
    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() === target) return String(value);
    }
    return undefined;
  }

  function getRequestHeaders(item) {
    // the interceptor currently sends this as "requetHeaders"
    return item.requestHeaders || item.requetHeaders || {};
  }

  function getRequestBody(item) {
    const body = item.body ?? item.data;
    if (body === undefined || body === null) return undefined;
    return typeof body === "string" ? body : JSON.stringify(body);
  }

  // Response came from a cache if the interceptor says so, or a known cache header reports a HIT.
  function isFromCache(item) {
    if (typeof item.cached === "boolean") return item.cached;
    if (item.status === 304) return true;

    const headers = item.responseHeaders;
    if (!headers) return false;

    const hitHeaders = [
      "x-nextjs-cache",
      "x-vercel-cache",
      "cf-cache-status",
      "x-cache",
      "x-cache-status",
      "x-proxy-cache",
    ];
    if (hitHeaders.some((h) => /\bhit\b/i.test(getHeader(headers, h) || ""))) {
      return true;
    }

    const age = Number(getHeader(headers, "age"));
    return Number.isFinite(age) && age > 0;
  }

  function shellQuote(value) {
    return "'" + String(value).replace(/'/g, "'\\''") + "'";
  }

  function buildCurl(item) {
    if (item.curl) return item.curl;

    const parts = ["curl", shellQuote(item.url)];
    const method = (item.method || "GET").toUpperCase();
    if (method !== "GET") parts.push("-X", method);

    for (const [key, value] of Object.entries(getRequestHeaders(item))) {
      if (key.startsWith(":")) continue; // HTTP/2 pseudo-headers
      parts.push("-H", shellQuote(`${key}: ${value}`));
    }

    const body = getRequestBody(item);
    if (body !== undefined) parts.push("--data-raw", shellQuote(body));

    return parts.join(" \\\n  ");
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    // fallback for non-secure contexts
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    textarea.remove();
    if (!ok) throw new Error("copy command failed");
  }

  async function replayRequest(item) {
    const method = (item.method || "GET").toUpperCase();
    const headers = {};
    for (const [key, value] of Object.entries(getRequestHeaders(item))) {
      const lower = key.toLowerCase();
      if (
        key.startsWith(":") ||
        FORBIDDEN_REPLAY_HEADERS.has(lower) ||
        lower.startsWith("sec-") ||
        lower.startsWith("proxy-")
      ) {
        continue;
      }
      headers[key] = String(value);
    }

    const init = { method, headers };
    const body = getRequestBody(item);
    if (body !== undefined && method !== "GET" && method !== "HEAD") {
      init.body = body;
    }

    const res = await fetch(item.url, init);
    console.log("next-inspect: replayed", method, item.url, "->", res.status);
    return res;
  }

  // Show a short-lived toast in the bottom-right corner. variant: "success" | "error"
  function showToast(message, variant = "success") {
    let container = document.getElementById(ID_TOAST_CONTAINER);
    if (!container) {
      container = document.createElement("div");
      container.id = ID_TOAST_CONTAINER;
      container.setAttribute("role", "status");
      container.setAttribute("aria-live", "polite");
      document.body.appendChild(container);
    }

    const toast = document.createElement("div");
    toast.className = `${CLASS_TOAST} ${CLASS_TOAST}-${variant}`;
    toast.textContent = message;
    container.appendChild(toast);

    // next frame so the enter transition runs
    requestAnimationFrame(() => toast.classList.add(`${CLASS_TOAST}-visible`));

    setTimeout(() => {
      toast.classList.remove(`${CLASS_TOAST}-visible`);
      toast.addEventListener("transitionend", () => toast.remove(), {
        once: true,
      });
      // fallback in case transitionend doesn't fire
      setTimeout(() => toast.remove(), 500);
    }, TOAST_DURATION_MS);
  }

  function highlightRow(id) {
    selectedId = id;
    const tbody = document.getElementById(ID_LOG_TABLE);
    if (!tbody) return;

    let target = null;
    tbody.querySelectorAll("tr").forEach((row) => {
      const isMatch = id !== null && row.dataset.id === String(id);
      row.classList.toggle(CLASS_ROW_ACTIVE, isMatch);
      if (isMatch) target = row;
    });

    if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function renderWaterfall(data) {
    const waterfallEl = document.getElementById(ID_WATERFALL_CONTAINER);
    if (waterfallEl) {
      // get range, get max end from data
      let maxOfRange = DEFAULT_MAX_OF_RANGE;
      let minOfRange = DEFAULT_MIN_OF_RANGE;
      data.forEach((item) => {
        if (item.end) maxOfRange = Math.max(maxOfRange, item.end);
        if (item.start) minOfRange = Math.min(minOfRange, item.start);
      });
      const range = maxOfRange - minOfRange;

      // create x axis markings
      const xAxisEl = document.getElementById(ID_WATERFALL_XAXIS);
      // clear exisintg
      xAxisEl.replaceChildren();

      // divide the range into 10 markings
      // RANGE/10, 2*RANGE/10, 3*RANGE/10....RANGE => i*RANGE/10
      if (xAxisEl) {
        for (let i = 0; i <= 10; i++) {
          const markingEl = document.createElement("span");
          markingEl.className = CLASS_MARKING_WATERFALL;
          // markingEl.innerText = (i * range) / 100 + "s";

          xAxisEl.appendChild(markingEl);
        }
      }

      // add api calls
      waterfallEl.replaceChildren();
      data.forEach((item, index) => {
        const api = document.createElement("div");
        api.className = CLASS_API_WATERFALL;
        api.style.width = ((item.end - item.start) / range) * 100 + "%";
        api.style.marginLeft = ((item.start - minOfRange) / range) * 100 + "%";
        api.id = item.id;

        waterfallEl.appendChild(api);
      });
    }
  }

  function addToolTipToWaterfall() {
    let openTooltipId = null;

    const tooltipStyle = document.createElement("style");
    tooltipStyle.textContent = `
    .${CLASS_API_WATERFALL} {
      position: relative;
      cursor: pointer;
    }
    .${CLASS_API_WATERFALL}.${CLASS_TOOLTIP_OPEN}::after {
      content: attr(data-url);
      position: absolute;
      left: 0;
      bottom: calc(100% + 8px);
      z-index: 10;
      width: max-content;
      max-width: 420px;
      padding: 6px 10px;
      border: 1px solid var(--line-strong, #333);
      border-radius: var(--radius, 6px);
      background: var(--surface-active, #1a1a1a);
      color: var(--ink, #ededed);
      font-family: var(--font-mono, monospace);
      font-size: 12px;
      line-height: 1.4;
      word-break: break-all;
      white-space: normal;
      pointer-events: none;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
    }
    .${CLASS_API_WATERFALL}.${CLASS_TOOLTIP_OPEN}::before {
      content: "";
      position: absolute;
      left: 8px;
      bottom: calc(100% + 2px);
      z-index: 10;
      border: 6px solid transparent;
      border-bottom: none;
      border-top-color: var(--line-strong, #333);
      pointer-events: none;
    }
  `;
    document.head.appendChild(tooltipStyle);

    function applyTooltip() {
      const waterfallEl = document.getElementById(ID_WATERFALL_CONTAINER);
      if (!waterfallEl) return;
      waterfallEl
        .querySelectorAll("." + CLASS_TOOLTIP_OPEN)
        .forEach((el) => el.classList.remove(CLASS_TOOLTIP_OPEN));

      if (openTooltipId === null) return;
      const apiEl = document.getElementById(openTooltipId);
      const request = requests.get(openTooltipId);
      if (!apiEl || !request) return;
      apiEl.dataset.url = request.url || "(no url)";
      apiEl.classList.add(CLASS_TOOLTIP_OPEN);
    }

    // Toggle the tooltip on click of a bar, close it on any click elsewhere.
    document.addEventListener("click", (ev) => {
      const apiEl =
        ev.target.closest && ev.target.closest("." + CLASS_API_WATERFALL);
      if (apiEl) {
        const id = apiEl.id;
        openTooltipId = openTooltipId === id ? null : id;
        highlightRow(id);
      } else {
        openTooltipId = null;
      }
      applyTooltip();
    });

    const waterfallContainer = document.getElementById(ID_WATERFALL_CONTAINER);
    if (waterfallContainer) {
      new MutationObserver(() => {
        if (openTooltipId !== null) applyTooltip();
      }).observe(waterfallContainer, { childList: true });
    }
  }

  // Remember whether an accordion was collapsed across reloads.
  function persistAccordion(accordionId, storageKey) {
    const accordion = document.getElementById(accordionId);
    if (!accordion) return;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved !== null) accordion.open = saved === "true";
      accordion.addEventListener("toggle", () => {
        localStorage.setItem(storageKey, String(accordion.open));
      });
    } catch {
      // localStorage unavailable; accordion still works, just isn't remembered
    }
  }

  function renderList(data) {
    const tbody = document.getElementById(ID_LOG_TABLE);
    if (tbody) {
      tbody.replaceChildren();
      // parse data and map it
      // Method (color), Cache, URL, Identifier
      data.forEach((item) => {
        const row = document.createElement("tr");
        row.dataset.id = item.id;
        if (selectedId !== null && String(selectedId) === String(item.id)) {
          row.classList.add(CLASS_ROW_ACTIVE);
        }
        if (isFromCache(item)) {
          row.classList.add(CLASS_API_ROW_CACHED);
          row.title = "Response served from cache";
        }

        const method = document.createElement("td");
        method.innerText = item.method;

        const url = document.createElement("td");
        url.innerText = item.url;

        const time = document.createElement("td");
        time.innerText = parseInt(item?.ttfb ?? 0);
        if (item.ttfb) {
          time.className =
            item.ttfb <= 200
              ? CLASS_API_ROW_GREEN
              : item.ttfb > 1000
                ? CLASS_API_ROW_RED
                : CLASS_API_ROW_YELLOW;
        } else {
          time.className = CLASS_API_ROW_GREY;
        }

        const action = document.createElement("td");
        action.style.display = "flex";
        action.style.justifyContent = "space-evenly";

        const copyCurlButton = document.createElement("img");
        copyCurlButton.title = "Copy cURL";
        copyCurlButton.src = `https://img.icons8.com/?size=20&id=QfmxGpnj0cA8&format=png&color=FFFFFF`;

        const replayButton = document.createElement("img");
        replayButton.title = "Replay cURL";
        replayButton.src =
          "https://img.icons8.com/?size=20&id=fjx0LfGCNuZb&format=png&color=FFFFFF";

        copyCurlButton.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          try {
            await copyToClipboard(buildCurl(item));
            showToast("Request has been copied to clipboard");
          } catch (e) {
            console.error("next-inspect: copy cURL failed", e);
            showToast("Failed to copy request to clipboard", "error");
          }
        });

        replayButton.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          try {
            await replayRequest(item);
            showToast("Request has been replayed, check network tab");
          } catch (e) {
            // usually CORS: the target server doesn't allow browser requests
            console.error("next-inspect: replay failed", e);
            showToast("Replay failed, check network tab and console", "error");
          }
        });

        action.appendChild(copyCurlButton);
        action.appendChild(replayButton);

        row.appendChild(method);
        row.appendChild(url);
        row.appendChild(time);
        row.append(action);

        tbody.appendChild(row);
      });
    }
  }

  const wsPort =
    window.__NEXT_INSPECT_WS_PORT__ ||
    new URLSearchParams(location.search).get("wsPort") ||
    8080;
  const ws = new WebSocket(`ws://localhost:${wsPort}/`);

  function setStatus(connected) {
    const pill = document.getElementById(ID_STATUS_PILL);
    if (!pill) return;
    pill.textContent = connected ? "connected" : "disconnected";
    pill.classList.toggle("connected", connected);
    pill.classList.toggle("disconnected", !connected);
  }

  ws.addEventListener("open", () => {
    ws.send(JSON.stringify({ identifier: UID }));
    setStatus(true);
  });
  ws.addEventListener("close", () => setStatus(false));

  const requests = new Map();

  ws.addEventListener("message", (event) => {
    const eventData = JSON.parse(event.data);

    // on the basis of data add data in set
    const requestData = JSON.parse(eventData.data);

    console.log(requestData);
    const requestId = requestData.id;

    if (requests.has(requestId)) {
      const updatedRequest = { ...requests.get(requestId), ...requestData };
      requests.set(requestId, updatedRequest);
    } else {
      requests.set(requestId, requestData);
    }

    render();
  });

  // current (debounced) filter text, lowercased
  let filterQuery = "";

  function debounce(fn, delayMs) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delayMs);
    };
  }

  // Case-insensitive match on method or url; every space-separated term must match.
  function matchesFilter(item, query) {
    if (!query) return true;
    const haystack = `${item.method || ""} ${item.url || ""}`.toLowerCase();
    return query
      .split(/\s+/)
      .filter(Boolean)
      .every((term) => haystack.includes(term));
  }

  function updateCounter(shown, total) {
    const counterEl = document.getElementById(ID_COUNTER);
    if (!counterEl) return;
    const noun = total === 1 ? "log" : "logs";
    counterEl.textContent =
      shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`;
  }

  function render() {
    const all = Array.from(requests.values());
    const visible = all.filter((item) => matchesFilter(item, filterQuery));

    renderWaterfall(visible);
    renderList(visible);
    updateCounter(visible.length, all.length);
  }

  function setupFilter() {
    const filterInput = document.getElementById(ID_FILTER_INPUT);
    if (!filterInput) return;

    const applyFilter = debounce(() => {
      filterQuery = filterInput.value.trim().toLowerCase();
      render();
    }, FILTER_DEBOUNCE_MS);

    filterInput.addEventListener("input", applyFilter);
  }

  function setupClearLogs() {
    const clearButton = document.getElementById(ID_CLEAR_BUTTON);
    if (!clearButton) return;

    clearButton.addEventListener("click", () => {
      requests.clear();
      selectedId = null;
      render();
    });
  }

  addToolTipToWaterfall();
  persistAccordion(ID_WATERFALL_ACCORDION, STORAGE_KEY_WATERFALL_OPEN);
  setupFilter();
  setupClearLogs();
} catch (e) {
  console.error("next-inspect: Error: ", e);
}
