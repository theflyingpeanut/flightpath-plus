# Usage: toolbar.py <src folder/> <xpi path> <port of srv.py> <screenshot prefix>. Checks the toolbar icon per page.
import sys,time,zipfile,os
from selenium import webdriver
from selenium.webdriver.firefox.service import Service
B='/tmp/ff/root/envs/f/bin/';S,z,PORT,shot=sys.argv[1:5]
with zipfile.ZipFile(z,'w') as f:
  for n in os.listdir(S):
    t=open(S+n).read();f.writestr(n,t.replace('https://www.flightradar24.com/*','http://localhost/*') if n=='manifest.json' else t)
o=webdriver.FirefoxOptions();o.add_argument('-headless');o.add_argument('--width=1400');o.add_argument('--height=900');o.binary_location=B+'firefox'
d=webdriver.Firefox(options=o,service=Service(B+'geckodriver',service_args=['--allow-system-access']));J=d.execute_script;U='http://localhost:'+PORT+'/data/'
def look(name,shoot=False):
  time.sleep(2.5);d.set_context('chrome')
  r=J("const w=document.getElementById('better-flight-map_private_local-browser-action')||document.querySelector('[id^=better-flight-map]');if(!w)return 'no button';const b=w.querySelector('toolbarbutton')||w;const i=(b.getAttribute('style')||'').match(/icon[\\w-]*\\.svg/);return [w.closest('toolbar')?.id,i&&i[0],b.getAttribute('badge'),b.getAttribute('tooltiptext')||b.getAttribute('label')]")
  if shoot:
    d.find_element('id','nav-bar').screenshot(shot+name+'.png')
  d.set_context('content');print(name,r)
try:
  d.install_addon(z,temporary=True)
  d.get('about:blank');look('elsewhere',True)
  d.get(U+'flights/real');look('history',True)
  d.get(U+'playback/43289001');look('replay')
  J("history.pushState({},'','/data/playback/43289002');document.body.append('x')");look('after address change')
  d.get(U+'aircraft/a7-btl');look('aircraft')
  d.get('http://localhost:'+PORT+'/UAL61/432e2089');look('live map',True)
  d.get('about:blank');look('left the site')
  d.back();look('back to live map');d.back();look('back to aircraft')
finally:d.quit()
