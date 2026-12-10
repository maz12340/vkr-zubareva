(() => {
  const virtualOrigin = "https://onboarding.invalid";
  const entryPath = "/demo/";
  const storageName = `staff-onboarding:${location.pathname.replace(/\/index\.html$/, "/")}`;
  const parser = new DOMParser();
  // Fetch strips cookie headers from browser requests and responses. These headers stay inside the demo.
  const worker = createWorker(class extends Response {
    constructor(body, options) {
      super(body, options);
      Object.defineProperty(this, "headers", { value: new Headers(options?.headers) });
    }
  });
  let storage;
  let SQL;
  let database;
  let cookies = {};
  let busy = false;
  let renderedPath;

  const pagePath = () => location.hash.startsWith("#/") ? location.hash.slice(1) : entryPath;

  function updateCookies(response) {
    const headers = response.headers.getSetCookie?.() ?? [];
    const values = headers.length ? headers : (response.headers.get("set-cookie") ?? "").split(/,\s*(?=__Host-)/);
    let changed = false;
    for (const value of values) {
      const [, name, token] = /^(__Host-pps-[\w-]+)=([\da-f]*)(?:;|$)/.exec(value) ?? [];
      if (name && (cookies[name] ?? "") !== token) {
        if (token) cookies[name] = token;
        else delete cookies[name];
        changed = true;
      }
    }
    return changed;
  }

  function render(content, path) {
    const page = parser.parseFromString(content, "text/html");
    for (const link of page.body.querySelectorAll('a[href^="/"]:not([href^="//"])')) {
      link.href = `#${link.getAttribute("href")}`;
    }
    const issuedUrl = page.querySelector("#issued-url");
    if (issuedUrl) issuedUrl.textContent = new URL("#/sign-in/", location.href).href;
    const notice = document.createElement("p");
    notice.className = "html-demo-info";
    notice.textContent = storage
      ? "HTML-демо · Прогресс хранится в этом браузере. Используйте учебные данные."
      : "HTML-демо · Хранилище браузера недоступно. После закрытия или обновления страницы прогресс сбросится.";
    document.title = page.title;
    document.body.replaceChildren(...page.body.childNodes, notice);
    initializePageControls();
    renderedPath = path;
    window.scrollTo(0, 0);
  }

  async function download(response) {
    const disposition = response.headers.get("Content-Disposition");
    const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
    const filename = encoded ? decodeURIComponent(encoded) : /filename="([^"]+)"/i.exec(disposition)?.[1];
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = filename ?? "document";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function dispatch(path, method, data, navigation) {
    if (storage) {
      const snapshot = await loadSnapshot(storage);
      database?.close();
      database = openBrowserDatabase(SQL, snapshot?.data);
      cookies = snapshot?.cookies ?? {};
    }
    const bindings = browserBindings(database);
    let sessionChanged = false;
    for (let redirectCount = 0; redirectCount < 8; redirectCount++) {
      const headers = { Cookie: Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; ") };
      if (method === "POST") headers.Origin = virtualOrigin;
      const url = new URL(path, virtualOrigin);
      if (url.origin !== virtualOrigin) throw new Error("Unexpected route origin");
      const request = new Request(url, { method, body: data });
      const localHeaders = new Headers(request.headers);
      for (const [name, value] of Object.entries(headers)) localHeaders.set(name, value);
      Object.defineProperty(request, "headers", { value: localHeaders });
      const response = await worker.fetch(request, bindings.env);
      sessionChanged = updateCookies(response) || sessionChanged;
      const next = response.headers.get("Location");
      if (response.status === 303 && next) {
        path = next;
        method = "GET";
        data = undefined;
        continue;
      }
      if (storage && (bindings.changed() || sessionChanged)) {
        await saveSnapshot(storage, { data: database.export(), cookies });
      }
      if (response.headers.has("Content-Disposition")) return download(response);
      const content = await response.text();
      const urlHash = `#${path}`;
      if (location.hash !== urlHash) {
        const update = navigation === "push" ? "pushState" : "replaceState";
        history[update](null, "", urlHash);
      }
      render(content, path);
      return;
    }
    throw new Error("Too many redirects");
  }

  async function navigate(path, { method = "GET", data, navigation = "push" } = {}) {
    if (busy) return;
    busy = true;
    document.body.setAttribute("aria-busy", "true");
    try {
      const run = () => dispatch(path, method, data, navigation);
      if (navigator.locks && storage) await navigator.locks.request(storageName, run);
      else await run();
    } catch (error) {
      console.error("HTML demo navigation failed", error);
      const notice = document.createElement("p");
      notice.className = "html-demo-info";
      notice.setAttribute("role", "alert");
      notice.textContent = "Действие не удалось завершить. Обновите страницу и попробуйте ещё раз.";
      document.body.prepend(notice);
    } finally {
      busy = false;
      document.body.removeAttribute("aria-busy");
    }
  }

  document.addEventListener("submit", event => {
    const form = event.target;
    const action = form.getAttribute("action");
    if (!action?.startsWith("/")) return;
    event.preventDefault();
    const values = new FormData(form, event.submitter);
    if (form.method === "get") {
      const url = new URL(action, virtualOrigin);
      url.search = new URLSearchParams(values).toString();
      navigate(url.pathname + url.search);
      return;
    }
    navigate(action, {
      method: "POST",
      data: form.enctype === "multipart/form-data" ? values : new URLSearchParams(values),
    });
  });

  document.addEventListener("click", event => {
    const link = event.target.closest("a[href^='#']");
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const href = link.getAttribute("href");
    if (href.startsWith("#/")) navigate(href.slice(1));
    else document.getElementById(href.slice(1))?.scrollIntoView();
  });

  window.addEventListener("hashchange", () => {
    if (pagePath() !== renderedPath) navigate(pagePath(), { navigation: "replace" });
  });

  async function start() {
    SQL = await initSqlJs({ wasmBinary: Uint8Array.from(atob(databaseBinary), char => char.charCodeAt(0)) });
    try {
      storage = await openBrowserStorage(storageName);
      await loadSnapshot(storage);
    } catch (error) {
      console.warn("Browser storage unavailable", error);
      storage?.close();
      storage = undefined;
      database = openBrowserDatabase(SQL);
    }
    await navigate(pagePath(), { navigation: "replace" });
  }

  start().catch(error => {
    console.error("HTML demo startup failed", error);
    document.querySelector("#app-startup [role='status']").textContent =
      "Демо не загрузилось. Откройте index.html в актуальном Chrome, Edge или Firefox.";
  });
})();
