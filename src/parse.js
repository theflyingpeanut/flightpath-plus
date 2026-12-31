"use strict";
// Pure text parsing and arithmetic. No page access, so it can be tested on its own.
const Parse = (() => {
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

  // "5h 8min", "5h", "48min" -> minutes
  function duration(text) {
    const m = /^(?:(\d{1,2})\s*h)?\s*(?:(\d{1,2})\s*m(?:in)?)?$/i.exec(clean(text));
    if (!m || (m[1] === undefined && m[2] === undefined)) return null;
    return Number(m[1] || 0) * 60 + Number(m[2] || 0);
  }

  // First clock time in the text, "11:10 AM" or "23:10" -> minutes after midnight
  function clock(text) {
    const m = /(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(text || "");
    if (!m) return null;
    let h = Number(m[1]);
    if (m[3]) h = (h % 12) + (/pm/i.test(m[3]) ? 12 : 0);
    return h * 60 + Number(m[2]);
  }

  // Signed difference, choosing the nearer side of midnight
  const clockDiff = (a, b) => ((a - b + 720 + 1440) % 1440) - 720;

  const DATE = /^(?:[A-Z][a-z]{2,8},? )?(?:\d{1,2} [A-Z][a-z]{2,8}(?: \d{4})?|[A-Z][a-z]{2,8} \d{1,2},? \d{4}|\d{4}-\d{2}-\d{2})$/;
  const NUMBER = /^(?=.*[A-Z])[A-Z0-9]{2}\d{1,4}[A-Z]?$|^[A-Z]{3}(?=[A-Z0-9]*\d)[A-Z0-9]{1,4}$/;
  // Text pieces such as ["Washington", "IAD", "KIAD"] or ["Washington (IAD / KIAD)"] -> [{ name, code }]
  // code is the three-letter airport code, or "" when the page does not show one.
  function places(pieces) {
    const out = [];
    let early = "";
    for (const piece of pieces) {
      if (NUMBER.test(piece)) continue; // call sign pages may list a flight number next to the airports
      const codes = piece.match(/\b[A-Z]{3,4}\b/g) || [];
      const code = codes.find((c) => c.length === 3) || "";
      const name = clean(piece.replace(/\b[A-Z]{3,4}\b/g, " ").replace(/[()/|\u00b7\u2022]/g, " ")).replace(/^[-\u2013\u2014,]+$/, "");
      if (name) { out.push({ name, code: code || early }); early = ""; }
      else if (out.length && !out[out.length - 1].code) out[out.length - 1].code = code;
      else if (!out.length) early = early || code;
    }
    return out;
  }
  const label = (p) => p.code ? `${p.name} (${p.code})` : p.name;

  // The visible text pieces of one listed flight, in reading order -> a landed flight, or null.
  // Works on text alone, so it does not matter which elements the page uses for its rows.
  function row(pieces) {
    const c = pieces.map(clean).filter(Boolean);
    const d = c.findIndex((t) => DATE.test(t));
    const f = c.findIndex((t, i) => i > d && duration(t) !== null);
    const l = c.findIndex((t) => /^landed\b/i.test(t));
    if (d < 0 || f < 0 || l < 0) return null;
    const [from, to] = places(c.slice(d + 1, f));
    if (!to) return null;
    const flight = { date: c[d], from, to, minutes: duration(c[f]), late: null };
    // The last clock time between the flight time and the status is the scheduled arrival
    const times = c.slice(f + 1, l).filter((t) => clock(t) !== null);
    const actual = clock(c[l]) ?? clock(c[l + 1]);
    if (l > f && times.length >= 2 && actual !== null) flight.late = clockDiff(actual, clock(times[times.length - 1]));
    return flight;
  }

  const STATUS = /^(landed|scheduled|est(imated)?\b|cancel|divert|delayed|departed|unknown|live|en route|on time|taxi|boarding|airborne|in air|not operated)/i;
  const isDate = (t) => DATE.test(clean(t));
  const isStatus = (t) => STATUS.test(clean(t));

  // Any listed flight, landed or not -> the columns of the flight table, or null
  // On an aircraft's own page the rows name the flight instead of the aircraft
  function listing(pieces, ofAircraft = false) {
    const c = pieces.map(clean).filter((t) => t && !/^not available$/i.test(t));
    const d = c.findIndex(isDate);
    const s = c.findIndex((t, i) => i > d && isStatus(t));
    if (d < 0 || s < 0) return null;
    const middle = c.slice(d + 1, s);
    const [from, to] = places(middle);
    const clocks = middle.filter((t) => /^\d{1,2}:\d{2}\s*([ap]m)?$/i.test(t));
    // Departure, take-off and arrival columns; a dash stands for a time that is missing (unscheduled flights)
    const slots = middle.filter((t) => /^(\d{1,2}:\d{2}\s*([ap]m)?|[-\u2013\u2014])$/i.test(t)).slice(-3).map((t) => clock(t) === null ? "" : t);
    let t = middle.findIndex((x) => TYPES[x]);
    if (t < 0) t = middle.findIndex((x) => /^(?=.*\d)[A-Z0-9]{3,4}$/.test(x));
    if (!to || (!clocks.length && (t < 0 || slots.length < 3))) return null;
    const next = middle[t + 1] || "";
    const flight = ofAircraft ? middle.find((x) => NUMBER.test(x)) || "" : "";
    let status = c[s];
    for (let i = s + 1; i < c.length && /^(dep|arr|\d{1,2}:\d{2}|[ap]m\b)/i.test(c[i]); i++) status += " " + c[i];
    const time = middle.map(duration).find((x) => x !== null);
    return {
      date: c[d], from, to,
      flight,
      type: ofAircraft || t < 0 ? "" : middle[t],
      reg: !ofAircraft && t >= 0 && /^(?=.*[A-Z])[A-Z0-9-]{4,8}$/.test(next) ? next : "",
      minutes: time ?? null,
      std: slots.length === 3 ? slots[0] : clocks[0],
      atd: slots.length === 3 ? slots[1] : "",
      sta: slots.length === 3 ? slots[2] : clocks.length > 1 ? clocks[clocks.length - 1] : "",
      status
    };
  }

  // ICAO type codes of common airliners; anything else is shown by its code alone
  const TYPES = {
    A318: "Airbus A318", A319: "Airbus A319", A320: "Airbus A320", A321: "Airbus A321", A19N: "Airbus A319neo", A20N: "Airbus A320neo", A21N: "Airbus A321neo",
    BCS1: "Airbus A220-100", BCS3: "Airbus A220-300", A306: "Airbus A300-600", A332: "Airbus A330-200", A333: "Airbus A330-300", A338: "Airbus A330-800neo", A339: "Airbus A330-900neo",
    A343: "Airbus A340-300", A346: "Airbus A340-600", A359: "Airbus A350-900", A35K: "Airbus A350-1000", A388: "Airbus A380-800",
    B712: "Boeing 717-200", B733: "Boeing 737-300", B734: "Boeing 737-400", B735: "Boeing 737-500", B736: "Boeing 737-600", B737: "Boeing 737-700", B738: "Boeing 737-800", B739: "Boeing 737-900",
    B37M: "Boeing 737 MAX 7", B38M: "Boeing 737 MAX 8", B39M: "Boeing 737 MAX 9", B3XM: "Boeing 737 MAX 10", B744: "Boeing 747-400", B748: "Boeing 747-8",
    B752: "Boeing 757-200", B753: "Boeing 757-300", B762: "Boeing 767-200", B763: "Boeing 767-300", B764: "Boeing 767-400", B772: "Boeing 777-200", B77L: "Boeing 777-200LR", B773: "Boeing 777-300", B77W: "Boeing 777-300ER",
    B788: "Boeing 787-8", B789: "Boeing 787-9", B78X: "Boeing 787-10", CRJ2: "CRJ200", CRJ7: "CRJ700", CRJ9: "CRJ900", CRJX: "CRJ1000",
    E135: "Embraer 135", E145: "Embraer 145", E170: "Embraer 170", E75S: "Embraer 175", E75L: "Embraer 175", E190: "Embraer 190", E195: "Embraer 195", E290: "Embraer 190-E2", E295: "Embraer 195-E2",
    AT72: "ATR 72", AT75: "ATR 72-500", AT76: "ATR 72-600", DH8D: "Dash 8-400"
  };

  // Flights that landed or diverted, counted by route and aircraft type; the route being played comes first
  function fleet(rows, hereId, first = "") {
    const byRoute = new Map();
    let here = first;
    for (const f of rows) {
      if (f.id && f.id === hereId) here = routeKey(f);
      if (!f.type || !/^(landed|divert)/i.test(f.status)) continue;
      const key = routeKey(f);
      if (!byRoute.has(key)) byRoute.set(key, { key, from: f.from, to: f.to, total: 0, types: new Map() });
      const r = byRoute.get(key);
      r.total++;
      r.types.set(f.type, (r.types.get(f.type) || 0) + 1);
    }
    return [...byRoute.values()]
      .sort((a, b) => (b.key === here) - (a.key === here) || b.total - a.total)
      .map((r) => ({ from: r.from, to: r.to, total: r.total,
        types: [...r.types].sort((a, b) => b[1] - a[1]).map(([code, count]) => ({ code, count, name: TYPES[code] || "" })) }));
  }

  // Status in one word, for filtering
  function group(status) {
    if (/^landed/i.test(status)) return "Landed";
    if (/^(cancel|not operated)/i.test(status)) return "Canceled";
    if (/^divert/i.test(status)) return "Diverted";
    if (/^(scheduled|delayed|on time|boarding|taxi)/i.test(status) || /^est.*dep/i.test(status)) return "Upcoming";
    if (/^(est|departed|live|en route|airborne|in air)/i.test(status)) return "In the air";
    return "Other";
  }

  // What one aircraft did over the listed flights: city pairs, both directions together, and flying time per calendar day
  function usage(rows, dayOf) {
    const pairs = new Map();
    let minutes = 0, untimed = 0, first = Infinity, last = -Infinity;
    const flown = rows.filter((f) => /^(landed|divert)/i.test(f.status));
    for (const f of flown) {
      const a = label(f.from), b = label(f.to), key = [a, b].sort().join("|");
      if (!pairs.has(key)) pairs.set(key, { from: f.from, to: f.to, count: 0, back: false });
      const p = pairs.get(key);
      p.count++;
      if (label(p.from) !== a) p.back = true;
      if (f.minutes === null) untimed++; else minutes += f.minutes;
      const day = dayOf(f.date);
      if (day !== null) { first = Math.min(first, day); last = Math.max(last, day); }
    }
    const days = last >= first ? Math.round((last - first) / 864e5) + 1 : 0;
    return { flights: flown.length, untimed, days, first, last, perDay: days && flown.length > untimed ? Math.round(minutes / days) : null,
      pairs: [...pairs.values()].sort((a, b) => b.count - a.count) };
  }

  // Colour of the status label: how far the time in it is from the timetable
  function tone(f) {
    if (/^(cancel|divert)/i.test(f.status)) return "bad";
    if (!/^(landed|est)/i.test(f.status) || clock(f.status) === null) return "plain";
    const planned = clock(/dep/i.test(f.status) ? f.std : f.sta);
    if (planned === null) return "plain";
    const late = clockDiff(clock(f.status), planned);
    return late > 45 ? "bad" : late > 15 ? "late" : "good";
  }

  // The site's own sentence, used when the list cannot be read
  function sentence(text) {
    const m = /flown from (.{2,60}?) to (.{2,60}?) with an average flight time of ((?:\d{1,2}\s*h)?\s*(?:\d{1,2}\s*min)?)(?:, typically arriving (\d+) minutes? (early|late))?/i.exec(clean(text));
    const minutes = m && duration(m[3]);
    if (!minutes) return null;
    const [from, to] = [...places([m[1]]), ...places([m[2]])];
    if (!to) return null;
    return { from, to, average: minutes, late: m[4] ? Number(m[4]) * (/early/i.test(m[5]) ? -1 : 1) : null, own: true };
  }

  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

  const routeKey = (f) => label(f.from) + "|" + label(f.to);

  // One entry per route, the most recently flown first
  function routes(flights) {
    const groups = new Map();
    for (const f of flights) {
      const key = routeKey(f);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(f);
    }
    return [...groups.values()]
      .map((g) => {
        const mins = g.map((f) => f.minutes);
        const late = g.map((f) => f.late).filter((x) => x !== null);
        return {
          from: g[0].from, to: g[0].to, count: g.length,
          average: Math.round(mean(mins)), fastest: Math.min(...mins), slowest: Math.max(...mins),
          late: late.length ? Math.round(mean(late)) : null
        };
      });
  }

  // Does the flight card describe this route, in this direction?
  function onRoute(route, text) {
    const at = (p, start) => {
      if (!p?.name || !text.includes(p.name)) return -1;
      if (!p.code) return text.indexOf(p.name, start);
      const i = text.slice(start).search(new RegExp(`\\b${p.code}\\b`));
      return i < 0 ? -1 : i + start;
    };
    const from = at(route.from, 0);
    return from >= 0 && at(route.to, from + 1) > from;
  }

  // Newly read flights win over remembered ones; newest first
  function mergeFlights(fresh, old, limit) {
    const byId = new Map(fresh.map((f) => [f.id, f]));
    for (const f of old) if (!byId.has(f.id)) byId.set(f.id, f);
    const time = (f) => Date.parse(f.date) || 0;
    return [...byId.values()].sort((a, b) => time(b) - time(a)).slice(0, limit);
  }

  const playbackId = (url) => (/\/data\/playback\/([0-9a-f]{6,12})(?![0-9a-z])/i.exec(url || "") || [])[1]?.toLowerCase() || null;

  // Paths of the live map: "/", "/51.47,-0.46/6", "/UAL61", "/UAL61/432e2089"
  const isLiveMap = (path) => /^\/(-?\d+\.\d+,-?\d+\.\d+(\/.*)?|[A-Z0-9]{2,8}\/?|[A-Za-z0-9]{2,8}\/[0-9a-f]{6,10}\/?)?$/.test(path);

  // Page titles read "United Airlines UA1607 flight ..."
  function flightNumber(title) {
    const m = /\b([A-Z0-9]{2,3}\d{1,4}[A-Z]?|[A-Z]{3}(?=[A-Z0-9]*\d)[A-Z0-9]{1,4}) flight\b/.exec(title || "");
    return m ? m[1] : null;
  }

  // Flights without a flight number go by their call sign (three-letter airline code), which has its own history pages
  const historyPath = (flight) => `/data/${/^[A-Z]{3}/.test(flight) ? "callsigns" : "flights"}/${flight.toLowerCase()}`;
  const aircraft = (path) => (/^\/data\/aircraft\/([a-z0-9-]{2,10})\/?$/i.exec(path) || [])[1]?.toUpperCase() || null;
  const callSign = (path) => (/^\/data\/callsigns\/([a-z0-9]{2,8})\/?$/i.exec(path) || [])[1]?.toUpperCase() || null;

  // "28 Dec 2026 ... 1:21 pm UTC" -> Date
  function utcDate(text) {
    const m = /(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})\D[\s\S]{0,40}?(\d{1,2}:\d{2}\s*(?:am|pm)?)\s*UTC/i.exec(text || "");
    if (!m) return null;
    const month = "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(m[2].toLowerCase()) / 3;
    if (!Number.isInteger(month) || month < 0) return null;
    return new Date(Date.UTC(Number(m[3]), month, Number(m[1]), 0, clock(m[4])));
  }

  const format = (min) => {
    const h = Math.floor(min / 60);
    return h ? `${h}h ${min % 60}min` : `${min}min`;
  };
  const punctuality = (late) =>
    late === null ? null : late === 0 ? "on time" : `${Math.abs(late)} min ${late < 0 ? "early" : "late"}`;

  return { clean, duration, clock, clockDiff, row, listing, isDate, isStatus, group, usage, tone, fleet, isLiveMap, sentence, routes, routeKey, onRoute, label, mergeFlights, playbackId, flightNumber, historyPath, callSign, aircraft, utcDate, format, punctuality };
})();
if (typeof module !== "undefined") module.exports = Parse;
