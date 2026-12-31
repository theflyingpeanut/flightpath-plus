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
  x=urllib.request.urlopen('http://localhost:'+PORT+'/log').read().decode().split('\n');return [l for l in x if '/flights/' in l]
Q="const b=document.querySelector('#bfm-table').shadowRoot;"
def tab(n=3): return J(Q+"return [b.querySelector('.top .sub').textContent,[...b.querySelectorAll('.zones [aria-pressed=true]')].map(x=>x.textContent)[0],b.querySelector('.none')?.textContent,...[...b.querySelectorAll('tbody tr')].slice(0,arguments[0]).map(r=>r.innerText.replace(/\\s+/g,' '))]",n)
def key(k): J(Q+"b.querySelector('[data-key="+k+"]').click()");time.sleep(.5)
def sel(k,v): J(Q+"const s=b.querySelector('select[data-key="+k+"]');s.focus();s.value=[...s.options].find(o=>o.text.startsWith(arguments[0])).value;s.dispatchEvent(new Event('change'))",v);time.sleep(.5)
try:
  d.install_addon(z,temporary=True)
  d.get(U+'flights/real');time.sleep(2.5);J("document.querySelector('#bfm-summary').shadowRoot.querySelector('.star').click()");time.sleep(.5);print('star',J("return document.querySelector('#bfm-summary').shadowRoot.querySelector('.star').textContent"))
  hist();play('43289001');J("scrollTo(0,innerHeight-60)")
  print('filters',J(Q+"return [...b.querySelectorAll('select')].map(s=>[...s.options].map(o=>o.text).join(' / '))"),'chart before click',J(Q+"return !!b.querySelector('.chart')"))
  print(tab());key('zone-utc');print(tab());key('zone-own');print(tab());print('focus kept',J(Q+"return b.activeElement?.dataset.key"));key('zone-utc')
  sel('type','B739');print('B739',tab(2),J(Q+"return b.activeElement?.dataset.key"));sel('status','Upcoming');print('+upcoming',tab(2));key('clear');sel('status','Upcoming');print('upcoming',tab(2));key('clear')
  key('chart-button');time.sleep(.6);print('chart',J(Q+"const c=b.querySelector('.chart');return [c.querySelector('h3').textContent,c.querySelector('.sub').textContent,[...c.querySelectorAll('text')].map(t=>t.textContent).join('|'),c.querySelectorAll('circle').length,c.querySelector('svg').getBoundingClientRect().width,b.querySelector('.card').clientWidth]"))
  r=J(Q+"const r=b.querySelector('svg').getBoundingClientRect();return [r.left,r.top,r.width]");A(d).move_by_offset(int(r[0]+r[2]*.4),int(r[1]+90)).perform();time.sleep(.5);print('tip',J(Q+"return b.querySelector('.tip').innerText.replace(/\\n/g,' | ')"));d.save_screenshot('/tmp/ff/t2/new_dark.png')
  print('requests',len(hist()));play('43289001');print('remembered zone',tab(1),'chart closed again',J(Q+"return !b.querySelector('.chart')"))
  d.get(U+'aircraft/a7-btl');time.sleep(2);print('aircraft',J("return document.querySelector('#bfm-summary').shadowRoot.querySelector('.box').innerText.replace(/\\n/g,' | ')"));J("document.querySelector('#bfm-summary').shadowRoot.querySelector('.star').click()");time.sleep(.4);d.save_screenshot('/tmp/ff/t2/new_plane.png')
  play('4328ca24');J("scrollTo(0,0)");print('panel stars',J("return [...document.querySelector('#bfm-times').shadowRoot.querySelectorAll('.star')].map(x=>x.textContent)"));print(tab());d.save_screenshot('/tmp/ff/t2/new_panel.png')
  main=d.current_window_handle;d.set_context('chrome');J("gBrowser.selectedTab=gBrowser.addTab('moz-extension://11111111-2222-3333-4444-555555555555/popup.html',{triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()})");d.set_context('content');time.sleep(1.2)
  d.switch_to.window([w for w in d.window_handles if w!=main][0]);print('popup',J("return [...document.querySelectorAll('li a')].map(x=>x.innerText.replace('\\n',': ')+' '+x.href)"));d.save_screenshot('/tmp/ff/t2/new_popup.png')
  J("document.querySelector('[name=dark]').click()");J("document.querySelector('li button').click()");time.sleep(.5);print('after remove',J("return document.querySelectorAll('li').length"))
  d.switch_to.window(main);play('43289001');J("scrollTo(0,innerHeight-60)");key('chart-button');time.sleep(.6);d.save_screenshot('/tmp/ff/t2/new_light.png');print('clock kept after a settings change',tab(0))
finally:d.quit()
