"use strict";
const boxes = [...document.querySelectorAll("input")];
browser.storage.local.get("settings").then(({ settings = {} }) => {
  for (const b of boxes) b.checked = settings[b.name] ?? b.dataset.default !== "off";
});
for (const b of boxes) b.addEventListener("change", () =>
  browser.storage.local.set({ settings: Object.fromEntries(boxes.map((x) => [x.name, x.checked])) }));
document.getElementById("version").textContent = `Version ${browser.runtime.getManifest().version}`;

const list = document.getElementById("favourites");
function show(favourites = {}) {
  const keys = Object.keys(favourites).sort((a, b) => favourites[b].added - favourites[a].added);
  document.getElementById("empty").hidden = keys.length > 0;
  list.replaceChildren(...keys.map((key) => {
    const plane = key.startsWith("reg:"), name = key.replace(/^reg:/, "");
    const row = document.createElement("li"), link = document.createElement("a"), title = document.createElement("b"), note = document.createElement("div"), remove = document.createElement("button");
    title.textContent = name;
    note.className = "sub";
    note.textContent = plane ? "Aircraft" : favourites[key].note || "Flight";
    link.href = "https://www.flightradar24.com" + (plane ? `/data/aircraft/${name.toLowerCase()}` : Parse.historyPath(name));
    link.append(title, note);
    link.addEventListener("click", (e) => { e.preventDefault(); browser.tabs.create({ url: link.href }); window.close(); });
    remove.textContent = "\u00d7";
    remove.title = `Remove ${name} from favourites`;
    remove.setAttribute("aria-label", remove.title);
    remove.addEventListener("click", async () => {
      const { favourites: now = {} } = await browser.storage.local.get("favourites");
      delete now[key];
      await browser.storage.local.set({ favourites: now });
    });
    row.append(link, remove);
    return row;
  }));
}
browser.storage.local.get("favourites").then((s) => show(s.favourites));
browser.storage.onChanged.addListener((c) => { if (c.favourites) show(c.favourites.newValue); });

const details = document.getElementById("details");
details.addEventListener("click", async () => {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    await navigator.clipboard.writeText(await browser.tabs.sendMessage(tab.id, "dark-details"));
    details.textContent = "Copied";
  } catch (e) {
    details.textContent = "Open Flightradar24 in this tab first";
  }
});

for (const a of document.querySelectorAll("[data-link]")) {
  const value = LINKS[a.dataset.link];
  if (value === null) { a.remove(); continue; }
  if (!value) { a.title = "Link coming soon"; a.setAttribute("aria-disabled", "true"); continue; }
  a.href = linkFor[a.dataset.link](value, browser.runtime.getManifest().version, navigator.userAgent);
  a.addEventListener("click", (e) => { e.preventDefault(); browser.tabs.create({ url: a.href }); window.close(); });
}
