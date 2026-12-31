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
  d.get(U+'flights/styled');time.sleep(2);print('history',J(AUDIT),'page',J("return getComputedStyle(document.querySelector('main .c')).backgroundColor"),'search box',J("return getComputedStyle(document.querySelector('.h input')).backgroundColor"))
  A(d).move_to_element(d.find_element('css selector','tbody tr:nth-child(2) td')).perform();time.sleep(.5);print('hover row',J("return getComputedStyle(document.querySelector('tbody tr:nth-child(2)')).backgroundColor"));d.save_screenshot(SH+'history.png')
  J("document.querySelector('main').insertAdjacentHTML('beforeend','<div id=late class=c><p>Added later</p></div>')");time.sleep(.4);print('added later',J("return [getComputedStyle(late).backgroundColor,getComputedStyle(late.firstChild).color]"))
  J("document.querySelectorAll('#pick .t').forEach(e=>e.classList.add('changed'))");time.sleep(.05);J("document.querySelectorAll('#pick .t').forEach(e=>e.classList.remove('changed'))");time.sleep(1);print('after class changes',J(AUDIT),J("return [...document.querySelectorAll('#pick .t')].map(e=>getComputedStyle(e).color)"),J("return getComputedStyle(document.querySelector('#pick input'),'::placeholder').color"))
  d.save_screenshot(SH+'history.png');print('types box',J("return document.querySelector('#bfm-summary').shadowRoot.querySelector('.fleet')?.innerText"))
  d.get(U.replace('/data/','/UAL61/432e2089'));time.sleep(1.5);print('live',J(AUDIT),J("const b=e=>getComputedStyle(e).backgroundColor;return {panel:b(panel),bubble:b(bubble),tile:b(tile),logo:b(logo)}"));d.save_screenshot(SH+'live.png')
  J("for(const e of [bdg1,arr1,cell1])e.classList.add('x');row1.classList.add('sel');row2.dataset.state='open';row3.style.background='#ffd44d'");time.sleep(1);print('highlighted rows',J(AUDIT),J("const b=e=>getComputedStyle(e).backgroundColor;return [row1,cell1,row2,cell2,row3].map(b)"),J("return [bdg1,arr1,bdg2].map(e=>getComputedStyle(e).color)"));d.save_screenshot(SH+'live.png')
  J("for(const e of [bdg1,arr1,cell1])e.classList.remove('x');row1.classList.remove('sel');delete row2.dataset.state;row3.style.background='#fff'");time.sleep(1);print('back to normal',J(AUDIT),J("return [row1,row2,row3].map(e=>getComputedStyle(e).backgroundColor)"))
  J("window.n=0;new MutationObserver(l=>n+=l.length).observe(document.body,{subtree:true,attributes:true})");time.sleep(1.5);print('idle changes per 1.5 s',J("return n"))
  J("history.pushState({},'','/some/thing');panel.insertAdjacentHTML('beforeend','<div id=late2 style=\\'background:#fff\\'>Late</div>')");time.sleep(.5);print('live, new part',J("return getComputedStyle(late2).backgroundColor"))
  play('43289029');time.sleep(1);J("scrollTo(0,innerHeight-60)");time.sleep(.5);print('replay',J(AUDIT));d.save_screenshot(SH+'replay.png')
  main=d.current_window_handle;C="return [document.querySelectorAll('[data-bfm-dark]').length,getComputedStyle(about).backgroundColor,getComputedStyle(document.body).backgroundColor,document.querySelector('#bfm-table').hasAttribute('data-dark'),about.getAttribute('style')]"
  d.set_context('chrome');J("gBrowser.selectedTab=gBrowser.addTab('moz-extension://11111111-2222-3333-4444-555555555555/popup.html',{triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()})");d.set_context('content');time.sleep(1.2)
  pop=[w for w in d.window_handles if w!=main][0]
  for word in ('off','on'):
    d.switch_to.window(pop);J("document.querySelector('[name=dark]').click()");time.sleep(.5);d.switch_to.window(main);time.sleep(1.2);print('switched',word,J(C))
finally:d.quit()
