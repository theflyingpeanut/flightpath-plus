"""Builds the Firefox zip into dist/. With --release v1.2.3, also refuses unfinished links and a wrong version."""
import json, os, re, sys, zipfile
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); src = os.path.join(root, "src")
version = json.load(open(os.path.join(src, "manifest.json"), encoding="utf8"))["version"]
links = open(os.path.join(src, "links.js"), encoding="utf8").read()
blank = re.findall(r'^  (\w+): ""', links, re.M)
if len(sys.argv) > 1:
    tag = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--release" else sys.exit("Usage: build.py [--release v1.2.3]")
    if tag != "v" + version: sys.exit(f"Tag {tag} does not match version {version} in src/manifest.json")
    if blank: sys.exit(f"Still blank in src/links.js: {', '.join(blank)}. Fill them in, or use null to hide a button.")
os.makedirs(os.path.join(root, "dist"), exist_ok=True)
out = os.path.join(root, "dist", f"flightpath-plus-{version}.zip")
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for n in sorted(os.listdir(src)): z.write(os.path.join(src, n), n)
print(os.path.normpath(out), "blank links: " + ", ".join(blank) if blank else "")
