# Usage: upgrade.py <old zip> <new zip>. Checks that favourites survive loading the new version over the old one.
import sys,time
from selenium import webdriver
from selenium.webdriver.firefox.service import Service
B='/tmp/ff/root/envs/f/bin/';o=webdriver.FirefoxOptions();o.add_argument('-headless');o.binary_location=B+'firefox'
u='11111111-2222-3333-4444-555555555555';o.set_preference('extensions.webextensions.uuids','{"better-flight-map@private.local":"'+u+'"}')
d=webdriver.Firefox(options=o,service=Service(B+'geckodriver',service_args=['--allow-system-access']));J=d.execute_script
def menu():
  d.switch_to.window(d.window_handles[0]);d.set_context('chrome');J("gBrowser.selectedTab=gBrowser.addTab('moz-extension://"+u+"/popup.html',{triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()})");d.set_context('content');time.sleep(1.5);d.switch_to.window(d.window_handles[-1])
try:
  d.install_addon(sys.argv[1],temporary=True);menu()
  d.execute_async_script("browser.storage.local.set({favourites:{UA1607:{note:'x',added:1}},settings:{auto:true}}).then(arguments[0])");print('old',J("return document.getElementById('version').textContent"));d.switch_to.window(d.window_handles[0])
  d.install_addon(sys.argv[2],temporary=True);time.sleep(1);menu();print('new',J("return [browser.runtime.getManifest().name,document.getElementById('version').textContent,[...document.querySelectorAll('li a')].map(a=>a.innerText),document.querySelector('[name=auto]').checked,document.querySelector('[name=badge]').checked]"))
finally:d.quit()
