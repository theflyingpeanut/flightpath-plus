# Usage: popup.py <src folder> <xpi path> <screenshot path>. Shows the toolbar menu and its links.
import sys,time,zipfile,os
from selenium import webdriver
from selenium.webdriver.firefox.service import Service
B='/tmp/ff/root/envs/f/bin/';S,z,shot=sys.argv[1:4]
with zipfile.ZipFile(z,'w') as f:
  for n in os.listdir(S): f.write(os.path.join(S,n),n)
o=webdriver.FirefoxOptions();o.add_argument('-headless');o.binary_location=B+'firefox'
o.set_preference('extensions.webextensions.uuids','{"better-flight-map@private.local":"11111111-2222-3333-4444-555555555555"}')
d=webdriver.Firefox(options=o,service=Service(B+'geckodriver',service_args=['--allow-system-access']));J=d.execute_script
try:
  d.install_addon(z,temporary=True);main=d.current_window_handle;d.set_context('chrome')
  J("gBrowser.selectedTab=gBrowser.addTab('moz-extension://11111111-2222-3333-4444-555555555555/popup.html',{triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()})");d.set_context('content');time.sleep(1.5)
  d.switch_to.window([w for w in d.window_handles if w!=main][0])
  print('switches',J("return [...document.querySelectorAll('input')].map(i=>i.name+':'+i.checked).join(' ')"))
  print('links',J("return [...document.querySelectorAll('[data-link]')].map(a=>[a.textContent.trim(),a.getAttribute('href'),a.title])"))
  d.find_element('tag name','html').screenshot(shot)
finally:d.quit()
