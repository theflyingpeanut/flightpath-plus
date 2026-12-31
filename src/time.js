"use strict";
// Flight times come from the page in the local time of each airport. This turns them into moments,
// so they can be shown in UTC or in the reader's own time zone.
const FlightTime = (() => {
  const P = typeof module !== "undefined" ? require("./parse.js") : Parse;
  const Z = typeof module !== "undefined" ? require("./zones.js") : AIRPORT_ZONES;
  const DAY = 1440, MIN = 60e3;
  const own = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

  let zones = null;
  function zone(code) {
    if (!zones) {
      zones = new Map();
      for (const [name, codes] of Object.entries(Z)) for (let i = 0; i < codes.length; i += 3) zones.set(codes.slice(i, i + 3), name);
    }
    return zones.get(code) || null;
  }

  // Wall clock of a zone at a moment, as if it were UTC
  const formats = new Map();
  function wall(ms, tz) {
    if (!formats.has(tz)) formats.set(tz, new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }));
    const p = Object.fromEntries(formats.get(tz).formatToParts(ms).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  }
  function moment(day, minutes, tz) {
    const target = day + minutes * MIN;
    let ms = target;
    for (let i = 0; i < 2; i++) ms += target - wall(ms, tz);
    return ms;
  }
  const dayOf = (date) => { const t = Date.parse(P.clean(date) + " UTC"); return Number.isNaN(t) ? null : t; };
  // The same clock time on the day that puts it closest to an expected moment
  const near = (ms, expected) => ms + Math.round((expected - ms) / (DAY * MIN)) * DAY * MIN;

  // { std, atd, sta, status }: moments, or null where the page shows no time or the airport is unknown
  function moments(f) {
    const out = { std: null, atd: null, sta: null, status: null };
    const day = dayOf(f.date), from = zone(f.from.code), to = zone(f.to.code);
    if (day === null) return out;
    const at = (text, tz) => { const c = P.clock(text); return c === null || !tz ? null : moment(day, c, tz); };
    out.std = at(f.std, from);
    out.atd = at(f.atd, from);
    // Departures run late far more often than early
    const left = (ms) => ms === null || out.std === null ? ms : near(ms, out.std + 6 * 60 * MIN);
    out.atd = left(out.atd);
    // An arrival belongs to the first matching clock time after the departure, or the one that fits the flight time
    const after = (ms, start, minutes) => ms === null || start === null ? null : minutes ? near(ms, start + minutes * MIN) : ms + Math.ceil((start - ms + MIN) / (DAY * MIN)) * DAY * MIN;
    out.sta = after(at(f.sta, to), out.std ?? out.atd, null);
    const shown = /dep/i.test(f.status) ? left(at(f.status, from)) : after(at(f.status, to), out.atd ?? out.std, f.minutes);
    out.status = shown;
    return out;
  }

  // Is the page really showing airport times? Compares take-off, landing and flight time where the zones differ.
  function pageUsesAirportTime(rows) {
    let airport = 0, other = 0;
    for (const f of rows) {
      const a = zone(f.from.code), b = zone(f.to.code), day = dayOf(f.date);
      const up = P.clock(f.atd), down = P.clock(f.status);
      if (!a || !b || day === null || up === null || down === null || !f.minutes || !/^landed/i.test(f.status)) continue;
      const shift = (wall(day, b) - wall(day, a)) / MIN;
      if (Math.abs(shift) < 45) continue;
      if (Math.abs(P.clockDiff(down, up + f.minutes + shift)) <= 20) airport++;
      else if (Math.abs(P.clockDiff(down, up + f.minutes)) <= 20) other++;
    }
    return airport >= other;
  }

  const CLOCK = /\d{1,2}:\d{2}(\s*[ap]m)?/i;
  // "Landed 5:22 PM" -> the same text with the clock time of another zone, plus the change of day against the row's date
  function show(text, ms, tz, date) {
    if (!text || !CLOCK.test(text)) return { text, day: 0, known: true };
    if (ms === null) return { text, day: 0, known: false };
    const w = wall(ms, tz), h = new Date(w).getUTCHours(), m = String(new Date(w).getUTCMinutes()).padStart(2, "0");
    const half = /[ap]m/i.exec(CLOCK.exec(text)[0]);
    const clock = half ? `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}` : `${String(h).padStart(2, "0")}:${m}`;
    return { text: text.replace(CLOCK, clock), day: Math.round((w - w % (DAY * MIN) - dayOf(date)) / (DAY * MIN)), known: true };
  }

  return { zone, moments, show, own, dayOf, pageUsesAirportTime };
})();
if (typeof module !== "undefined") module.exports = FlightTime;
