// Usage: node t.mjs <extension folder built for http://localhost/*> <port of tests/srv.py> <screenshot folder>. Needs puppeteer.
import { createRequire } from 'module';
import assert from 'assert';
const puppeteer = (await import(createRequire(process.cwd() + '/').resolve('puppeteer'))).default;
const [ext, port, shots] = process.argv.slice(2), U = `http://localhost:${port}/data/`;
const args = ['--no-sandbox', '--window-size=1800,1000', '--enable-unsafe-swiftshader', '--proxy-bypass-list=localhost'];
if (process.env.HTTPS_PROXY) args.push('--proxy-server=' + process.env.HTTPS_PROXY.replace(/\/$/, ''));
const b = await puppeteer.launch({ headless: true, pipe: true, enableExtensions: [ext], args, defaultViewport: { width: 1800, height: 914 } });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), errors = [];
const watch = (p) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && m.location().url?.startsWith('chrome-extension')) errors.push(m.text()); }); return p; };
const p = watch(await b.newPage()), J = (s) => p.evaluate(s);
const requests = async () => (await (await fetch(`http://localhost:${port}/log`)).text()).split('\n').filter((l) => l.includes('/flights/')).length;
const play = async (id) => { await p.bringToFront(); await p.goto(U + 'playback/' + id); await p.waitForFunction("window.map&&map.getZoom&&document.querySelector('.gm-style')", { timeout: 20000 }); await wait(2500); };
// Closed shadow roots are read through the DevTools tree
const shadow = async (id) => {
  const c = await p.createCDPSession(), { root } = await c.send('DOM.getDocument', { depth: -1, pierce: true }); let o = '';
  const f = (n, inside) => { if (inside && n.nodeType === 3 && n.up !== 'STYLE') o += n.nodeValue + ' | '; for (const k of [...(n.shadowRoots || []), ...(n.children || [])]) { k.up = n.nodeName; f(k, inside || (n.attributes || []).includes(id)); } };
  f(root, false); await c.detach(); return o.replace(/\s+/g, ' ');
};
const worker = await (await b.waitForTarget((t) => t.type() === 'service_worker')).worker(), id = new URL(worker.url()).host;
const button = async () => { await p.bringToFront(); return worker.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, currentWindow: true }); return [await chrome.action.getBadgeText({ tabId: t.id }), await chrome.action.getTitle({ tabId: t.id })]; }); };
const bg = (s) => J(`getComputedStyle(document.querySelector('${s}')).backgroundColor`);
const step = async (name, f) => { try { await f(); console.log('ok   ' + name); } catch (e) { process.exitCode = 1; console.log('FAIL ' + name + ': ' + e.message.slice(0, 500)); } };
const q = watch(await b.newPage()); await q.goto(`chrome-extension://${id}/popup.html`); await wait(500);

await step('menu: switches, version, only the bug report button', async () => {
  const s = await q.evaluate(() => ({ on: [...document.querySelectorAll('input')].filter((i) => i.checked).map((i) => i.name).join(), auto: document.querySelector('[name=auto]').checked, v: document.getElementById('version').textContent, links: [...document.querySelectorAll('[data-link]')].map((a) => a.href) }));
  assert.equal(s.auto, false); assert.equal(s.on, 'zoom,times,list,table,dark,layout,deltas,badge'); assert.equal(s.links.length, 1);
  assert.match(s.links[0], /issues\/new\?template=bug_report.yml&version=[\d.]+&browser=Chrome/); console.log('     ' + s.v, id);
});
await step('replay before any history: no request, link to the history page', async () => { await requests(); await play('43289001'); assert.equal(await requests(), 0); assert.match(await shadow('bfm-times'), /Open flight history/); });
await step('history page: average, dark mode, minutes, badge', async () => {
  await p.goto(U + 'flights/real'); await wait(2500);
  assert.match(await shadow('bfm-summary'), /5h 14min/); assert.ok(await J("document.querySelectorAll('[data-bfm-delta]').length") > 5);
  assert.equal(await J("document.documentElement.hasAttribute('data-bfm-theme')"), true);
  const [badge, title] = await button(); assert.equal(badge, '5.2'); assert.match(title, /5h 14min/); await p.screenshot({ path: shots + '/history.png' });
});
await step('replay: panel, full table, badge', async () => { await play('43289001'); assert.match(await shadow('bfm-times'), /5h 14min.*UA1607 flights/); assert.match(await shadow('bfm-table'), /All UA1607 flights/); assert.equal((await button())[0], '5.2'); });
await step('zoom without Ctrl', async () => {
  await p.mouse.move(900, 200); const z = () => J('map.getZoom()'), a = await z();
  await p.mouse.wheel({ deltaY: -200 }); await wait(1200); const c = await z(); await p.mouse.wheel({ deltaY: 200 }); await wait(1200);
  assert.ok(c > a, `${a} -> ${c}`); assert.ok(await z() < c); assert.equal(await J('scrollY'), 0);
});
await step('flight card inside the map, H hides it', async () => {
  const r = await J("({map:document.querySelector('.gm-style').getBoundingClientRect().bottom,card:card.getBoundingClientRect().bottom})"); assert.ok(r.card <= r.map && r.card > r.map - 40, JSON.stringify(r));
  await p.keyboard.press('h'); await wait(700); assert.equal(await J('getComputedStyle(card).visibility'), 'hidden'); await p.keyboard.press('h'); await wait(700); assert.equal(await J('getComputedStyle(card).visibility'), 'visible');
  await p.screenshot({ path: shots + '/replay.png' });
});
await step('aircraft page: summary and badge', async () => { await p.goto(U + 'aircraft/a7-btl'); await wait(2500); assert.match(await shadow('bfm-summary'), /5h 31min/); assert.equal((await button())[0], '5.5'); });
await step('live map panel: dark, blue bars violet, no badge', async () => { await p.goto(`http://localhost:${port}/ACA126/432e2089`); await wait(1500); assert.equal(await bg('#route'), 'rgb(24, 24, 24)'); assert.equal(await bg('#blue'), 'rgb(74, 58, 120)'); assert.equal((await button())[0], ''); await p.screenshot({ path: shots + '/live.png' }); });
await step('leaving the site clears the badge', async () => { await p.goto(U + 'flights/real'); await wait(2000); assert.equal((await button())[0], '5.2'); await p.goto('about:blank'); await wait(500); assert.deepEqual(await button(), ['', 'Flightpath+']); await p.goBack(); await wait(2000); assert.equal((await button())[0], '5.2'); });
await step('dark mode details can be copied', async () => { const t = await q.evaluate(async () => { for (const t of await chrome.tabs.query({})) try { const r = await chrome.tabs.sendMessage(t.id, 'dark-details'); if (r) return r; } catch (e) { /* not our page */ } }); assert.match(t || '', /Dark mode on, version/); });
await step('dark mode off and on from the menu', async () => {
  await q.bringToFront(); await q.click('[name=dark]'); await p.bringToFront(); await wait(900); assert.equal(await J("document.documentElement.hasAttribute('data-bfm-theme')"), false);
  await q.bringToFront(); await q.click('[name=dark]'); await p.bringToFront(); await wait(900); assert.equal(await J("document.documentElement.hasAttribute('data-bfm-theme')"), true);
});
await step('automatic loading: one request, only when switched on', async () => {
  await q.evaluate(() => chrome.storage.local.remove(['flights', 'table:UA1607', 'pause'])); await J("document.cookie='mode=real;path=/'"); await wait(500);
  await q.bringToFront(); await q.click('[name=auto]'); await p.bringToFront(); await p.goto('about:blank'); await requests();
  await play('43289001'); assert.equal(await requests(), 1); assert.match(await shadow('bfm-times'), /5h 14min/); await play('43289002'); assert.equal(await requests(), 0);
});
await step('no errors in the extension', async () => assert.deepEqual(errors, []));
await b.close();
