# Publishing checklist

1. Make the repository public, so others can open the bug report form.
2. Raise the version in `src/manifest.json` and add it to `CHANGELOG.md`.
3. Try the zip on the real site.
4. On GitHub, open Actions, choose "Release" and click "Run workflow". It builds the Firefox and Chrome zips into a draft release, named after the version. It stops if a link is still blank. Publishing the draft creates the tag.
5. Upload the zip at https://addons.mozilla.org/developers/ and choose "On this site". Copy the texts from `listing.md`.
6. Once approved, publish the draft release and put the store link in the README.

The add-on ID in `src/manifest.json` identifies the extension to Mozilla. Never change it after the first upload.

## Adding the donation buttons later

They are hidden for now. Put the page names for Ko-fi and Buy Me a Coffee in `src/links.js` in place of `null`. Then add them to a new `.github/FUNDING.yml` (`ko_fi: NAME`, `buy_me_a_coffee: NAME`), the README (logos are in `assets/`), `PRIVACY.md` and the store listing's Contributions URL.
