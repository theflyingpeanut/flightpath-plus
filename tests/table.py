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
T="const h=document.querySelector('#bfm-table'),s=h?.shadowRoot;const q=e=>e.getBoundingClientRect();"
L=T+"return h?{rows:s.querySelectorAll('tbody tr').length,first:s.querySelector('tbody tr').innerText.replace(/\\s+/g,' '),third:s.querySelectorAll('tbody tr')[2].innerText.replace(/\\s+/g,' '),now:s.querySelectorAll('.now').length,strip:Math.round(q(air).top-q(document.querySelector('.gm-style')).bottom),above:Math.round(q(h).top-q(air).bottom),under:Math.round(q(about).top-q(h).bottom),sameWidth:Math.round(q(h).width-q(air).width),sideways:s.querySelector('.scroll').scrollWidth-s.querySelector('.scroll').clientWidth}:null"
def hist():
  x=urllib.request.urlopen('http://localhost:'+PORT+'/log').read().decode().split('\n');return len([l for l in x if '/flights/' in l])
try:
  d.install_addon(z,temporary=True)
  if sys.argv[3]=='auto': d.get(U+'flights/none');J("document.cookie='mode=real;path=/'")
  else: d.get(U+'flights/real');time.sleep(2.5)
  hist();play('43289001');time.sleep(1);print(sys.argv[3],J(L),'requests',hist())
  J("scrollTo(0,innerHeight-60)");time.sleep(.6);d.save_screenshot('/tmp/ff/t2/table_'+sys.argv[3]+'.png')
  J(T+"s.querySelectorAll('tbody tr')[5].querySelector('a:not(.reg)').click()");time.sleep(4);print('after Play',J("return location.pathname"),J(L)['now'],'requests',hist())
  J(T+"[...s.querySelectorAll('.buttons button')].pop().click()");time.sleep(.5);print('fleet',J(T+"return s.querySelector('.fleet').innerText"));print('hidden rows',J(T+"return s.querySelectorAll('tbody tr').length"))
finally:d.quit()
