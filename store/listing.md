# Text for addons.mozilla.org

**Name:** Flightpath+

**Summary** (250 characters at most)
Free: average flight times, zooming without Ctrl, full flight lists and a dark mode for Flightradar24's history and replay pages. Unofficial, not made or approved by Flightradar24.

**Description**
Makes Flightradar24's flight history and replay pages easier to use. Flightpath+ is free. A free Flightradar24 account is enough for the last 7 days of flight history. Paid plans show more, and so does the extension.

- Zoom the replay map by scrolling, no Ctrl needed
- See the average, fastest and slowest flight time, and how late a flight usually is
- Jump between flights with the same number from a list beside the map
- Get the full flight table below the map, with filters, a flight time chart and a time zone switch
- See an aircraft's most flown routes and flight time per day
- Read the average flight time straight from the toolbar icon, which is only active on Flightradar24
- Save favourite flights and aircraft in the toolbar menu
- Dark mode

Every feature can be switched off in the toolbar menu.

UNOFFICIAL: this extension is not made, approved or supported by Flightradar24. Their terms don't allow modifying the service or accessing it with a program, and they can end a paid subscription over it. Use it at your own risk.

PRIVACY: nothing is collected. Settings, favourites and flight lists stay in your browser. The extension only contacts flightradar24.com, and only if you switch on automatic loading, which is off at first. It then loads one history page per replay you open.

**This add-on requires payment:** leave unticked. How much history is listed depends on the user's Flightradar24 plan.

**Support website:** the GitHub issues page. **Support email:** optional, and shown publicly.

**License:** MIT

**Privacy policy:** paste PRIVACY.md

**Notes for reviewers**
All code is plain, readable JavaScript, with no minifier, bundler, libraries or remote code. `zones.js` holds a data table of airport codes and time zones, compiled from the public packages named at the top of that file. To test without an account: open a flight's history page on flightradar24.com, then press Play on a flight. The toolbar menu switches each feature. The only network request is a same-site GET of the flight's history page, made only when "Load flight times and the list automatically" is switched on (off by default), at most once per replay.

**Screenshots** (1280 x 800, in `store/screenshots/`, with these captions)
1. `1-replay.png`: See the usual flight time while you watch a replay, and jump between flights from the list. Map data: Google.
2. `2-flight-history.png`: Average, fastest and slowest flight time, the aircraft types used, and how far each flight was from the average.
3. `3-aircraft.png`: An aircraft's flight time per day and its most flown routes.
4. `4-live-flight.png`: A flight in the air in dark mode, with the usual flight time and aircraft types below it.
5. `5-live-map.png`: Dark mode for the live map's flight panel. Map data: Google.

Leave out account names and the aircraft photos, which belong to their photographers.
