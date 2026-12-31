"""Builds the Chrome version from ../src into better-flight-map-chrome.zip. Usage: build.py [host for tests] [output folder]"""
import json, os, shutil, subprocess, sys, zipfile
here = os.path.dirname(os.path.abspath(__file__)); src = os.path.join(here, "..", "src")
site = sys.argv[1] if len(sys.argv) > 1 else "https://www.flightradar24.com/*"
out = sys.argv[2] if len(sys.argv) > 2 else "/tmp/bfm-chrome/better-flight-map"
shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
def swap(name, pairs):
    s = open(os.path.join(src, name), encoding="utf8").read()
    for a, b in pairs:
        assert s.count(a) == 1, (name, a); s = s.replace(a, b)
    open(os.path.join(out, name), "w", encoding="utf8").write(s)
for n in ("zones.js", "parse.js", "watch.js", "time.js", "dark.js", "links.js", "page.css"): swap(n, [])
api = '"use strict";\nconst browser = globalThis.chrome;\n'
swap("popup.js", [('"use strict";\n', api)])
swap("popup.html", [])
swap("background.js", [('"use strict";\n', api)])
swap("content.js", [('"use strict";\n', api)])
m = json.load(open(os.path.join(src, "manifest.json")))
cs = m["content_scripts"][0]; cs["matches"] = [site]
json.dump({"manifest_version": 3, "name": m["name"], "version": m["version"], "description": m["description"],
  "minimum_chrome_version": "120", "permissions": ["storage"], "icons": {"48": "icon48.png", "128": "icon128.png"},
  "action": {"default_title": m["name"], "default_icon": "icon48.png", "default_popup": "popup.html"}, "background": {"service_worker": "background.js"}, "content_scripts": [cs]},
  open(os.path.join(out, "manifest.json"), "w"), indent=2)
for size in ("48", "128"):
    shutil.copy(os.path.join(here, f"icon{size}.png"), out)
if len(sys.argv) < 2:
    with zipfile.ZipFile(os.path.join(here, "..", "better-flight-map-chrome.zip"), "w", zipfile.ZIP_DEFLATED) as z:
        z.write(os.path.join(here, "INSTALL.txt"), "INSTALL.txt")
        for n in sorted(os.listdir(out)): z.write(os.path.join(out, n), "better-flight-map/" + n)
