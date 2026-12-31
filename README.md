<img src="assets/icon.svg" width="96" alt="">

# Flightpath+

A browser extension that makes Flightradar24's flight history and replay pages easier to use.

**Unofficial.** Not made, approved or supported by Flightradar24. Flightradar24 is a trademark of its owner.

## What it does

- Zooms the replay map with plain scrolling, no Ctrl needed
- Shows the average, fastest and slowest flight time, and the aircraft types used
- Lists the other flights beside the map, and the full table below it, with filters, a flight time chart and a time zone switch
- Summarises an aircraft's most flown routes and flight time per day
- Keeps favourite flights and aircraft in the toolbar menu
- Shows the average flight time on the toolbar icon, which is only active on Flightradar24
- Dark mode

Every feature has its own switch in the toolbar menu.

## Before you install

Flightradar24's [terms](https://www.flightradar24.com/terms-of-service) don't allow modifying the service or accessing it with a program, and they can end a paid subscription over it. Using this extension is at your own risk. Automatic loading of flight history is off at first, because it makes an extra page request for you.

## Install

Not in Mozilla's add-on store yet. To try it, see [INSTALL.md](INSTALL.md).

## Report a bug

Click the extension's toolbar icon and choose "Report a bug", or [open an issue](https://github.com/theflyingpeanut/flightpath-plus/issues/new/choose). Please don't report bugs of this extension to Flightradar24.

## Support

<!-- Blanks: once the pages exist, wrap each logo in a link, e.g. [<img ...>](https://ko-fi.com/NAME) -->
<img src="assets/kofi.svg" height="32" alt="Ko-fi"> <img src="assets/buymeacoffee.svg" height="32" alt="Buy Me a Coffee">

Links coming soon.

## Development

No build step: `src/` is the extension.

- `node tests/unit.js && node tests/links.js` runs the quick tests
- `python3 scripts/build.py` writes the zip to `dist/`
- The Python files in `tests/` drive a real Firefox against stand-in pages from `tests/srv.py`. They never open Flightradar24.

## Privacy and licence

The extension collects nothing, see [PRIVACY.md](PRIVACY.md). Licensed under [MIT](LICENSE). The Ko-fi and Buy Me a Coffee logos belong to their owners.
