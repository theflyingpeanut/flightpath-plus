import time,zipfile,os
from selenium import webdriver
from selenium.webdriver.common.action_chains import ActionChains as A
from selenium.webdriver.common.actions.wheel_input import ScrollOrigin as O
from selenium.webdriver.firefox.service import Service
B='/tmp/ff/root/envs/f/bin/';S=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','')
z='/tmp/ff/t2/t.xpi'
with zipfile.ZipFile(z,'w') as f:
  for n in os.listdir(S):
    t=open(S+n).read(); f.writestr(n,t.replace('https://www.flightradar24.com/*','http://localhost/*') if n=='manifest.json' else t)
o=webdriver.FirefoxOptions();o.add_argument('-headless');o.add_argument('--width=1800');o.add_argument('--height=1000');o.binary_location=B+'firefox'
h,p=os.environ['HTTPS_PROXY'].split('//')[1].split(':')
o.set_preference('network.proxy.type',1);o.set_preference('network.proxy.ssl',h);o.set_preference('network.proxy.ssl_port',int(p))
o.set_preference('extensions.webextensions.uuids','{"better-flight-map@private.local":"11111111-2222-3333-4444-555555555555"}')
d=webdriver.Firefox(options=o,service=Service(B+'geckodriver',service_args=['--allow-system-access']));J=d.execute_script;U='http://localhost:8124/data/'
def play(x='4328911b'):
  d.get(U+'playback/'+x)
  for _ in range(40):
    if J("return !!(window.map&&map.getZoom&&document.querySelector('.gm-style'))"):break
    time.sleep(.5)
  time.sleep(2.5)
G="const r=e=>{const b=e.getBoundingClientRect();return [b.top,b.bottom,b.width].map(Math.round)};return {vh:innerHeight,map:r(document.querySelector('.gm-style')),card:r(card),panel:!!document.querySelector('#bfm-times'),hid:getComputedStyle(card).visibility}"
def wheel(y,at=(900,200)): A(d).scroll_from_origin(O.from_viewport(*at),0,y).perform();time.sleep(1.2);return J("return [map.getZoom(),scrollY]")
try:
  d.install_addon(z,temporary=True)
  play();print('first visit',J(G));d.save_screenshot('p1.png')
  d.get(U+'flights/ua1607');time.sleep(2);print('deltas',J("return [...document.querySelectorAll('[data-bfm-delta]')].map(x=>x.dataset.bfmDelta)"),'summary',J("return !!document.querySelector('#bfm-summary')"));d.save_screenshot('h.png')
  play();print('zoom in',wheel(-200),'zoom out',wheel(200),'over card',wheel(200,(900,700)))
  print('ctrl msg opacity',J("return [...document.querySelectorAll('.gm-style *')].filter(e=>/scroll to zoom/.test(e.textContent)&&!e.children.length).map(e=>getComputedStyle(e.parentElement).opacity)"))
  J("scrollTo(0,0)");d.save_screenshot('p2.png')
  A(d).send_keys('h').perform();time.sleep(.8);print('after H',J(G)['hid']);A(d).send_keys('h').perform();time.sleep(.5);print('again',J(G)['hid'])
  d.set_window_size(1300,800);time.sleep(1.5);print('resized',J(G))
  play('odd');print('odd page',J(G))
  main=d.current_window_handle;
  d.set_context('chrome');J("gBrowser.selectedTab=gBrowser.addTab('moz-extension://11111111-2222-3333-4444-555555555555/popup.html',{triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()})");d.set_context('content');time.sleep(1.5);d.switch_to.window([w for w in d.window_handles if w!=main][0]);d.save_screenshot('pop.png');print('popup',J("return [...document.querySelectorAll('input')].map(i=>i.checked)"));J("document.querySelectorAll('input').forEach(i=>i.click())");time.sleep(.5)
  d.switch_to.window(main);play();print('all off',J(G),wheel(200))
finally:d.quit()
