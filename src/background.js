"use strict";
// The toolbar icon is grey by default. A Flightradar24 tab reports in, and its own icon turns blue with a badge.
// Everything is set per tab, and the browser drops it again when the tab leaves the page.
const button = browser.browserAction || browser.action;
browser.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== "toolbar" || !sender.tab) return;
  const tabId = sender.tab.id;
  if (browser.browserAction) button.setIcon({ tabId, path: "icon.svg" });
  button.setBadgeBackgroundColor({ tabId, color: "#444" });
  button.setBadgeTextColor?.({ tabId, color: "#fff" });
  button.setBadgeText({ tabId, text: message.badge });
  button.setTitle({ tabId, title: message.title });
});
