"use strict";
// The only place to fill in addresses. "" shows a greyed-out placeholder, null hides the button.
const LINKS = {
  kofi: null,         // your Ko-fi page name, the part after ko-fi.com/
  buymeacoffee: null, // your Buy Me a Coffee page name, the part after buymeacoffee.com/
  repository: "theflyingpeanut/flightpath-plus"    // GitHub "owner/name", used by "Report a bug"
};
const linkFor = {
  kofi: (name) => `https://ko-fi.com/${encodeURIComponent(name)}`,
  buymeacoffee: (name) => `https://buymeacoffee.com/${encodeURIComponent(name)}`,
  // Opens the bug report form with the version and browser already filled in
  repository: (name, version, agent) => `https://github.com/${name}/issues/new?` + new URLSearchParams({ template: "bug_report.yml", version, browser: browserName(agent) })
};
function browserName(agent) {
  const m = agent.match(/(Firefox|Edg|OPR)\/([\d.]+)/) || agent.match(/(Chrome)\/([\d.]+)/);
  return m ? `${{ Edg: "Edge", OPR: "Opera" }[m[1]] || m[1]} ${m[2]}` : "";
}
if (typeof module !== "undefined") module.exports = { LINKS, linkFor, browserName };
