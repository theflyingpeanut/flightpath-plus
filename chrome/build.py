"""Builds the Chrome version from ../src into dist/flightpath-plus-chrome-VERSION.zip.
For tests: build.py "http://localhost/*" OUTPUT_FOLDER"""
import json, os, shutil, sys, tempfile, zipfile
# Chrome derives the ID of an unpacked extension from this public key instead of from its folder,
# so favourites survive when an update is unzipped somewhere else. Leave it out for the Chrome Web Store.
KEY = "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA1BDimvhPyzQrtlqapN7vgzWSE27dDLUtsD7z/fIsrgjWUsTgc29cptBwCFSBQdBLQaxEZt1RNhLnteQk4Vqs2C24QQCNQMG2nW3O528LfEcyZ8OZ6tUZe9r59WZfcorpjRQmdty55h+1ehPSPPd5KrqWaTURPBsS05MLfK1bSHroyte6aQC1LZXKOmsKkJi8tMjemWsXuQs97Jpc7eHpvWTjRObq0XENQjz/yt5ZJ15yY9GF1zg3JLrYIpp11vf1TRVFnInRBNonsMwe97TxQpJlDQDIL/xtPyj9ra7ntR0rfyrbRIY/GrU8O5jcjOabnG96K7Y2/Dqpn5YU3aAJbwIDAQAB"
here = os.path.dirname(os.path.abspath(__file__)); src = os.path.join(here, "..", "src")
site = sys.argv[1] if len(sys.argv) > 1 else "https://www.flightradar24.com/*"
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(tempfile.mkdtemp(), "flightpath-plus")
shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
API = ('"use strict";\n', '"use strict";\nconst browser = globalThis.chrome;\n')
ICONS = lambda name: {size: f"{name}{size}.png" for size in ("16", "32")}
CHANGES = {
    "popup.js": [API],
    "content.js": [API],
    # Chrome's toolbar takes no SVG
    "background.js": [API, ('if (browser.browserAction) button.setIcon({ tabId, path: "icon.svg" });',
                            f'button.setIcon({{ tabId, path: {json.dumps(ICONS("icon"))} }});')],
}
for name in sorted(os.listdir(src)):
    if name == "manifest.json" or name.endswith(".svg"): continue
    text = open(os.path.join(src, name), encoding="utf8").read()
    for old, new in CHANGES.get(name, []):
        assert text.count(old) == 1, (name, old); text = text.replace(old, new)
    open(os.path.join(out, name), "w", encoding="utf8").write(text)
m = json.load(open(os.path.join(src, "manifest.json"), encoding="utf8"))
scripts = m["content_scripts"][0]; scripts["matches"] = [site]
json.dump({"manifest_version": 3, "name": m["name"], "version": m["version"], "description": m["description"], "key": KEY,
  "minimum_chrome_version": "120", "permissions": m["permissions"], "icons": {**ICONS("icon"), "48": "icon48.png", "128": "icon128.png"},
  "action": {"default_title": m["name"], "default_icon": ICONS("icon-off"), "default_popup": "popup.html"},
  "background": {"service_worker": "background.js"}, "content_scripts": [scripts]},
  open(os.path.join(out, "manifest.json"), "w", encoding="utf8"), indent=2)
for name in os.listdir(here):
    if name.endswith(".png"): shutil.copy(os.path.join(here, name), out)
if len(sys.argv) < 2:
    os.makedirs(os.path.join(here, "..", "dist"), exist_ok=True)
    path = os.path.join(here, "..", "dist", f"flightpath-plus-chrome-{m['version']}.zip")
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.write(os.path.join(here, "INSTALL.txt"), "INSTALL.txt")
        for name in sorted(os.listdir(out)): z.write(os.path.join(out, name), "flightpath-plus/" + name)
    print(os.path.normpath(path))
