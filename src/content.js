"use strict";
(() => {
  const DEFAULTS = { zoom: true, times: true, layout: true, deltas: true, list: true, auto: false, table: true, dark: true, badge: true };
  const MAX_FLIGHTS = 100; // flight numbers remembered
  const MAX_LISTED = 400; // flights remembered per number
  let settings = { ...DEFAULTS };
  let clockMode = "airport"; // or "utc" or "own"
  let favourites = {}; // flight number, call sign or "reg:" + registration -> { note, added }
  const root = document.documentElement;
  const store = browser.storage.local;

  // ---------- Zoom without Ctrl ----------
  // The map only zooms on Ctrl + scroll, so a plain scroll over it is re-sent with Ctrl held.
  window.addEventListener("wheel", (e) => {
    if (!settings.zoom || !onData() || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !e.deltaY) return;
    if (!e.target.closest?.(".gm-style")) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    e.target.dispatchEvent(new WheelEvent("wheel", {
      bubbles: true, cancelable: true, composed: true, ctrlKey: true,
      deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode,
      clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY
    }));
  }, { capture: true, passive: false });

  // ---------- Small helpers ----------
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const PANEL_CSS = `
    :host{all:initial}
    .box{font:14px/1.35 "Open Sans",system-ui,sans-serif;color:#fff;background:#2b2b2bf2;border-radius:12px;padding:14px 16px;box-sizing:border-box}
    .title{font-weight:600;color:#fff}
    .sub{color:#bdbdbd;font-size:12px}
    .big{font-size:26px;font-weight:600;color:#b79cff;margin:2px 0}
    .facts{display:flex;flex-wrap:wrap;gap:10px 28px;margin-top:8px}
    .facts b{display:block;font-weight:600;font-size:15px}
    a{color:#8ecbff} a:focus-visible,button:focus-visible{outline:2px solid #8ecbff;outline-offset:2px}
    button{font:inherit;color:#fff;background:#454545;border:0;border-radius:16px;padding:6px 14px;margin-top:12px;cursor:pointer}
    button:hover{background:#5a5a5a}
    .stars{display:flex;flex-wrap:wrap;gap:0 8px} .star[aria-pressed=true]{color:#b79cff}
    .fixed{display:flex;flex-direction:column;max-height:calc(100vh - 126px);overflow:auto}
    .list{display:flex;flex-direction:column;min-height:0;margin-top:14px;border-top:1px solid #555;padding-top:10px}
    .steps{display:flex;gap:8px;margin:8px 0}
    .steps a,.steps span{flex:1;text-align:center;border-radius:16px;padding:5px 8px;background:#454545;color:#fff;text-decoration:none}
    .steps a:hover{background:#5a5a5a} .steps span{opacity:.4}
    .rows{overflow-y:auto;overscroll-behavior:contain;min-height:96px;max-height:260px;scrollbar-width:thin;scrollbar-color:#777 transparent}
    .rows a{display:grid;grid-template-columns:1fr auto;gap:0 8px;padding:6px 8px;border-radius:8px;color:#fff;text-decoration:none}
    .rows a:hover{background:#454545} .rows a[aria-current]{background:#b79cff;color:#222}
    .rows a[aria-current] .sub{color:#444} .rows .sub{grid-column:1/-1}
    .fleet{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;align-items:baseline;margin-top:14px}
    .fleet h3{grid-column:1/-1;font-size:12px;font-weight:400;color:#bdbdbd;margin:0} .route{font-weight:600;white-space:nowrap}
    .types{display:flex;flex-wrap:wrap;gap:6px} .type{border:1px solid #666;border-radius:14px;padding:2px 10px;white-space:nowrap}`;
  function makePanel(id) {
    const host = el("div");
    host.id = id;
    const shadow = host.attachShadow({ mode: "closed" });
    const box = el("div", "box");
    shadow.append(el("style", "", PANEL_CSS), box);
    return { host, box, key: "" };
  }
  // Redraw only when the content changed, so our own edits cannot trigger endless updates
  function draw(panel, key, build) {
    if (panel.key === key) return;
    panel.key = key;
    panel.box.replaceChildren(...build());
  }
  function fact(label, value) {
    const n = el("div");
    n.append(el("span", "sub", label), el("b", "", value));
    return n;
  }
  const routeFacts = (r) => {
    const f = el("div", "facts");
    if (!r.own) f.append(fact("Fastest", Parse.format(r.fastest)), fact("Slowest", Parse.format(r.slowest)));
    if (r.late !== null) f.append(fact("Arrives on average", Parse.punctuality(r.late)));
    return f;
  };
  const plural = (n) => `${n} flight${n === 1 ? "" : "s"}`;

  // ---------- Flight history page ----------
  const summary = makePanel("bfm-summary");
  let savedKey = "";
  let summaryInserts = 0;

  // Starts from each visible "Landed ..." and climbs to the smallest element that holds a whole flight.
  function findRows() {
    const rows = [];
    const seen = new Set();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walk.nextNode())) {
      if (!/^\s*landed\b/i.test(node.data)) continue;
      let n = node.parentElement;
      if (!n.getClientRects().length) continue;
      for (let up = 0; n && n !== document.body && up < 8; up++, n = n.parentElement) {
        const text = n.innerText;
        if ((text.match(/\blanded\b/gi) || []).length > 1) break;
        const data = Parse.row(textPieces(n, true)) || Parse.row(text.split(/[\n\t]+/));
        if (!data) continue;
        if (!seen.has(n)) { seen.add(n); rows.push({ data, element: n }); }
        break;
      }
    }
    return rows;
  }

  // The page's own playback link for one listed flight
  function playbackLink(row) {
    for (let n = row, up = 0; n && n !== document.body && up < 4; up++, n = n.parentElement) {
      const ids = new Set([...n.querySelectorAll("a[href]")].map((a) => Parse.playbackId(a.href)).filter(Boolean));
      if (ids.size) return ids.size === 1 ? [...ids][0] : null;
    }
    return null;
  }

  // The innermost element whose whole text is the flight time
  function timeElement(row, minutes) {
    return [...row.querySelectorAll("*")].filter((n) => Parse.duration(n.innerText) === minutes).pop();
  }

  function textPieces(n, displayed = false) {
    const out = [];
    const walk = n.ownerDocument.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const t = Parse.clean(walk.currentNode.data);
      if (!t || (displayed && !walk.currentNode.parentElement.getClientRects().length)) continue;
      if (/^\d+ ?m(in)?$/i.test(t) && /^\d+ ?h$/i.test(out[out.length - 1] || "")) out[out.length - 1] += " " + t;
      else out.push(t);
    }
    return out;
  }

  // Every listed flight, upcoming ones included, for the table on the playback page
  function readTable(body, displayed, ofAircraft = false, elements = []) {
    const table = [];
    const seen = new Set(), keys = new Set();
    const walk = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode() && table.length < MAX_LISTED) {
      const t = walk.currentNode.data;
      if (!Parse.isDate(t) && !Parse.isStatus(t)) continue;
      let n = walk.currentNode.parentElement;
      if (displayed && !n.getClientRects().length) continue;
      for (let up = 0; n && n !== body && up < 8; up++, n = n.parentElement) {
        if (seen.has(n)) break;
        const pieces = textPieces(n, displayed);
        if (pieces.filter(Parse.isStatus).length > 1) break;
        const f = Parse.listing(pieces, ofAircraft);
        if (!f) continue;
        seen.add(n);
        const key = [f.date, f.from.name, f.to.name, f.std, f.atd].join();
        if (keys.has(key)) break;
        keys.add(key);
        const ids = new Set([...n.querySelectorAll("a[href]")].map((a) => Parse.playbackId(a.getAttribute("href"))).filter(Boolean));
        f.id = ids.size === 1 ? [...ids][0] : "";
        const plane = [...n.querySelectorAll("a[href]")].map((a) => new URL(a.getAttribute("href"), location.origin))
          .find((u) => u.origin === location.origin && /^\/data\/aircraft\/[\w-]+$/.test(u.pathname) && Parse.clean(u.pathname.split("/").pop()).toUpperCase() === f.reg);
        f.plane = plane ? plane.pathname : "";
        table.push(f);
        elements.push({ element: n });
        break;
      }
    }
    return table;
  }

  let listRoot = null; // the flight list on a history or aircraft page
  function listContainer(rows) {
    let n = rows[0].element.parentElement;
    while (n && rows.length > 1 && !n.contains(rows[rows.length - 1].element)) n = n.parentElement;
    return (listRoot = n?.closest("table") || n);
  }

  // Structure and text around the first listed flight, for fixing the reader. Holds nothing from the account menu.
  function pageDetails() {
    const walk = document.createTreeWalker(document.querySelector("main") || document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walk.nextNode())) if (/landed/i.test(node.data) && node.parentElement.getClientRects().length) break;
    let n = node?.parentElement;
    for (let i = 0; n?.parentElement && i < 4 && n.outerHTML.length < 3000; i++) n = n.parentElement;
    return n ? n.outerHTML.slice(0, 8000) : `No visible "Landed" text. Title: ${document.title}`;
  }

  const describe = (r) => r.own ? "Flightradar24's figure for the last seven days" : `Based on ${plural(r.count)}`;
  let firstSeen = 0;

  function updateHistory(flight) {
    if (!flight) return;
    firstSeen ||= Date.now();
    const rows = findRows();
    let routes = Parse.routes(rows.map((r) => r.data));
    if (!routes.length) {
      const own = Parse.sentence(document.body.innerText);
      if (own) routes = [own];
    }

    for (const { data, element } of rows) {
      const cell = timeElement(element, data.minutes);
      if (!cell) continue;
      const r = routes.find((x) => Parse.routeKey(x) === Parse.routeKey(data));
      const diff = data.minutes - r.average;
      const text = settings.deltas && r.count > 1 ? (diff > 0 ? `+${diff}` : diff < 0 ? `\u2212${-diff}` : "\u00b10") : null;
      if (text === null) cell.removeAttribute("data-bfm-delta");
      else if (cell.getAttribute("data-bfm-delta") !== text) {
        cell.setAttribute("data-bfm-delta", text);
        cell.setAttribute("data-bfm-side", diff > 0 ? "slower" : "faster");
      }
    }

    const flights = [];
    for (const { data, element } of rows) {
      const id = playbackLink(element);
      if (id) flights.push({ id, date: data.date, from: data.from, to: data.to, minutes: data.minutes });
    }
    const key = flight + JSON.stringify(routes);
    const table = readTable(document.body, true);
    if (!flights.length) flights.push(...table.filter((f) => f.id).map(({ id, date, from, to, minutes }) => ({ id, date, from, to, minutes })));
    const saveKey = key + JSON.stringify(table);
    if ((routes.length || table.length) && saveKey !== savedKey) {
      savedKey = saveKey;
      save(flight, routes, flights, table);
    }
    if (!settings.times) return summary.host.remove();
    if (!routes.length && table.length) return summary.host.remove(); // listed, but without flight times
    if (!routes.length) {
      // The list may still be loading, so wait before saying it cannot be read
      if (Date.now() - firstSeen < 5000) return void setTimeout(schedule, 1000);
      showUnreadable();
      return;
    }
    summary.host.classList.remove("bfm-floating");
    const before = rows.length ? listContainer(rows) : null;
    if (!summary.host.isConnected || (before && summary.host.parentElement === document.body)) {
      if (summaryInserts++ > 5) return; // the page keeps removing it, so give up quietly
      if (before) before.before(summary.host);
      else document.body.append(summary.host);
    }
    if (!before) summary.host.classList.add("bfm-floating");
    draw(summary, key + JSON.stringify([Parse.fleet(table), flight in favourites]), () => {
      const main = routes[0];
      const out = [
        el("div", "sub", `Average flight time, ${Parse.label(main.from)} to ${Parse.label(main.to)}`),
        el("div", "big", Parse.format(main.average)),
        el("div", "sub", describe(main)),
        routeFacts(main)
      ];
      const others = routes.slice(1).sort((a, b) => b.count - a.count);
      if (others.length) out.push(el("div", "sub", "\u00a0"), el("div", "title", "Other routes flown under this number"));
      for (const r of others.slice(0, 5)) {
        out.push(el("div", "sub", `${Parse.label(r.from)} to ${Parse.label(r.to)}: ${Parse.format(r.average)} on average (${plural(r.count)})`));
      }
      out.push(...fleetSummary(table, "", Parse.routeKey(main)));
      out.push(star(flight, `${main.from.name} to ${main.to.name}`));
      return out;
    });
  }

  // ---------- Aircraft page ----------
  // Remembers the listed flights of this aircraft, so a replay opened from here can offer the others.
  const FROM = "bfm-from"; // which aircraft page this tab came from
  function updateAircraft(reg) {
    const elements = [];
    const table = readTable(document.body, true, true, elements);
    if (!table.length) return;
    showUsage(reg, table, elements);
    sessionStorage.setItem(FROM, reg);
    const key = reg + JSON.stringify(table);
    if (key === savedKey) return;
    savedKey = key;
    const timed = table.filter((f) => f.minutes !== null && /^landed/i.test(f.status)).map((f) => ({ ...f, late: null }));
    const list = table.filter((f) => f.id).map(({ id, date, from, to, minutes }) => ({ id, date, from, to, minutes }));
    save("reg:" + reg, Parse.routes(timed), list, table);
  }

  function showUsage(reg, table, elements) {
    if (!settings.times) return summary.host.remove();
    if (!summary.host.isConnected) {
      if (summaryInserts++ > 5) return;
      listContainer(elements).before(summary.host);
    }
    const u = Parse.usage(table, FlightTime.dayOf);
    planeDay = u.perDay;
    draw(summary, JSON.stringify([reg, u, "reg:" + reg in favourites]), () => {
      const out = [];
      const date = (ms) => new Date(ms).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
      if (u.perDay !== null) {
        out.push(el("div", "sub", `Average flight time per day, ${reg}`), el("div", "big", Parse.format(u.perDay)),
          el("div", "sub", `${plural(u.flights)} over ${u.days} day${u.days === 1 ? "" : "s"}, ${date(u.first)} to ${date(u.last)}, days on the ground included`));
        if (u.untimed) out.push(el("div", "sub", `${plural(u.untimed)} without a listed flight time not counted`));
      } else out.push(el("div", "title", reg), el("div", "sub", "No flown flights with a flight time are listed."));
      if (u.pairs.length) {
        const box = el("div", "fleet");
        box.append(el("h3", "", "Most flown routes"));
        for (const p of u.pairs.slice(0, 5)) box.append(el("span", "route", `${p.from.code || p.from.name} ${p.back ? "\u2194" : "\u2192"} ${p.to.code || p.to.name}`), el("span", "", `${p.from.name} ${p.back ? "and" : "to"} ${p.to.name}: ${plural(p.count)}`));
        if (u.pairs.length > 5) box.append(el("span", "sub", `and ${u.pairs.length - 5} more`));
        out.push(box);
      }
      out.push(star("reg:" + reg, ""));
      return out;
    });
  }

  // ---------- Favourites ----------
  function star(key, note) {
    const saved = key in favourites, name = key.replace(/^reg:/, "");
    const b = el("button", "star", `${saved ? "\u2605" : "\u2606"} ${name}`);
    b.title = saved ? `Remove ${name} from favourites` : `Add ${name} to favourites`;
    b.setAttribute("aria-label", b.title);
    b.setAttribute("aria-pressed", String(saved));
    b.addEventListener("click", async () => {
      const { favourites: now = {} } = await store.get("favourites");
      if (key in now) delete now[key]; else now[key] = { note, added: Date.now() };
      await store.set({ favourites: now });
    });
    return b;
  }

  function showUnreadable() {
    if (!summary.host.isConnected) document.body.append(summary.host);
    summary.host.classList.add("bfm-floating");
    draw(summary, "unreadable", () => {
      const b = el("button", "", "Copy page details");
      b.addEventListener("click", async () => {
        await navigator.clipboard.writeText(pageDetails());
        b.textContent = "Copied";
      });
      return [el("div", "title", "No flight times found here"),
        el("div", "sub", "If the page lists landed flights, copy the page details and paste them into a bug report. Remove anything personal first."), b];
    });
  }

  // ---------- Background load of the history page ----------
  // At most one request per opened replay, none if the saved list is recent and already holds this replay.
  const HOUR = 3600e3;
  const auto = { state: "idle", asked: "", details: "" };

  // Reads flights from a fetched page. It is not displayed, so this works on text nodes, not on layout.
  function readFetched(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    for (const n of doc.querySelectorAll("script,style,template,noscript")) n.remove();
    const flights = new Map();
    for (const a of doc.querySelectorAll("a[href]")) {
      const id = Parse.playbackId(a.getAttribute("href"));
      if (!id || flights.has(id)) continue;
      for (let n = a.parentElement, up = 0; n && n !== doc.body && up < 8; up++, n = n.parentElement) {
        const text = textPieces(n);
        if (text.filter((t) => /^landed\b/i.test(t)).length > 1) break;
        const data = Parse.row(text);
        if (data) { flights.set(id, { id, ...data }); break; }
      }
    }
    const list = [...flights.values()];
    const own = Parse.sentence(doc.body.textContent);
    return { list, table: readTable(doc.body, false), routes: list.length ? Parse.routes(list) : own ? [own] : [] };
  }

  // What the fetched page holds around its first replay link, for fixing the reader
  function fetchedDetails(html, status) {
    const at = html.search(/data\/playback\/|"playback"|Landed/i);
    return `Status ${status}, ${html.length} characters, first match at ${at}\n` + (at < 0 ? "" : html.slice(Math.max(0, at - 2500), at + 3500));
  }

  async function autoLoad(flight) {
    const id = Parse.playbackId(location.href);
    if (!ready || !settings.auto || !(settings.times || settings.table) || !flight || !id || document.hidden || auto.asked === id) return;
    auto.asked = id;
    const entry = known[flight];
    if (entry?.rows && entry.list?.some((f) => f.id === id) && Date.now() - entry.saved < 6 * HOUR) return;
    const path = historyPath(flight);
    const { pause = {} } = await store.get("pause");
    if (Date.now() < Math.max(pause.all || 0, pause[path] || 0)) return;
    auto.state = "loading";
    schedule();
    let html = "", status = 0;
    try {
      const get = typeof content !== "undefined" && content.fetch ? content.fetch.bind(content) : fetch;
      const res = await get(new URL(path, location.origin).href, { credentials: "include" });
      status = res.status;
      if (res.ok) html = await res.text();
      const found = readFetched(html);
      if (found.routes.length || found.table.length) {
        if (!found.list.length) found.list = found.table.filter((f) => f.id);
        await save(flight, found.routes, found.list.map(({ id, date, from, to, minutes }) => ({ id, date, from, to, minutes })), found.table);
        auto.state = found.list.length ? "done" : "failed";
      } else auto.state = "failed";
    } catch (e) {
      auto.state = "failed";
    }
    if (auto.state === "failed") {
      auto.details = fetchedDetails(html, status);
      // Refused or limited: leave the site alone for a day. Unreadable: retry this flight in an hour.
      if ([401, 403, 429].includes(status) || status >= 500) pause.all = Date.now() + 24 * HOUR;
      else pause[path] = Date.now() + HOUR;
      await store.set({ pause });
    }
    schedule();
  }

  async function save(flight, routes, list, table) {
    const { flights = {} } = await store.get("flights");
    list = Parse.mergeFlights(list, flights[flight]?.list || [], MAX_LISTED);
    flights[flight] = { routes, list, rows: table.length, saved: Date.now() };
    const names = Object.keys(flights).sort((a, b) => flights[a].saved - flights[b].saved);
    for (const old of names.slice(0, Math.max(0, names.length - MAX_FLIGHTS))) {
      delete flights[old];
      await store.remove("table:" + old);
    }
    await store.set({ ["table:" + flight]: table, flights });
  }

  // ---------- Playback page ----------
  const times = makePanel("bfm-times");
  // Drawn separately from the times, so the list keeps its scroll position while the playback runs
  times.box.classList.add("fixed");
  const head = { box: el("div"), key: "" };
  const list = { box: el("div", "list"), key: "" };
  times.box.append(head.box, list.box);
  let card = null;
  let mapParts = [];
  let known = {};
  let ready = false;
  let layoutFailed = false;
  let cardMargin = 0;

  function findCard() {
    if (card?.isConnected) return card;
    card = null;
    let altitude = null, kml = null, graph = null, node;
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while ((node = walk.nextNode()) && !(altitude && kml)) {
      const t = node.data.trim();
      if (!altitude && /^(barometric|calibrated) altitude$/i.test(t)) altitude = node.parentElement;
      else if (altitude && /^kml$/i.test(t)) kml = node.parentElement;
      else if (altitude && !graph && /^graph$/i.test(t)) graph = node.parentElement;
    }
    kml ||= graph; // the download buttons may be missing on some accounts
    if (!altitude || !kml) return null;
    let n = altitude;
    while (n && !n.contains(kml)) n = n.parentElement;
    if (!n || n === document.body || n.querySelector(".gm-style")) return null;
    return (card = n);
  }

  // ---------- Full flight table below the map ----------
  const TABLE_CSS = `
    :host{all:initial;display:block;--ink:#1c1c1c;--soft:#666;--card:#fff;--head:#f7f7f7;--line:#d9d9d9;--chip:#eee;--link:#005f9e;--hover:#f6f3fd;--now:#e4dafb;--reg:#ffdf80;--regink:#5c4300;--fast:#1a7f37;--slow:#b35900;--good:#c6f6c3;--late:#ffe9a6;--bad:#ffd0cc;--series:#2a78d6}
    :host([data-dark]){color-scheme:dark;--ink:#ededed;--soft:#ababab;--card:#242424;--head:#1c1c1c;--line:#444;--chip:#3a3a3a;--link:#7cc4ff;--hover:#303030;--now:#43346e;--reg:#5c4a12;--regink:#ffe08a;--fast:#6fd08c;--slow:#ffb066;--good:#1f4d26;--late:#5a4710;--bad:#6b2723;--series:#3987e5}
    .card{font:15px/1.4 "Open Sans",system-ui,sans-serif;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden}
    .top{display:flex;justify-content:space-between;align-items:center;padding:20px 24px}
    .buttons{display:flex;flex-wrap:wrap;gap:8px}
    .tools{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;padding:0 24px 16px}
    .tools label{display:flex;gap:6px;align-items:center;font-size:13px;color:var(--soft)}
    select{font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:8px;padding:5px 8px;max-width:260px} select:focus-visible{outline:2px solid var(--link);outline-offset:2px}
    .zones{display:flex;margin-left:auto;background:var(--chip);border-radius:16px} .zones button[aria-pressed=true]{background:var(--now);font-weight:600}
    .day{font-size:11px;color:var(--soft);margin-left:3px} .none{padding:24px;color:var(--soft)}
    .chart{position:relative;padding:0 24px 20px} .chart h3{font-size:15px;font-weight:600;margin:0} .chart svg{display:block;overflow:visible;margin-top:8px;touch-action:pan-y} .chart svg:focus-visible{outline:2px solid var(--link);outline-offset:4px}
    .chart text{font-size:12px;fill:var(--soft)} .chart .strong{fill:var(--ink);font-weight:600} .grid{stroke:var(--line);stroke-width:1} .avg{stroke:var(--soft);stroke-width:1.5;stroke-dasharray:6 4}
    .line{fill:none;stroke:var(--series);stroke-width:2;stroke-linejoin:round;stroke-linecap:round} .dot{fill:var(--series);stroke:var(--card);stroke-width:2} .cross{stroke:var(--soft);stroke-width:1}
    .tip{position:absolute;pointer-events:none;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:6px 10px;font-size:13px;white-space:nowrap;box-shadow:0 2px 8px #0003} .tip b{display:block;font-size:15px}
    h2{font-size:20px;font-weight:600;margin:0} .sub{color:var(--soft);font-size:13px}
    button{font:inherit;color:var(--ink);background:var(--chip);border:0;border-radius:16px;padding:6px 14px;cursor:pointer} button:hover{background:var(--line)}
    a{color:var(--link);font-weight:600;text-decoration:none} a:hover{text-decoration:underline}
    a:focus-visible,button:focus-visible{outline:2px solid var(--link);outline-offset:2px}
    .fleet{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;align-items:baseline;padding:0 24px 20px}
    .fleet h3{grid-column:1/-1;font-size:13px;font-weight:600;color:var(--soft);margin:0} .route{font-weight:600;white-space:nowrap}
    .types{display:flex;flex-wrap:wrap;gap:6px} .type{border:1px solid var(--line);border-radius:14px;padding:2px 10px;white-space:nowrap}
    .scroll{overflow-x:auto} table{border-collapse:collapse;width:100%}
    th{font-size:12px;font-weight:600;color:var(--soft);text-align:left;text-transform:uppercase;background:var(--head)}
    th,td{padding:9px 8px;white-space:nowrap} th:first-child,td:first-child{padding-left:24px} th:last-child,td:last-child{padding-right:24px}
    tbody tr{border-top:1px solid var(--line)} tbody tr:hover{background:var(--hover)} tbody tr.now{background:var(--now)}
    .date{font-weight:600} .code{font-size:11px;font-weight:600;border:1px solid #999;border-radius:4px;padding:0 4px;margin-left:6px}
    .reg{font-size:12px;font-weight:600;background:var(--reg);color:var(--regink);border-radius:4px;padding:1px 5px;margin-left:6px}
    .delta{display:block;font-size:11px;font-weight:600} .faster{color:var(--fast)} .slower{color:var(--slow)}
    .status{border-radius:14px;padding:3px 10px;background:var(--chip)} .good{background:var(--good)} .late{background:var(--late)} .bad{background:var(--bad)}`;
  const below = { host: el("div"), box: el("div", "card"), key: "" };
  below.host.id = "bfm-table";
  below.host.attachShadow({ mode: "closed" }).append(el("style", "", TABLE_CSS), below.box);
  let belowInserts = 0, collapsed = false, table = { flight: "", rows: [] };

  // The departure and arrival card, the first thing under the map
  function airportsBlock() {
    let a = null, b = null, node;
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while ((node = walk.nextNode()) && !b) {
      const t = node.data.trim();
      if (!a && /^scheduled departure$/i.test(t)) a = node.parentElement;
      else if (a && /^scheduled arrival$/i.test(t)) b = node.parentElement;
    }
    if (!b) return null;
    let n = a;
    while (n && !n.contains(b)) n = n.parentElement;
    if (!n || n === document.body || (card && n.contains(card))) return null;
    const box = (e) => e.getBoundingClientRect();
    while (n.parentElement !== document.body && n.parentElement.tagName !== "MAIN" && box(n.parentElement).height - box(n).height < 8 && !(card && n.parentElement.contains(card))) n = n.parentElement;
    return n;
  }

  // The aircraft on this replay, by the page's own link to it
  function playedAircraft() {
    const a = [...document.querySelectorAll('a[href*="/data/aircraft/"]')].find((n) => n.origin === location.origin && Parse.aircraft(n.pathname) === Parse.clean(n.textContent).toUpperCase());
    return a ? Parse.aircraft(a.pathname) : null;
  }

  // Which list to show: the aircraft's flights if the replay was opened from there or nothing else is known
  let chosen = "";
  function sources(flight) {
    const here = Parse.playbackId(location.href);
    const holds = (key) => !!known[key]?.list?.some((f) => f.id === here);
    let referrer = null;
    try { referrer = Parse.aircraft(new URL(document.referrer).pathname); } catch (e) { /* opened directly */ }
    const cameFrom = sessionStorage.getItem(FROM) || referrer;
    const plane = [cameFrom, playedAircraft()].map((r) => r && "reg:" + r).find((k) => k && holds(k)) || null;
    const number = flight && known[flight]?.list?.length ? flight : null;
    const main = [plane, number].includes(chosen) && chosen ? chosen : plane && (cameFrom === plane.slice(4) || !number) ? plane : number || flight;
    return { plane, main, other: main === plane ? number : plane };
  }
  const named = (source) => source.replace(/^reg:/, "");

  const applyTheme = () => {
    const dark = settings.dark && (live || onData());
    Dark.set(dark);
    below.host.toggleAttribute("data-dark", dark);
  };

  function placeTable() {
    if (below.host.isConnected) return true;
    if (belowInserts++ > 5) return false;
    const rect = (e) => e.getBoundingClientRect();
    const block = airportsBlock();
    below.host.style.margin = "0";
    if (block) {
      block.after(below.host);
      if (rect(below.host).top >= rect(block).bottom - 1 && rect(below.host).width > rect(block).width * 0.9) {
        below.host.style.maxWidth = `${rect(block).width}px`;
        const next = below.host.nextElementSibling;
        const above = 40 - (rect(below.host).top - rect(block).bottom);
        const under = next ? 40 - (rect(next).top - rect(below.host).bottom) : 40;
        below.host.style.margin = `${Math.max(0, above)}px 0 ${Math.max(0, under)}px`;
        if (Math.abs(rect(below.host).left - rect(block).left) > 2) below.host.style.marginLeft = `${rect(block).left - rect(below.host).left}px`;
        return true;
      }
    }
    // The page is built differently than expected: put the table at the end of the content
    (document.querySelector("main") || document.body).append(below.host);
    below.host.style.cssText = "max-width:1280px;margin:40px auto";
    return true;
  }

  async function loadTable(flight) {
    const key = "table:" + flight;
    table = { flight, rows: (await store.get(key))[key] || [] };
    schedule();
  }

  // Which aircraft types flew each route, above the table
  function fleetSummary(rows, here, first) {
    const fleet = Parse.fleet(rows, here, first);
    if (!fleet.length) return [];
    const flown = fleet.reduce((n, r) => n + r.total, 0);
    const box = el("div", "fleet");
    box.append(el("h3", "", `Aircraft types on the ${plural(flown)} already flown`));
    for (const r of fleet.slice(0, 6)) {
      const types = el("div", "types");
      for (const t of r.types) {
        const chip = el("span", "type");
        chip.append(el("b", "", t.code), `${t.name ? " " + t.name : ""}: ${plural(t.count)}`);
        types.append(chip);
      }
      box.append(el("span", "route", `${r.from.code || r.from.name} \u2192 ${r.to.code || r.to.name}`), types);
    }
    if (fleet.length > 6) box.append(el("span", "sub", `and ${fleet.length - 6} more routes`));
    return [box];
  }

  // ---------- Filters, times and chart of the table ----------
  const NO_FILTER = { route: "", type: "", status: "" };
  let filter = { ...NO_FILTER }, filterFor = "", chartOpen = false;
  const matches = (f, except = "") => (except === "route" || !filter.route || Parse.routeKey(f) === filter.route)
    && (except === "type" || !filter.type || f.type === filter.type) && (except === "status" || !filter.status || Parse.group(f.status) === filter.status);
  const short = (f) => `${f.from.code || f.from.name} \u2192 ${f.to.code || f.to.name}`;

  function filterBar(rows, shown, timesKnown) {
    const bar = el("div", "tools");
    const pick = (name, title, value, text) => {
      const all = new Map();
      for (const f of rows) if (value(f)) all.set(value(f), text(f));
      if (all.size < 2) return;
      const count = (v) => rows.filter((f) => matches(f, name) && (!v || value(f) === v)).length;
      const label = el("label", "", title), select = el("select");
      select.dataset.key = name;
      select.append(new Option(`All (${count("")})`, ""));
      for (const [v, t] of [...all].map(([v, t]) => [v, t, count(v)]).sort((a, b) => b[2] - a[2])) select.append(new Option(`${t} (${count(v)})`, v));
      select.value = filter[name];
      select.addEventListener("change", () => { filter = { ...filter, [name]: select.value }; update(); });
      label.append(select);
      bar.append(label);
    };
    pick("route", "Route", Parse.routeKey, short);
    pick("type", "Aircraft", (f) => f.type, (f) => f.type);
    pick("status", "Status", (f) => Parse.group(f.status), (f) => Parse.group(f.status));
    if (shown.length < rows.length) {
      const b = el("button", "", "Clear filters");
      b.dataset.key = "clear";
      b.addEventListener("click", () => { filter = { ...NO_FILTER }; update(); });
      bar.append(b);
    }
    if (timesKnown) {
      const group = el("div", "zones");
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", "Time zone of the table");
      for (const [mode, text, hint] of [["airport", "Airport time", "Local time at each airport"], ["utc", "UTC", "Coordinated universal time"], ["own", "My time", FlightTime.own()]]) {
        const b = el("button", "", text);
        b.title = hint;
        b.dataset.key = "zone-" + mode;
        b.setAttribute("aria-pressed", String(mode === clockMode));
        b.addEventListener("click", () => { clockMode = mode; store.set({ clock: mode }); update(); });
        group.append(b);
      }
      bar.append(group);
    }
    return bar;
  }

  const svg = (tag, attrs, text) => {
    const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text !== undefined) n.textContent = text;
    return n;
  };

  // Flight time of each landed flight on one route, oldest to newest. Only called while the chart is open.
  function chart(shown, here, width) {
    const flown = shown.filter((f) => f.minutes !== null && /^landed/i.test(f.status) && FlightTime.dayOf(f.date) !== null);
    const counts = new Map();
    for (const f of flown) counts.set(Parse.routeKey(f), (counts.get(Parse.routeKey(f)) || 0) + 1);
    const playing = flown.find((f) => f.id && f.id === here);
    const key = playing ? Parse.routeKey(playing) : [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
    const data = flown.filter((f) => Parse.routeKey(f) === key).reverse().map((f) => ({ f, t: FlightTime.dayOf(f.date) })).sort((a, b) => a.t - b.t);
    const box = el("div", "chart");
    if (data.length < 2) { box.append(el("div", "sub", "The chart needs at least two landed flights with a flight time on the same route.")); return box; }
    const mins = data.map((d) => d.f.minutes), average = Math.round(mins.reduce((a, b) => a + b, 0) / mins.length);
    box.append(el("h3", "", `Flight time, ${Parse.label(data[0].f.from)} to ${Parse.label(data[0].f.to)}`),
      el("div", "sub", `${plural(data.length)}${counts.size > 1 ? ". Use the route filter to see another route" : ""}`));
    const lo = Math.min(...mins), hi = Math.max(...mins);
    const step = [5, 10, 15, 30, 60, 120, 240].find((s) => (hi - lo) / s <= 4) || 480;
    const bottom = Math.max(0, Math.floor((lo - step / 4) / step) * step), top = Math.ceil((hi + step / 4) / step) * step;
    const W = Math.max(320, width), H = 230, L = 74, R = 112, T = 12, B = 28;
    const t0 = data[0].t, t1 = data[data.length - 1].t;
    // Flights on the same day would sit on top of each other, so then they are spread evenly instead
    const byDate = new Set(data.map((d) => d.t)).size === data.length;
    const x = (i) => L + 6 + (W - L - R - 12) * (byDate ? (data[i].t - t0) / (t1 - t0) : i / (data.length - 1));
    const y = (m) => T + (H - T - B) * (1 - (m - bottom) / (top - bottom));
    const s = svg("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, tabindex: 0, role: "img", "aria-label": `Flight times from ${Parse.format(lo)} to ${Parse.format(hi)}, average ${Parse.format(average)}. Arrow keys step through the flights.` });
    s.dataset.key = "chart";
    for (let m = bottom; m <= top; m += step) s.append(svg("line", { class: "grid", x1: L, x2: W - R, y1: y(m), y2: y(m) }), svg("text", { x: L - 10, y: y(m) + 4, "text-anchor": "end" }, Parse.format(m)));
    s.append(svg("line", { class: "avg", x1: L, x2: W - R, y1: y(average), y2: y(average) }),
      svg("text", { x: W - R + 8, y: y(average) - 3 }, "Average"), svg("text", { class: "strong", x: W - R + 8, y: y(average) + 12 }, Parse.format(average)));
    s.append(svg("path", { class: "line", d: data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.f.minutes).toFixed(1)}`).join("") }));
    if ((W - L - R) / data.length >= 14) data.forEach((d, i) => s.append(svg("circle", { class: "dot", cx: x(i), cy: y(d.f.minutes), r: 5 })));
    const at = playing ? data.findIndex((d) => d.f === playing) : -1;
    if (at >= 0) {
      const side = x(at) > W - R - 60 ? "end" : x(at) < L + 60 ? "start" : "middle";
      const up = y(playing.minutes) > T + 26;
      s.append(svg("circle", { class: "dot", cx: x(at), cy: y(playing.minutes), r: 7 }), svg("text", { class: "strong now-label", x: x(at), y: y(playing.minutes) + (up ? -13 : 23), "text-anchor": side }, "Playing"));
    }
    for (const [i, anchor] of [[0, "start"], [data.length - 1, "end"]]) s.append(svg("text", { x: x(i), y: H - 6, "text-anchor": anchor }, data[i].f.date));
    const cross = svg("line", { class: "cross", y1: T, y2: H - B }), dot = svg("circle", { class: "dot", r: 6 }), tip = el("div", "tip");
    const hide = () => { cross.style.display = dot.style.display = tip.style.display = "none"; };
    let current = -1;
    const point = (i) => {
      current = i;
      const f = data[i].f, diff = f.minutes - average;
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i));
      dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(f.minutes));
      cross.style.display = dot.style.display = tip.style.display = "";
      tip.replaceChildren(el("b", "", Parse.format(f.minutes)), `${f.date}${f.type || f.flight ? ", " + (f.type || f.flight) : ""}`, el("div", "", diff ? `${Math.abs(diff)} min ${diff > 0 ? "above" : "below"} average` : "Exactly average"));
      const left = 24 + x(i) + 14;
      tip.style.left = `${left + tip.offsetWidth > W + 24 ? left - 28 - tip.offsetWidth : left}px`;
      tip.style.top = `${s.getBoundingClientRect().top - box.getBoundingClientRect().top + T}px`;
    };
    s.append(cross, dot);
    s.addEventListener("pointermove", (e) => {
      const px = e.clientX - s.getBoundingClientRect().left;
      let best = 0;
      for (let i = 1; i < data.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
      point(best);
    });
    s.addEventListener("pointerleave", hide);
    s.addEventListener("blur", hide);
    s.addEventListener("keydown", (e) => {
      const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!move) return;
      e.preventDefault();
      e.stopPropagation();
      point(current < 0 ? (move > 0 ? 0 : data.length - 1) : Math.min(data.length - 1, Math.max(0, current + move)));
    });
    hide();
    box.append(s, tip);
    return box;
  }

  function drawTable(flight, other) {
    const ofAircraft = flight.startsWith("reg:");
    if (table.flight !== flight) { table = { flight, rows: [] }; loadTable(flight); }
    const rows = settings.table ? table.rows : [];
    if (!rows.length) return below.host.remove();
    const here = Parse.playbackId(location.href);
    const routes = known[flight]?.routes || [];
    if (filterFor !== flight) { filterFor = flight; filter = { ...NO_FILTER }; }
    const shown = rows.filter((f) => matches(f));
    const width = chartOpen && !collapsed ? Math.round(below.box.clientWidth) - 48 : 0;
    const focused = below.box.getRootNode().activeElement?.dataset.key;
    const before = below.key;
    draw(below, JSON.stringify([flight, other, here, collapsed, routes, rows, filter, clockMode, chartOpen, width]), () => {
      const top = el("div", "top");
      const heading = el("div");
      heading.append(el("h2", "", `All ${named(flight)} flights`), el("span", "sub", `${shown.length < rows.length ? `${shown.length} of ` : ""}${plural(rows.length)}, as listed on the ${ofAircraft ? "aircraft's" : "flight history"} page`));
      const fold = el("button", "", collapsed ? "Show list" : "Hide list");
      fold.setAttribute("aria-expanded", String(!collapsed));
      fold.addEventListener("click", () => { collapsed = !collapsed; update(); });
      const buttons = el("div", "buttons");
      if (other) {
        const swap = el("button", "", `Show ${named(other)} flights`);
        swap.addEventListener("click", () => { chosen = other; update(); });
        buttons.append(swap);
      }
      if (!collapsed) {
        const b = el("button", "", chartOpen ? "Hide chart" : "Show flight time chart");
        b.dataset.key = "chart-button";
        b.setAttribute("aria-expanded", String(chartOpen));
        b.addEventListener("click", () => { chartOpen = !chartOpen; update(); });
        buttons.append(b);
      }
      buttons.append(fold);
      top.append(heading, buttons);
      const summary = fleetSummary(rows, here);
      if (collapsed) return [top, ...summary];
      const timesKnown = FlightTime.pageUsesAirportTime(rows);
      const mode = timesKnown ? clockMode : "airport";
      const tools = filterBar(rows, shown, timesKnown);
      const graph = chartOpen ? [chart(shown, here, width)] : [];
      if (!shown.length) return [top, ...summary, tools, ...graph, el("div", "none", "No flights match these filters.")];
      const zone = mode === "utc" ? "UTC" : FlightTime.own();
      // A clock time as the page shows it, or moved to the chosen time zone
      const clockCell = (n, f, moments, field) => {
        if (mode === "airport" || !f[field]) return void n.append(f[field] || "\u2013");
        const s = FlightTime.show(f[field], moments[field], zone, f.date);
        n.append(s.text);
        if (s.day) n.append(el("span", "day", `${s.day > 0 ? "+" : "\u2212"}${Math.abs(s.day)}d`));
        if (!s.known) { n.append(el("span", "day", "local")); n.title = "Time zone of this airport unknown, shown in airport time"; }
      };
      const t = el("table"), hr = el("tr"), body = el("tbody"), thead = el("thead");
      for (const h of ["Date", "From", "To", ofAircraft ? "Flight" : "Aircraft", "Flight time", "STD", "ATD", "STA", "Status", ""]) hr.append(el("th", "", h));
      thead.append(hr);
      const cell = (tr, text, cls) => { const td = el("td", cls || "", text || "\u2013"); tr.append(td); return td; };
      for (const f of shown) {
        const moments = mode === "airport" ? null : FlightTime.moments(f);
        const tr = el("tr", f.id && f.id === here ? "now" : "");
        cell(tr, f.date, "date");
        for (const p of [f.from, f.to]) { const td = cell(tr, p.name); if (p.code) td.append(el("span", "code", p.code)); }
        const plane = cell(tr, ofAircraft && f.flight ? " " : f.type);
        if (ofAircraft && f.flight) { const a = el("a", "", f.flight); a.href = Parse.historyPath(f.flight); plane.append(a); }
        if (f.reg) {
          const reg = el(f.plane ? "a" : "span", "reg", f.reg);
          if (f.plane) reg.href = f.plane;
          plane.append(reg);
        }
        const time = cell(tr, f.minutes === null ? "" : Parse.format(f.minutes));
        const r = routes.find((x) => Parse.routeKey(x) === Parse.routeKey(f));
        if (f.minutes !== null && r?.count > 1 && settings.deltas) {
          const diff = f.minutes - r.average;
          time.append(el("span", `delta ${diff > 0 ? "slower" : "faster"}`, `${diff > 0 ? "+" : diff < 0 ? "\u2212" : "\u00b1"}${Math.abs(diff)} min`));
        }
        for (const field of ["std", "atd", "sta"]) { const td = el("td"); clockCell(td, f, moments, field); tr.append(td); }
        const status = cell(tr, " ");
        const pill = el("span", `status ${Parse.tone(f)}`);
        clockCell(pill, f, moments, "status");
        status.append(pill);
        const play = cell(tr, " ");
        if (f.id === here && here) play.textContent = "Playing";
        else if (f.id) { const a = el("a", "", "Play \u203a"); a.href = `/data/playback/${f.id}`; play.append(a); }
        body.append(tr);
      }
      t.append(thead, body);
      const scroll = el("div", "scroll");
      scroll.append(t);
      return [top, ...summary, tools, ...graph, scroll];
    });
    // Redrawing replaces the controls, so give the keyboard focus back
    if (focused && below.key !== before) below.box.querySelector(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
    placeTable();
  }

  function clearLayout() {
    for (const n of document.querySelectorAll("[data-bfm-map]")) n.removeAttribute("data-bfm-map");
    for (const n of document.querySelectorAll("[data-bfm-card]")) n.removeAttribute("data-bfm-card");
    root.style.removeProperty("--bfm-map-height");
    root.style.removeProperty("--bfm-card-shift");
    root.style.removeProperty("--bfm-card-pull");
    mapParts = [];
  }

  // Never scale the card (CSS zoom or transform): the site positions its progress slider in measured pixels.
  function dockCard() {
    const map = document.querySelector(".gm-style");
    if (!map || !card?.hasAttribute("data-bfm-card")) return;
    root.style.setProperty("--bfm-card-shift", "0px");
    const gap = map.getBoundingClientRect().bottom - 14 - card.getBoundingClientRect().bottom;
    root.style.setProperty("--bfm-card-shift", `${gap}px`);
    // Moving the card up leaves its old space behind, so pull the content below up as well
    root.style.setProperty("--bfm-card-pull", `${cardMargin + Math.min(0, gap)}px`);
  }
  const cardSize = new ResizeObserver(dockCard); // long airline names or photos change its height

  // Map fills the window and the flight card sits inside its bottom edge.
  function applyLayout() {
    if (!settings.layout || layoutFailed) return;
    const map = document.querySelector(".gm-style");
    const box = findCard();
    if (!map || !box) return;
    if (mapParts.length && mapParts.every((n) => n.isConnected && n.hasAttribute("data-bfm-map")) && box.hasAttribute("data-bfm-card")) return;
    clearLayout();
    const height = map.getBoundingClientRect().height;
    if (height < 200) return;
    for (let n = map.parentElement; n && n !== document.body && n.tagName !== "MAIN"; n = n.parentElement) {
      if (Math.abs(n.getBoundingClientRect().height - height) > 2) break;
      mapParts.push(n);
    }
    if (!mapParts.length) return;
    const outer = mapParts[mapParts.length - 1];
    const top = outer.getBoundingClientRect().top + scrollY;
    root.style.setProperty("--bfm-map-height", `${Math.max(400, root.clientHeight - top)}px`);
    for (const n of mapParts) n.setAttribute("data-bfm-map", "");
    cardMargin = parseFloat(getComputedStyle(box).marginBottom) || 0;
    box.setAttribute("data-bfm-card", "");
    dockCard();
    cardSize.disconnect();
    cardSize.observe(box);
    // Check the result. If this page is built differently than expected, restore the original.
    const m = map.getBoundingClientRect(), c = box.getBoundingClientRect();
    if (c.bottom > m.bottom + 2 || c.top < m.top || c.width < 200 || Math.abs(m.bottom + scrollY - Math.max(root.clientHeight, top + 400)) > 4) {
      layoutFailed = true;
      clearLayout();
      console.info("Flightpath+: layout did not fit this page, original restored");
    }
  }

  function toggleCard() {
    root.toggleAttribute("data-bfm-hide-card");
    head.key = "";
    update();
  }

  // Never another route's figures. Nothing known for this flight: the same aircraft's flights on the same route.
  function playedRoute(flight, from, text) {
    const find = (key) => known[key]?.routes.find((r) => Parse.onRoute(r, text));
    const own = find(flight);
    return { own, route: own || (from.plane && find(from.plane)) };
  }

  function updatePlayback(flight) {
    applyLayout();
    autoLoad(flight);
    const box = findCard();
    const from = sources(flight);
    if (from.main) drawTable(from.main, from.other);
    else below.host.remove();
    if (!settings.times || !from.main) return times.host.remove();
    if (!times.host.isConnected) document.body.append(times.host);
    const text = box ? box.innerText : "";
    const routes = known[flight]?.routes || [];
    const { own, route } = playedRoute(flight, from, text);
    const date = Parse.utcDate(text);
    const local = date && date.toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" });
    const hidden = root.hasAttribute("data-bfm-hide-card");
    drawList(from.main);
    const plane = playedAircraft();
    draw(head, JSON.stringify([flight, plane, flight in favourites, "reg:" + plane in favourites, from.main, route, !!own, routes.length, auto.state, local, hidden, !!box]), () => {
      const out = [el("div", "title", flight || named(from.main))];
      if (route) {
        out.push(el("div", "sub", `Average flight time, ${Parse.label(route.from)} to ${Parse.label(route.to)}`), el("div", "big", Parse.format(route.average)),
          el("div", "sub", describe(route) + (own ? "" : ` by ${named(from.plane)}`)), routeFacts(route));
      } else if (auto.state === "loading") {
        out.push(el("div", "sub", "Loading flight times\u2026"));
      } else if (flight) {
        const link = el("a", "", "Open flight history");
        link.href = historyPath(flight);
        const p = el("div", "sub", routes.length ? "again: no landed flights were found for this route." : known[flight]?.rows ? "again: these flights are listed without flight times, so there is no average." : "to see the average flight time and pick other flights here.");
        p.prepend(link, " ");
        out.push(p);
      }
      if (auto.state === "failed") {
        const b = el("button", "", "Copy details");
        b.addEventListener("click", async () => {
          await navigator.clipboard.writeText(auto.details);
          b.textContent = "Copied";
        });
        out.push(el("div", "sub", "The flight list could not be loaded automatically. If you report this, copy the details and remove anything personal first."), b);
      }
      if (local) {
        const f = el("div", "facts");
        f.append(fact("Playback time, your time zone", local));
        out.push(f);
      }
      const stars = el("div", "stars");
      if (flight) stars.append(star(flight, route ? `${route.from.name} to ${route.to.name}` : ""));
      if (plane) stars.append(star("reg:" + plane, ""));
      out.push(stars);
      if (box) {
        const b = el("button", "", hidden ? "Show flight card (H)" : "Hide flight card (H)");
        b.addEventListener("click", toggleCard);
        out.push(b);
      }
      return out;
    });
  }

  function drawList(flight) {
    const flights = settings.list ? known[flight]?.list || [] : [];
    list.box.hidden = !flights.length;
    list.box.style.display = flights.length ? "" : "none";
    const here = Parse.playbackId(location.href);
    draw(list, JSON.stringify([flight, here, flights]), () => {
      const url = (f) => `/data/playback/${f.id}`;
      const at = flights.findIndex((f) => f.id === here);
      const step = (text, f) => {
        const n = el(f ? "a" : "span", "", text);
        if (f) { n.href = url(f); n.title = f.date; }
        return n;
      };
      const steps = el("div", "steps");
      if (at >= 0) steps.append(step("\u2039 Earlier", flights[at + 1]), step("Later \u203a", flights[at - 1]));
      const mixed = new Set(flights.map(Parse.routeKey)).size > 1;
      const rows = el("div", "rows");
      for (const f of flights) {
        const a = el("a");
        a.href = url(f);
        a.append(el("span", "", f.date), el("span", "", f.minutes === null ? "\u2013" : Parse.format(f.minutes)));
        if (mixed) a.append(el("span", "sub", `${f.from.code || f.from.name} \u2192 ${f.to.code || f.to.name}`));
        if (f.id === here) {
          a.setAttribute("aria-current", "page");
          requestAnimationFrame(() => { rows.scrollTop = a.offsetTop - rows.offsetTop - 60; });
        }
        rows.append(a);
      }
      const more = el("a", "", flight.startsWith("reg:") ? "Open aircraft page" : "Open flight history");
      more.href = flight.startsWith("reg:") ? `/data/aircraft/${named(flight).toLowerCase()}` : historyPath(flight);
      const note = el("div", "sub", " to refresh this list");
      note.style.marginTop = "8px";
      note.prepend(more);
      return [el("div", "title", `${named(flight)} flights`), steps, rows, note];
    });
  }

  window.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() !== "h" || e.ctrlKey || e.metaKey || e.altKey || !onPlayback() || !settings.times || !findCard()) return;
    if (e.target === below.host || e.target.closest?.("input,textarea,select,[contenteditable]")) return;
    toggleCard();
  });

  // ---------- Updates ----------
  const live = Parse.isLiveMap(location.pathname); // stays true while the map changes its own address
  const onData = () => location.pathname.startsWith("/data/");
  const onPlayback = () => location.pathname.startsWith("/data/playback/");
  const onHistory = () => /^\/data\/(flights|callsigns)\//.test(location.pathname);
  // The page's own link to this flight's history, or the address such pages normally have
  function historyPath(flight) {
    const own = [...document.querySelectorAll('a[href*="/data/callsigns/"], a[href*="/data/flights/"]')]
      .find((a) => a.origin === location.origin && a.pathname.split("/").length === 4 && a.pathname.split("/")[3].toUpperCase() === flight);
    return own ? own.pathname : Parse.historyPath(flight);
  }

  // ---------- Toolbar icon ----------
  // Shows the average flight time already known for this page, or no number. Never requests anything.
  // Firefox cuts a badge after about three characters, so hours as "5.2" or "12". The tooltip has the exact time.
  const badgeHours = (minutes) => minutes >= 597 ? String(Math.round(minutes / 60)) : (minutes / 60).toFixed(1);
  let planeDay = null;
  let toolbarKey = "";
  function updateToolbar(flight, reg) {
    let minutes = null, what = "";
    if (onPlayback() || onHistory()) {
      const route = onHistory() ? known[flight]?.routes[0] : playedRoute(flight, sources(flight), findCard()?.innerText || "").route;
      if (route) { minutes = route.average; what = `Average flight time, ${Parse.label(route.from)} to ${Parse.label(route.to)}`; }
    } else if (reg && planeDay !== null) { minutes = planeDay; what = `Average flight time per day, ${reg}`; }
    const badge = settings.badge && minutes !== null ? badgeHours(minutes) : "";
    const title = "Flightpath+" + (what ? `\n${what}: ${Parse.format(minutes)}` : "");
    const key = location.href + badge + title;
    if (key === toolbarKey) return;
    toolbarKey = key;
    browser.runtime.sendMessage({ type: "toolbar", badge, title }).catch(() => {});
  }

  function update() {
    applyTheme();
    if (!document.body) return;
    const flight = Parse.callSign(location.pathname) || Parse.flightNumber(document.title);
    if (onHistory()) { sessionStorage.removeItem(FROM); updateHistory(flight); }
    const reg = Parse.aircraft(location.pathname);
    if (reg) updateAircraft(reg);
    if (onPlayback()) updatePlayback(flight);
    else { times.host.remove(); below.host.remove(); if (mapParts.length) clearLayout(); }
    updateToolbar(flight, reg);
  }
  // The toolbar menu asks for this when someone reports a part that dark mode missed
  browser.runtime.onMessage.addListener((message, sender, reply) => { if (message === "dark-details") reply(Dark.details()); });
  let timer = 0;
  let cost = 0; // how long the last update took. Slow ones on large pages run less often.
  function run() {
    timer = 0;
    const start = performance.now();
    update();
    cost = performance.now() - start;
  }
  const schedule = () => { timer ||= setTimeout(run, Math.min(3000, Math.max(500, cost * 10))); };
  const soon = () => { clearTimeout(timer); timer = setTimeout(run, 30); }; // after a click, so it feels immediate
  // Clocks and adverts change all the time. Once the flight list is found, only changes to it or new lists matter.
  const LISTED = /landed|scheduled|est\.|estimated|cancel|diverted|unknown/i;
  function matters(m) {
    if (!listRoot?.isConnected || onPlayback()) return true;
    if (listRoot.contains(m.target)) return true;
    return m.type === "childList" && [...m.addedNodes, ...m.removedNodes].some((n) => n === summary.host || n.contains?.(listRoot) || LISTED.test(n.textContent));
  }

  document.addEventListener("visibilitychange", schedule);
  window.addEventListener("resize", () => { layoutFailed = false; clearLayout(); schedule(); });
  browser.storage.onChanged.addListener((changes) => {
    if (changes.favourites) favourites = changes.favourites.newValue || {};
    if (changes.clock) clockMode = changes.clock.newValue || "airport";
    if (changes.flights) known = changes.flights.newValue || {};
    if (table.flight && changes["table:" + table.flight]) table.rows = changes["table:" + table.flight].newValue || [];
    if (changes.settings) {
      settings = { ...DEFAULTS, ...changes.settings.newValue };
      layoutFailed = false;
      if (!settings.layout) clearLayout();
      if (!settings.times) root.removeAttribute("data-bfm-hide-card");
    }
    if (changes.favourites || changes.clock || changes.settings) soon();
    else schedule();
  });
  // A page restored by the Back button may have missed changes saved meanwhile
  window.addEventListener("pageshow", async (e) => {
    toolbarKey = ""; // the browser forgets the icon while a page loads or is left, so report again
    schedule();
    if (!e.persisted) return;
    known = (await store.get("flights")).flights || {};
    if (table.flight) await loadTable(table.flight);
    schedule();
  });
  store.get(["settings", "flights", "favourites", "clock"]).then((s) => {
    favourites = s.favourites || {};
    clockMode = s.clock || "airport";
    settings = { ...DEFAULTS, ...s.settings };
    known = s.flights || {};
    ready = true;
    applyTheme(); // before the page is painted, to avoid a white flash
    const watch = () => {
      watchPage((list) => { if (!timer && list.some(matters)) schedule(); }, { childList: true, characterData: true }).start();
      schedule();
    };
    if (onData()) return watch();
    // The live map changes constantly, so there only dark mode runs, unless it turns into a flight page
    const wait = setInterval(() => { if (onData()) { clearInterval(wait); watch(); } }, 2000);
  });
})();
