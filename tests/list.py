import sys,time,zipfile,os
from selenium import webdriver
from selenium.webdriver.common.action_chains import ActionChains as A
from selenium.webdriver.common.actions.wheel_input import ScrollOrigin as O
from selenium.webdriver.firefox.service import Service
B='/tmp/ff/root/envs/f/bin/';S=sys.argv[1]
z=sys.argv[2]
with zipfile.ZipFile(z,'w') as f:
  for n in os.listdir(S):
    t=open(S+n).read().replace('mode: "closed"','mode: "open"'); f.writestr(n,t.replace('https://www.flightradar24.com/*','http://localhost/*') if n=='manifest.json' else t)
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
R="const s=document.querySelector('#bfm-times').shadowRoot;"
L=R+"return {rows:s.querySelectorAll('.rows a').length,here:s.querySelector('[aria-current]')?.innerText.replace(/\\n/g,' '),steps:[...s.querySelectorAll('.steps > *')].map(x=>x.tagName+' '+(x.getAttribute('href')||'')),url:location.pathname,bottom:Math.round(s.host.getBoundingClientRect().bottom),vh:innerHeight}"
try:
  d.install_addon(z,temporary=True)
  d.get(U+'flights/gold');time.sleep(2)
  play('43289000');print('newest',J(L));d.save_screenshot('/tmp/ff/t2/list.png')
  J(R+"s.querySelector('.rows').scrollTop=50");J("tm.textContent='2:45 pm'");time.sleep(1.2)
  print('scroll kept after time change',J(R+"return [s.querySelector('.rows').scrollTop, s.textContent.includes('45')]"))
  J(R+"s.querySelector('.steps a').click()");time.sleep(4);print('after Earlier',J(L))
  J(R+"s.querySelectorAll('.rows a')[5].click()");time.sleep(4);print('after picking 6th',J(L))
  d.set_window_size(1100,560);time.sleep(1.5);print('short window',J(L));d.save_screenshot('/tmp/ff/t2/list2.png')
finally:d.quit()
