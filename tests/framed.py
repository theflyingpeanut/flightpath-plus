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
AUDIT="""const P=t=>{const m=t.match(/[\\d.]+/g).map(Number);return {c:m.slice(0,3),a:m[3]??1}},lum=c=>{const f=c.map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*f[0]+.7152*f[1]+.0722*f[2]};
const bad=[];let n=0;const scan=(r,base)=>{for(const e of r.querySelectorAll('*')){if(e.closest('.gm-style,#bfm-times,#bfm-summary,style,script,title,head'))continue;if(e.shadowRoot)scan(e.shadowRoot,e);if(![...e.childNodes].some(t=>t.nodeType==3&&t.data.trim())||!e.getClientRects().length)continue;let b=e,bg;for(;;){bg=P(getComputedStyle(b).backgroundColor);if(bg.a>.5)break;b=b.parentElement||base;if(!b){bg={c:[24,24,24]};break}}const x=lum(P(getComputedStyle(e).color).c),y=lum(bg.c),k=(Math.max(x,y)+.05)/(Math.min(x,y)+.05);n++;if(k<4.5)bad.push([e.tagName,e.className,e.textContent.slice(0,20),+k.toFixed(2)])}};scan(document,null);return {checked:n,low:bad}"""
SH="/tmp/ff/t2/dark_"
try:
  d.install_addon(z,temporary=True)
  d.get(U.replace('/data/','/ACA126/432e2089'));time.sleep(1.5)
  print('panel',J(AUDIT),J("return Object.fromEntries(['chip','find','route','circle','cell','bar','blue','bluecell','badge','ic1','ic2','sec1','sec2'].map(i=>[i,getComputedStyle(document.getElementById(i)).backgroundColor]))"),J("return [getComputedStyle(icon).filter,getComputedStyle(vec).fill]"));d.save_screenshot(SH+sys.argv[3]+'.png')
  if sys.argv[3]=='framed':
    d.set_context('chrome');J("gBrowser.addTab('moz-extension://11111111-2222-3333-4444-555555555555/popup.html',{triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()})");d.set_context('content');time.sleep(1.2)
    main=d.current_window_handle;d.switch_to.window([w for w in d.window_handles if w!=main][0])
    print(d.execute_async_script("const f=arguments[0];browser.tabs.query({}).then(async t=>{for(const x of t)try{f(await browser.tabs.sendMessage(x.id,'dark-details'))}catch(e){}})"))
finally:d.quit()
