const ID_WATERFALL_CONTAINER = "cnt-waterfall";
const ID_WATERFALL_XAXIS = "xaxis-waterfall";
const ID_LOG_TABLE = "log-rows";
const ID_WATERFALL_ACCORDION = "waterfall-accordion";
const STORAGE_KEY_WATERFALL_OPEN = "next-inspect:waterfall-open";
const ID_FILTER_INPUT = "filter-input";
const ID_CLEAR_BUTTON = "clear-btn";
const ID_COUNTER = "counter";
const FILTER_DEBOUNCE_MS = 250;

const UID = "consumer-25012001";
const ID_SNAPSHOTS_ACCORDION = "snapshots-accordion";
const STORAGE_KEY_SNAPSHOTS_OPEN = "next-inspect:snapshots-open";
const ID_SNAPSHOTS_GRID = "snapshots-grid";
const ID_SNAPSHOT_ROWS = "snapshot-rows";
const ID_SNAPSHOTS_EMPTY = "snapshots-empty";
const ID_SNAPSHOTS_COUNTER = "snapshots-counter";
const ID_SNAPSHOT_VIEWER = "snapshot-viewer";
const ID_SNAPSHOT_TITLE = "snapshot-title";
const ID_SNAPSHOT_NOTICE = "snapshot-notice";
const ID_SNAPSHOT_FRAME = "snapshot-frame";
const ID_SNAPSHOT_SOURCE = "snapshot-source";
const ID_SNAPSHOT_COPY = "snapshot-copy";
const ID_SNAPSHOT_CLOSE = "snapshot-close";
const CLASS_PAGE_WATERFALL = "page-waterfall";
const CLASS_HAS_VIEWER = "has-viewer";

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
        // the selected page request itself, drawn above its fetches
        if (item.kind === "page") api.classList.add(CLASS_PAGE_WATERFALL);
        api.style.width = ((item.end - item.start) / range) * 100 + "%";
        api.style.marginLeft = ((item.start - minOfRange) / range) * 100 + "%";
        api.id = item.id;

        waterfallEl.appendChild(api);
      });

      // data.forEach((item, index) => {
      //   const apiEl = document.getElementById(item.id);
      //   if (apiEl) {
      //     apiEl.onclick = function (ev) {
      //       console.log(ev);
      //       // show tool tip
      //     };
      //   }
      // });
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
      const request = requests.get(openTooltipId) || pages.get(openTooltipId);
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

  const ws = new WebSocket("ws://localhost:8080/");

  ws.addEventListener("open", () => {
    ws.send(JSON.stringify({ identifier: UID }));
  });

  const requests = new Map();
  // page snapshot metadata, keyed by page request id
  const pages = new Map();
  // snapshot bodies fetched from the ws server: id -> { body, truncated } | { error }
  const snapshotBodies = new Map();

  ws.addEventListener("message", (event) => {
    const eventData = JSON.parse(event.data);

    // reply to a "get-snapshot" request
    if (eventData.type === "snapshot-body") {
      handleSnapshotBody(eventData);
      return;
    }

    // on the basis of data add data in set
    const requestData = JSON.parse(eventData.data);

    if (requestData.kind === "page") {
      pages.set(requestData.id, requestData);
      render();
      return;
    }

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
    const visible = all.filter(
      (item) =>
        matchesFilter(item, filterQuery) &&
        // with a snapshot open, only show the calls made while rendering it
        (selectedPageId === null || item.pageRequestId === selectedPageId),
    );

    const selectedPage =
      selectedPageId !== null ? pages.get(selectedPageId) : undefined;
    renderWaterfall(selectedPage ? [selectedPage, ...visible] : visible);
    renderList(visible);
    updateCounter(visible.length, all.length);
    renderPages();
  }

  // ---- server snapshots ----

  // id of the page snapshot open in the viewer
  let selectedPageId = null;
  let snapshotTab = "rendered";

  function displayPath(url) {
    try {
      const parsed = new URL(url);
      parsed.searchParams.delete("_rsc"); // Next.js cache-busting param
      return parsed.pathname + parsed.search;
    } catch {
      return url;
    }
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  function renderPages() {
    const tbody = document.getElementById(ID_SNAPSHOT_ROWS);
    if (!tbody) return;

    const fetchCounts = new Map();
    requests.forEach((item) => {
      if (!item.pageRequestId) return;
      fetchCounts.set(
        item.pageRequestId,
        (fetchCounts.get(item.pageRequestId) || 0) + 1,
      );
    });

    // newest first; the open snapshot always stays visible
    const visiblePages = Array.from(pages.values())
      .filter(
        (page) => page.id === selectedPageId || matchesFilter(page, filterQuery),
      )
      .reverse();

    tbody.replaceChildren();
    visiblePages.forEach((page) => {
      const row = document.createElement("tr");
      row.dataset.id = page.id;
      if (page.id === selectedPageId) row.classList.add(CLASS_ROW_ACTIVE);

      const notes = [`${formatBytes(page.size)} ${page.contentType}`];
      if (page.truncated) notes.push("body truncated");
      if (page.aborted) notes.push("client disconnected early");
      row.title = notes.join(" · ");

      const method = document.createElement("td");
      method.textContent = page.method;

      const path = document.createElement("td");
      path.textContent = displayPath(page.url);

      const type = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = `badge badge-${page.snapshotType}`;
      badge.textContent = page.snapshotType.toUpperCase();
      type.appendChild(badge);

      const status = document.createElement("td");
      status.textContent = page.status;

      const time = document.createElement("td");
      time.textContent = `${Math.round(page.end - page.start)} ms`;

      const fetches = document.createElement("td");
      fetches.textContent = fetchCounts.get(page.id) || 0;

      row.append(method, path, type, status, time, fetches);
      row.addEventListener("click", () =>
        selectPage(page.id === selectedPageId ? null : page.id),
      );
      tbody.appendChild(row);
    });

    const emptyEl = document.getElementById(ID_SNAPSHOTS_EMPTY);
    if (emptyEl) emptyEl.hidden = pages.size > 0;
    const counterEl = document.getElementById(ID_SNAPSHOTS_COUNTER);
    if (counterEl) counterEl.textContent = String(pages.size);
  }

  function selectPage(id) {
    selectedPageId = id;

    const viewer = document.getElementById(ID_SNAPSHOT_VIEWER);
    const grid = document.getElementById(ID_SNAPSHOTS_GRID);
    if (viewer) viewer.hidden = id === null;
    if (grid) grid.classList.toggle(CLASS_HAS_VIEWER, id !== null);

    if (id !== null && !snapshotBodies.has(id)) {
      ws.send(JSON.stringify({ identifier: UID, type: "get-snapshot", id }));
    }

    render();
    renderSnapshot();
  }

  function handleSnapshotBody(message) {
    snapshotBodies.set(
      message.id,
      message.error
        ? { error: message.error }
        : { body: message.body || "", truncated: Boolean(message.truncated) },
    );
    if (message.id === selectedPageId) renderSnapshot();
  }

  // Make the captured HTML previewable inside a sandboxed iframe:
  // - drop external scripts so the page is never hydrated (it stays the server output);
  //   inline scripts stay so streamed Suspense boundaries get swapped in
  // - add <base> so CSS/images load from the Next.js app; target="_blank" plus the
  //   sandbox (no allow-popups) stops links from navigating away from the snapshot
  function prepareForPreview(html, pageUrl) {
    let origin = "";
    try {
      origin = new URL(pageUrl).origin;
    } catch {
      // keep relative URLs as they are
    }

    const withoutScripts = html.replace(
      /<script\b[^>]*\bsrc\s*=[^>]*>[\s\S]*?<\/script\s*>/gi,
      "",
    );
    const base = `<base href="${origin}/" target="_blank">`;
    return /<head\b[^>]*>/i.test(withoutScripts)
      ? withoutScripts.replace(/<head\b[^>]*>/i, (tag) => tag + base)
      : base + withoutScripts;
  }

  function renderSnapshot() {
    const page = selectedPageId !== null ? pages.get(selectedPageId) : null;
    const frame = document.getElementById(ID_SNAPSHOT_FRAME);
    const source = document.getElementById(ID_SNAPSHOT_SOURCE);
    const titleEl = document.getElementById(ID_SNAPSHOT_TITLE);
    const noticeEl = document.getElementById(ID_SNAPSHOT_NOTICE);
    if (!page || !frame || !source) return;

    if (titleEl) {
      titleEl.textContent = `${page.method} ${displayPath(page.url)} · ${page.status} · ${formatBytes(page.size)}`;
      titleEl.title = page.url;
    }

    // RSC payloads aren't HTML, so they only have a source view
    const canRender = page.snapshotType === "html";
    const tab = canRender ? snapshotTab : "source";
    document.querySelectorAll(".snapshot-tabs .tab").forEach((button) => {
      button.classList.toggle("active", button.dataset.tab === tab);
      button.setAttribute("aria-selected", String(button.dataset.tab === tab));
      if (button.dataset.tab === "rendered") button.disabled = !canRender;
    });

    const data = snapshotBodies.get(page.id);
    const notices = [];
    if (!data) notices.push("Loading snapshot…");
    else if (data.error) {
      notices.push(
        "This snapshot is no longer stored by the inspector server (it keeps the 20 most recent).",
      );
    } else {
      if (data.truncated) notices.push("Body truncated at 2 MB.");
      if (page.aborted) {
        notices.push("The client disconnected before the response finished.");
      }
      if (tab === "rendered") {
        notices.push(
          "Server HTML without hydration: client-only UI won't appear.",
        );
      }
    }
    if (noticeEl) {
      noticeEl.textContent = notices.join(" ");
      noticeEl.hidden = notices.length === 0;
    }

    const body = data && !data.error ? data.body : "";
    frame.hidden = tab !== "rendered";
    source.hidden = tab !== "source";

    // only reload the iframe when the snapshot changes
    const frameKey = data && !data.error ? page.id : "";
    if (frame.dataset.snapshotId !== frameKey) {
      frame.dataset.snapshotId = frameKey;
      frame.srcdoc = canRender && body ? prepareForPreview(body, page.url) : "";
    }
    source.textContent = body;
  }

  function setupSnapshotViewer() {
    document.querySelectorAll(".snapshot-tabs .tab").forEach((button) => {
      button.addEventListener("click", () => {
        snapshotTab = button.dataset.tab;
        renderSnapshot();
      });
    });

    const copyButton = document.getElementById(ID_SNAPSHOT_COPY);
    if (copyButton) {
      copyButton.addEventListener("click", async () => {
        const data = snapshotBodies.get(selectedPageId);
        if (!data || data.error) {
          showToast("Snapshot isn't available to copy", "error");
          return;
        }
        try {
          await copyToClipboard(data.body);
          showToast("Snapshot source has been copied to clipboard");
        } catch (e) {
          console.error("next-inspect: copy snapshot failed", e);
          showToast("Failed to copy snapshot to clipboard", "error");
        }
      });
    }

    const closeButton = document.getElementById(ID_SNAPSHOT_CLOSE);
    if (closeButton) closeButton.addEventListener("click", () => selectPage(null));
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
      pages.clear();
      snapshotBodies.clear();
      selectedId = null;
      selectPage(null);
    });
  }

  addToolTipToWaterfall();
  persistAccordion(ID_WATERFALL_ACCORDION, STORAGE_KEY_WATERFALL_OPEN);
  persistAccordion(ID_SNAPSHOTS_ACCORDION, STORAGE_KEY_SNAPSHOTS_OPEN);
  setupSnapshotViewer();
  setupFilter();
  setupClearLogs();
} catch (e) {
  console.error("next-inspect: Error: ", e);
}
