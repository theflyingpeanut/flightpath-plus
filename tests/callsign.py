import sys,time,urllib.request,zipfile,os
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
d=webdriver.Firefox(options=o,service=Service(B+'geckodriver',service_args=['--allow-system-access']));J=d.execute_script;PORT=sys.argv[4];U='http://localhost:'+PORT+'/data/'
def play(x='4328911b'):
  d.get(U+'playback/'+x)
  for _ in range(40):
    if J("return !!(window.map&&map.getZoom&&document.querySelector('.gm-style'))"):break
    time.sleep(.5)
  time.sleep(2.5)
G="const r=e=>{const b=e.getBoundingClientRect();return [b.top,b.bottom,b.width].map(Math.round)};return {vh:innerHeight,map:r(document.querySelector('.gm-style')),card:r(card),panel:!!document.querySelector('#bfm-times'),hid:getComputedStyle(card).visibility}"
def wheel(y,at=(900,200)): A(d).scroll_from_origin(O.from_viewport(*at),0,y).perform();time.sleep(1.2);return J("return [map.getZoom(),scrollY]")
mode=sys.argv[3]
R="const s=document.querySelector('#bfm-times').shadowRoot;"
L=R+"return [s.querySelectorAll('.rows a').length,s.querySelector('.big')?.textContent,s.textContent.includes('could not'),s.querySelector('[aria-current]')?.innerText.slice(0,11)]"
def hist():
  x=urllib.request.urlopen('http://localhost:'+PORT+'/log').read().decode().split('\n');return [l for l in x if '/flights/' in l or '/callsigns/' in l]
T="const t=document.querySelector('#bfm-table')?.shadowRoot;return t&&[t.querySelector('h2').textContent,...[...t.querySelectorAll('tbody tr')].map(r=>r.innerText.replace(/\\s+/g,' '))]"
try:
  d.install_addon(z,temporary=True)
  d.get(U+'flights/none');J("document.cookie='mode="+mode+";path=/'");hist()
  play('4328ca24');time.sleep(1);print(mode,'first',J(L),hist(),J(T));d.save_screenshot('/tmp/ff/t2/cs_'+mode+'.png')
  print(J(R+"return s.querySelector('.box').innerText"))
  play('4328ca17');print(mode,'other listed replay',J(L),hist())
  d.get(U+'callsigns/qtr49l');time.sleep(2);print('history page',J("return document.querySelector('#bfm-summary')?.shadowRoot.querySelector('.box').innerText"))
finally:d.quit()
