"use strict";
// Reports page changes, but not the ones inside the map. Planes and tiles move there on every frame,
// and just receiving those reports would cost enough time to make the map stutter.
function watchPage(callback, options) {
  const maps = document.getElementsByClassName("gm-style");
  const deep = { ...options, subtree: true }, flat = { ...options, subtree: false };
  let map = null;
  const observer = new MutationObserver((list) => callback(follow(list)));
  function start() {
    map = maps[0] || null;
    if (!map) return observer.observe(document.documentElement, deep);
    // Everything beside the map in full, the elements around it without their contents
    for (let inside = map, n = map.parentElement; n; inside = n, n = n.parentElement) {
      observer.observe(n, flat);
      for (const child of n.children) if (child !== inside) observer.observe(child, deep);
    }
  }
  function follow(list) {
    let moved = (maps[0] || null) !== map;
    if (map) for (const m of list) {
      if (m.type !== "childList" || !m.addedNodes.length || !m.target.contains(map)) continue;
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.contains(map)) moved = true;
        else observer.observe(n, deep);
      }
    }
    if (!moved) return list;
    const rest = observer.takeRecords();
    observer.disconnect();
    start();
    return [...list, ...rest];
  }
  return { start, stop: () => observer.disconnect(), take: () => follow(observer.takeRecords()) };
}
