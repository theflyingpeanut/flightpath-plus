# Publishing checklist

1. Make the repository public, so others can open the bug report form. Fill in the Ko-fi and Buy Me a Coffee names in `src/links.js`, `.github/FUNDING.yml` and the README's Support section.
2. Raise the version in `src/manifest.json` and add it to `CHANGELOG.md`.
3. Try the zip on the real site.
4. Push a tag with the same version, such as `v0.10.2`. GitHub builds the zip into a draft release. It stops if a link is still blank.
5. Upload the zip at https://addons.mozilla.org/developers/ and choose "On this site". Copy the texts from `listing.md`.
6. Once approved, publish the draft release and put the store link in the README.

The add-on ID in `src/manifest.json` identifies the extension to Mozilla. Never change it after the first upload.
