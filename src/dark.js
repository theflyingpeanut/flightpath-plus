"use strict";
// Dark mode. Reads the colours the page actually uses and replaces light surfaces and the dark
// text on them. Areas that are already dark (header, flight card) and the map are left alone.
const Dark = (() => {
  const SKIP = ".gm-style, #bfm-times, #bfm-summary, #bfm-table, [data-bfm-card], script, style, iframe, img, video, canvas";
  const SKIP_LOGO = ".gm-style, [data-bfm-card]";
  const root = document.documentElement;
  const onLight = new WeakMap(); // element -> was its original background light (and is now dark)?
  const original = new WeakMap(); // element -> text colour the page itself gives it
  const LOGO = /airline|operator|logotype/i;
  const path = (img) => img.src.replace(/^https?:\/\/[^/]+/, "");
  let icons = [];
  let on = false, queue = new Set(), frame = 0, wait = 0, lastFlush = 0, hovered = new Set();

  // Newer notations such as oklch() or color(): let the browser paint one pixel and read it back
  const painted = new Map();
  let brush = null;
  function paint(text) {
    if (!/^(oklch|oklab|lch|lab|color|hwb|hsl)a?\(/.test(text || "")) return null;
    if (!painted.has(text)) {
      brush ||= new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
      brush.clearRect(0, 0, 1, 1);
      brush.fillStyle = text;
      brush.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = brush.getImageData(0, 0, 1, 1).data;
      painted.set(text, `rgba(${r}, ${g}, ${b}, ${a / 255})`);
    }
    return painted.get(text);
  }

  function parse(text) {
    const m = /^rgba?\(([\d.]+),? ([\d.]+),? ([\d.]+)(?:(?:,| \/) ([\d.]+))?\)$/.exec(paint(text) || text || "");
    if (!m) return null;
    const [r, g, b] = [m[1], m[2], m[3]].map((x) => x / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: h * 60, s, l, a: m[4] === undefined ? 1 : Number(m[4]), grey: d < 0.06 };
  }
  const hsl = (c, s, l) => `hsl(${Math.round(c.h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
  function surface(c) {
    if (!c.grey) return hsl(c, Math.min(c.s, 0.5), 0.2);
    return c.l > 0.98 ? "#242424" : c.l > 0.92 ? "#181818" : hsl(c, 0, Math.min(0.36, 1.1 - c.l));
  }
  const ink = (c) => c.grey ? hsl(c, 0, 0.93 - 0.55 * c.l) : hsl(c, Math.min(c.s, 0.85), 0.72);

  // A light section inside a dark frame, as in the live map's flight panel. Small light things on
  // dark areas (badges, search field, buttons) are meant to stand out and stay as they are.
  function section(e) {
    if (e.matches("input, textarea, select, button, a, [role=button]")) return false;
    const r = e.getBoundingClientRect();
    return !r.width || !r.height || r.width * r.height > 3000;
  }

  // Flightradar24's bright blue section bars in the live map's flight panel, and blue parts inside them.
  // Small blue badges and buttons keep their colour.
  const live = Parse.isLiveMap(location.pathname);
  const bars = new WeakSet();
  function bar(e, bg) {
    bars.delete(e);
    if (!live || !bg || bg.a <= 0.5 || bg.h < 195 || bg.h > 225 || bg.s < 0.35 || bg.l < 0.3 || bg.l > 0.62) return false;
    const r = e.getBoundingClientRect();
    if (!bars.has(e.parentElement) && !(r.width >= 240 && r.width <= 600 && r.height >= 20)) return false;
    bars.add(e);
    return true;
  }

  function plan(e, out) {
    const parent = e.parentElement;
    const context = e === document.body ? true : onLight.get(parent) ?? true;
    const cs = getComputedStyle(e);
    const marks = [], vars = {};
    original.set(e, cs.color);
    const bg = parse(cs.backgroundColor);
    let light = context;
    if (e !== document.body && bg && bg.a > 0.5) {
      // A light box holding nothing but a picture is a logo tile: logos are drawn for light backgrounds
      let tile = !e.textContent.trim() && (e.querySelector("img") || cs.backgroundImage.includes("url("));
      // A grey strip with a small picture is an icon, not a logo: darken it and turn the icon light
      const pictures = tile && bg.grey && bg.l < 0.95 && !cs.backgroundImage.includes("url(") ? [...e.querySelectorAll("img")] : [];
      if (pictures.length && pictures.every((i) => i.width <= 40 && !LOGO.test(path(i)))) { tile = false; icons.push(...pictures); }
      light = !tile && bg.l > 0.62 && (bg.grey || bg.l > 0.66) && (context || section(e));
      if (light) { marks.push("bg"); vars["--bfm-bg"] = surface(bg); }
      // A coloured surface that stays as it is: text on it must not inherit our light ink
      else if (context) { marks.push("ink"); vars["--bfm-ink"] = cs.color; }
    }
    if (!light && bar(e, bg)) marks.push("bar");
    onLight.set(e, light);
    if (light) {
      const text = parse(cs.color);
      if (text && text.l < 0.6) { marks.push("ink"); vars["--bfm-ink"] = ink(text); }
      const line = cs.borderWidth !== "0px" && parse(cs.borderTopWidth !== "0px" ? cs.borderTopColor : cs.borderBottomWidth !== "0px" ? cs.borderBottomColor : cs.borderRightWidth !== "0px" ? cs.borderRightColor : cs.borderLeftColor);
      if (line && line.a > 0 && (line.l > 0.6 || line.l < 0.45)) { marks.push("line"); vars["--bfm-line"] = line.l > 0.6 ? "#444" : "#999"; }
      if (e.ownerSVGElement) for (const [mark, value] of [["fill", cs.fill], ["stroke", cs.stroke]]) {
        const c = parse(value);
        if (c && c.grey && c.l < 0.5) marks.push(mark);
      }
    }
    if (marks.length) out.push([e, marks, vars]);
  }

  function unmark(e) {
    e.removeAttribute("data-bfm-dark");
    for (const v of ["--bfm-bg", "--bfm-ink", "--bfm-line"]) e.style.removeProperty(v);
  }

  // Applies the colours to these elements and everything in them, or only to the element itself if it is in `alone`.
  // Parents before children: an element's colours depend on the surface it sits on.
  function apply(starts, alone) {
    const all = new Set();
    for (const s of starts) {
      if (alone?.has(s)) { all.add(s); continue; }
      const walk = document.createTreeWalker(s, NodeFilter.SHOW_ELEMENT, (n) => n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
      for (let n = s; n; n = walk.nextNode()) all.add(n);
    }
    // Colour transitions would otherwise report values halfway between our colours and the page's
    for (const s of starts) {
      const inherited = original.get(s.parentElement);
      if (inherited) s.style.setProperty("--bfm-was", inherited);
      if (alone?.has(s)) s.setAttribute("data-bfm-alone", "");
      s.setAttribute("data-bfm-measuring", inherited ? "was" : "");
    }
    for (const n of all) if (n.hasAttribute("data-bfm-dark")) unmark(n);
    // Read every original colour first, then write, so changes do not influence what is read
    const out = [];
    icons = [];
    for (const n of all) plan(n, out);
    for (const s of starts) if (!alone?.has(s)) for (const i of s.querySelectorAll("[data-bfm-icon]")) i.removeAttribute("data-bfm-icon");
    for (const i of icons) i.setAttribute("data-bfm-icon", "");
    for (const [e, marks, vars] of out) {
      for (const [k, v] of Object.entries(vars)) e.style.setProperty(k, v);
      e.setAttribute("data-bfm-dark", marks.join(" "));
    }
    for (const s of starts) {
      if (!alone?.has(s)) for (const img of s.querySelectorAll("img")) {
        if (LOGO.test(path(img)) && !img.closest(SKIP_LOGO)) img.toggleAttribute("data-bfm-logo", onLight.get(img.parentElement) === true);
      }
      s.setAttribute("data-bfm-measuring", "");
      s.style.removeProperty("--bfm-was");
    }
    if (starts.length) getComputedStyle(starts[0]).color; // apply the new colours before transitions are allowed again
    for (const s of starts) { s.removeAttribute("data-bfm-measuring"); s.removeAttribute("data-bfm-alone"); }
  }

  const usable = (n) => n.isConnected && document.body.contains(n) && !n.closest(SKIP);
  function flush() {
    cancelAnimationFrame(frame);
    clearTimeout(wait);
    frame = wait = 0;
    if (!on || !document.body) return;
    queueChanges(watcher.take());
    const starts = [...queue].filter((n) => usable(n) && ![...ancestors(n)].some((p) => queue.has(p)));
    queue = new Set();
    if (starts.length) apply(starts);
    lastFlush = performance.now();
    queueChanges(watcher.take(), true); // only our own changes since the last look
    if (queue.size === 0) { cancelAnimationFrame(frame); clearTimeout(wait); frame = wait = 0; }
  }

  // A change on an element holding much of the page, such as a class on <body> while the map is dragged, rarely
  // changes colours. It is looked at once things are quiet, in small portions while the browser has nothing to do.
  const LARGE = 200, PORTION = 100;
  const size = (e) => e.getElementsByTagName("*").length;
  const large = new Set();
  let line = [], quiet = 0, since = 0, idle = 0;
  function later(e) {
    large.add(e);
    since ||= performance.now();
    clearTimeout(quiet);
    quiet = setTimeout(() => {
      const again = [...large].filter((n) => usable(n) && ![...ancestors(n)].some((p) => large.has(p)));
      large.clear();
      since = 0;
      line = [...again, ...line.filter((n) => !again.some((a) => a.contains(n)))];
      idle ||= requestIdleCallback(portion, { timeout: 1000 });
    }, performance.now() - since > 3000 ? 0 : 400);
  }
  function portion(deadline) {
    idle = 0;
    if (!on) { line = []; return; }
    queueChanges(watcher.take());
    do {
      const starts = [], alone = new Set();
      let count = 0;
      while (line.length && count < PORTION) {
        const e = line[0];
        if (!usable(e)) { line.shift(); continue; }
        const n = size(e);
        if (n <= LARGE) { line.shift(); starts.push(e); count += n + 1; continue; }
        if (starts.length) break;
        line.shift();
        starts.push(e);
        alone.add(e);
        line.unshift(...e.children);
        break;
      }
      if (starts.length) apply(starts, alone);
      queueChanges(watcher.take(), true);
    } while (line.length && deadline.timeRemaining() > 6);
    if (line.length) idle ||= requestIdleCallback(portion, { timeout: 1000 });
  }

  function* ancestors(n) {
    for (let p = n.parentElement; p; p = p.parentElement) yield p;
  }
  // New parts at once, before they are seen. Changed ones at most ten times a second.
  function add(node, changed) {
    if (node.nodeType !== 1) return;
    if (changed && size(node) > LARGE) return later(node);
    queue.add(node);
    if (frame) return;
    const pause = 100 - (performance.now() - lastFlush);
    if (changed && pause > 0) wait ||= setTimeout(flush, pause);
    else frame = requestAnimationFrame(flush);
  }

  function queueChanges(list, own) {
    if (own) list = list.filter((m) => m.type === "childList");
    for (const m of list) {
      if (m.type === "childList") { m.addedNodes.forEach((n) => add(n)); continue; }
      const now = m.target.getAttribute(m.attributeName);
      if (now === m.oldValue) continue;
      // Inline styles change all the time while things move; only colour changes matter
      if (m.attributeName === "style" && colours(now) === colours(m.oldValue)) continue;
      if (m.target === root) { if (document.body) add(document.body, true); }
      else add(m.target, true);
    }
  }
  const colours = (style) => (style || "").split(";").filter((x) => /^\s*(background|color)/.test(x)).join();
  const watcher = watchPage(queueChanges, { childList: true, attributes: true, attributeOldValue: true,
    attributeFilter: ["class", "style", "aria-expanded", "aria-selected", "aria-current", "aria-pressed", "data-state", "data-headlessui-state", "data-active", "data-selected"] });

  // Rows that light up under the pointer would show light text on a light colour
  function hover(e) {
    if (!on || (!hovered.size && e.target.closest?.(".gm-style"))) return;
    for (const n of hovered) if (!n.matches(":hover")) { n.removeAttribute("data-bfm-hover"); hovered.delete(n); }
    for (let n = e.target; n?.nodeType === 1 && n !== document.body; n = n.parentElement) {
      if (hovered.has(n) || !onLight.get(n) || n.matches(SKIP)) continue;
      const bg = parse(getComputedStyle(n).backgroundColor);
      if (bg && bg.a > 0.3 && bg.l > 0.62) { n.setAttribute("data-bfm-hover", ""); hovered.add(n); }
    }
  }

  function set(value) {
    if (value === on) return;
    on = value;
    root.toggleAttribute("data-bfm-theme", on);
    if (on) {
      watcher.start();
      document.addEventListener("mouseover", hover, true);
      if (document.body) add(document.body);
    } else {
      watcher.stop();
      line = [];
      document.removeEventListener("mouseover", hover, true);
      for (const n of document.querySelectorAll("[data-bfm-dark]")) unmark(n);
      for (const n of document.querySelectorAll("[data-bfm-logo]")) n.removeAttribute("data-bfm-logo");
      for (const n of document.querySelectorAll("[data-bfm-icon]")) n.removeAttribute("data-bfm-icon");
      for (const n of hovered) n.removeAttribute("data-bfm-hover");
      hovered.clear();
    }
  }
  // Large areas that are still light, for fixing them. Element names and colours only, no text from the page.
  function details() {
    const name = (e) => `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}${typeof e.className === "string" && e.className ? "." + e.className.trim().split(/\s+/).slice(0, 6).join(".") : ""}`;
    const lines = [`${on ? "Dark mode on" : "Dark mode off"}, version ${browser.runtime.getManifest().version}, ${innerWidth}x${innerHeight}`];
    const look = (from, note) => {
      for (const e of from.querySelectorAll("*")) {
        const shadow = e.openOrClosedShadowRoot || e.shadowRoot;
        if (shadow && !e.id.startsWith("bfm-")) look(shadow, " (shadow)");
        const r = e.getBoundingClientRect(), cs = getComputedStyle(e), bg = parse(cs.backgroundColor);
        if (e.tagName === "IFRAME" && r.width > 100 && r.height > 50) lines.push(`frame ${Math.round(r.width)}x${Math.round(r.height)} ${name(e)}`);
        const lit = bg && bg.a > 0.5 && bg.l > 0.62, picture = cs.backgroundImage !== "none";
        if (lines.length > 40 || r.width * r.height < 3000 || r.bottom < 0 || r.top > innerHeight || !(lit || picture)) continue;
        const above = [];
        for (let p = e.parentElement; p && above.length < 6; p = p.parentElement) above.push(`${name(p)} ${getComputedStyle(p).backgroundColor}`);
        lines.push(`${Math.round(r.width)}x${Math.round(r.height)}${note} ${name(e)} bg ${cs.backgroundColor}${picture ? " image " + cs.backgroundImage.slice(0, 80) : ""} marks "${e.getAttribute("data-bfm-dark") || ""}"${e.closest(".gm-style") ? " in map" : ""} < ${above.join(" < ")}`);
      }
    };
    look(document, "");
    return lines.join("\n");
  }
  return { set, details };
})();
