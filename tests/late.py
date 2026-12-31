# Usage: late.py <src folder/> <xpi path> <port of srv.py>. Dark mode for parts that appear or change late on a large page.
import sys,time,os,zipfile
from selenium import webdriver
from selenium.webdriver.firefox.service import Service
S,z,PORT=sys.argv[1:4];B='/tmp/ff/root/envs/f/bin/'
with zipfile.ZipFile(z,'w') as f:
  for n in os.listdir(S):
    t=open(S+n).read();f.writestr(n,t.replace('https://www.flightradar24.com/*','http://localhost/*') if n=='manifest.json' else t)
o=webdriver.FirefoxOptions();o.add_argument('-headless');o.binary_location=B+'firefox'
d=webdriver.Firefox(options=o,service=Service(B+'geckodriver'));J=d.execute_script
bg=lambda s:J("return [...new Set([...document.querySelectorAll(arguments[0])].map(e=>getComputedStyle(e).backgroundColor+' '+getComputedStyle(e).color))]",s)
try:
  d.install_addon(z,temporary=True);d.get(f'http://localhost:{PORT}/UAL61/432e2089');time.sleep(1)
  J("document.head.insertAdjacentHTML('beforeend','<style>.big{background:#fff}.big p{background:#eee;color:#222;margin:0}.alt .big p{background:#fff;color:#600}</style>');document.body.insertAdjacentHTML('beforeend','<section class=big>'+'<p>Text <b>x</b></p>'.repeat(500)+'</section>')");time.sleep(.5)
  print('large list added',bg('.big p'))
  J("document.body.classList.add('alt')");time.sleep(.1);print('just after a body class',bg('.big p'));time.sleep(2);print('once quiet',bg('.big p'))
  J("document.body.classList.remove('alt')");time.sleep(2);print('and back',bg('.big p'))
  J("const m=document.querySelector('.gm-style'),p=m.parentElement;m.remove();window.box=document.createElement('div');p.append(box)");time.sleep(.3)
  J("const g=document.createElement('div');g.className='gm-style';g.innerHTML='<i class=in style=background:#fff>x</i>';box.append(g)");time.sleep(.3)
  J("box.insertAdjacentHTML('beforeend','<div class=beside style=background:#fff;height:80px>x</div>');box.parentElement.insertAdjacentHTML('beforeend','<div class=beside2><div class=in2 style=background:#fff;height:80px>x</div></div>')");time.sleep(.3)
  J("document.querySelector('.beside2').insertAdjacentHTML('beforeend','<div class=deep style=background:#fff;height:80px>x</div>')");time.sleep(.4)
  print('map replaced: inside stays',bg('.in'),'beside goes dark',bg('.beside'),bg('.in2'),bg('.deep'))
finally:d.quit()
