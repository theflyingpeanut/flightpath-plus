# Usage: speed.py <src folder/ or "none"> <xpi path> <port>. Measures the extension's own work on a busy stand-in live map.
# Phases: moving map, flight panel ticking, class changes on <body> while dragging, moving the pointer over a list.
import sys,time,os,zipfile,threading,json
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from selenium import webdriver
from selenium.webdriver.firefox.service import Service
S,z,PORT=sys.argv[1],sys.argv[2],int(sys.argv[3]);B='/tmp/ff/root/envs/f/bin/'
PAGE="""<!doctype html><title>UAL61</title><style>body{margin:0;background:#fff;color:#222;font:12px sans-serif}.m{position:absolute;width:14px;height:14px;background:#fc3}.drag{cursor:move}.on{color:#063}
#panel{position:fixed;left:0;top:0;width:330px;height:900px;overflow:auto;background:#2b2b2b}.c{background:#efefef;display:flex;border-bottom:1px solid #fff}.c b{color:#333}#list{position:fixed;right:0;top:0;width:400px;height:900px;overflow:hidden;background:#fff}.r{background:#fff}.r:hover{background:#eee}</style>
<div id=app><div id=wrap style="position:fixed;inset:0;background:#024"><div id=mapbox><div class=gm-style id=g></div></div></div><div id=panel></div><div id=list></div></div><script>
for(let i=0;i<800;i++){const d=document.createElement('div');d.className='m';g.append(d)}
panel.innerHTML=Array.from({length:120},(_,i)=>`<div class=c><span>Label ${i}</span><b class=v>1</b><i><u>x</u></i></div>`).join('');
list.innerHTML=Array.from({length:300},(_,i)=>`<div class=r><span>Row</span> <b>${i}</b> <a href=#>x</a></div>`).join('');
const ms=[...document.querySelectorAll('.m')],vs=[...document.querySelectorAll('.v')],rs=[...document.querySelectorAll('.r')];
window.run=(phase,dur,done)=>{const t0=performance.now();let last=t0,k=0,fr=[],sec=0;const f=t=>{fr.push(t-last);last=t;k++;
 if(phase==='map')ms.forEach((m,i)=>{m.style.transform=`translate(${300+(i*37+k)%900}px,${(i*53+k)%800}px)`});
 if(phase==='panel'&&k%6===0){for(let i=0;i<20;i++){vs[i].textContent=k+i;vs[i].style.width=k%50+'px'}for(let i=0;i<8;i++)vs[i].parentElement.classList.toggle('on')}
 if(phase==='body'&&k%15===0)document.body.classList.toggle('drag');
 if(phase==='hover')rs[k%60].querySelector('b').dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
 if(t-t0<dur)requestAnimationFrame(f);else{fr=fr.slice(2).sort((a,b)=>a-b);done([fr.length,fr[fr.length>>1],fr[Math.floor(fr.length*.99)],fr.filter(x=>x>25).length].map(x=>Math.round(x*10)/10))}};requestAnimationFrame(f)}
</script>"""
MON="Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
def table(plane):
  o="";cell=lambda n,c:f"<td><a href=#>{n}</a> <span>{c}</span><span>K{c}</span></td>"
  for i in range(100):
    date=f"{28-i%28} {MON[11-i//28]} 2026"
    mid=f"<td><a href='/data/flights/ua1607'>UA1607</a></td>" if plane else f"<td><a>B789</a><a href='/data/aircraft/n2996{i%9}'>N2996{i%9}</a></td>"
    o+=f"<tr><td>{date}</td>{cell('Washington','IAD')}{cell('San Francisco','SFO')}{mid}<td>5h {8+i%30}min</td><td>8:15 AM</td><td>9:01 AM</td><td>11:11 AM</td><td><span>Landed 11:10 AM</span></td><td><a href='/data/playback/{0x43289000+i:x}'>Play</a></td></tr>"
  return "<style>body{background:#f1f1f1;color:#222}td{padding:6px;background:#fff}</style><main style='width:1280px;margin:auto'><p id=tick>0</p><table>"+o+"</table></main>"
TICK="""<script>window.run=(p,dur,done)=>{const t0=performance.now();let last=t0,k=0,fr=[];const ms=[...document.querySelectorAll('.m')];const f=t=>{fr.push(t-last);last=t;k++;tick.textContent=k;
 ms.forEach((m,i)=>{m.style.transform=`translate(${(i*37+k)%900}px,${(i*53+k)%500}px)`});
 if(t-t0<dur)requestAnimationFrame(f);else{fr=fr.slice(2).sort((a,b)=>a-b);done([fr.length,fr[fr.length>>1],fr[Math.floor(fr.length*.99)],fr.filter(x=>x>25).length].map(x=>Math.round(x*10)/10))}};requestAnimationFrame(f)}</script>"""
HIST="<!doctype html><title>United Airlines UA1607 flight tracking and history | Flightradar24</title>"+table(False)+TICK
PLANE="<!doctype html><title>N29961 aircraft | Flightradar24</title>"+table(True)+TICK
PLAY="<!doctype html><title>United Airlines UA1607 flight history 28DEC26 | Flightradar24</title><style>body{margin:0;background:#f1f1f1;color:#222}.m{position:absolute;width:14px;height:14px;background:#fc3}</style><main><section style='height:700px;position:relative'><div class=gm-style style='height:100%;overflow:hidden;position:relative'>"+"<div class=m></div>"*400+"</div></section><div id=card style='width:1020px;height:200px;margin:-218px auto 40px;position:relative;background:#2b2b2b;color:#fff'><div>UAL1607 IAD Washington SFO San Francisco <a href='/data/aircraft/n29961'>N29961</a></div><small>DATE</small> <span>28 Dec 2026</span> <small>TIME</small> <span>1:21 pm</span> <small>UTC</small><div><small>BAROMETRIC ALTITUDE</small><div id=tick>0 ft</div></div><button>Graph</button><a href=#>KML</a></div><div style='background:#fff;width:1020px;margin:auto'><small>SCHEDULED DEPARTURE</small> 8:15 <small>SCHEDULED ARRIVAL</small> 11:11</div>"+"<p>Some <b>more</b> text</p>"*150+"</main>"+TICK
class H(BaseHTTPRequestHandler):
  def do_GET(s): s.send_response(200);s.send_header('content-type','text/html');s.end_headers();s.wfile.write((HIST if '/flights/' in s.path else PLANE if '/aircraft/' in s.path else PLAY if '/playback/' in s.path else PAGE).encode())
  def log_message(*a):pass
threading.Thread(target=ThreadingHTTPServer(('127.0.0.1',PORT),H).serve_forever,daemon=True).start()
SHIM='''const T={ms:0,max:0,n:0};const timed=(f)=>function(...a){const s=performance.now();try{return f.apply(this,a)}finally{const d=performance.now()-s;T.ms+=d;T.max=Math.max(T.max,d);T.n++}};
{const MO=window.MutationObserver,raf=window.requestAnimationFrame.bind(window),st=window.setTimeout.bind(window),ae=document.addEventListener.bind(document);
globalThis.MutationObserver=class extends MO{constructor(f){super(timed(f))}};globalThis.requestAnimationFrame=(f)=>raf(timed(f));const ri=window.requestIdleCallback.bind(window);globalThis.requestIdleCallback=(f,o)=>ri(timed(f),o);globalThis.setTimeout=(f,t)=>st(timed(f),t);
document.addEventListener=(n,f,o)=>ae(n,n==='mouseover'?timed(f):f,o);
window.addEventListener('speed',()=>{sessionStorage.speed=JSON.stringify(T);T.ms=T.max=T.n=0})}
'''
o=webdriver.FirefoxOptions();o.add_argument('-headless');o.add_argument('--width=1600');o.add_argument('--height=950');o.binary_location=B+'firefox';o.set_preference('privacy.reduceTimerPrecision',False)
d=webdriver.Firefox(options=o,service=Service(B+'geckodriver'))
try:
  if S!='none':
    with zipfile.ZipFile(z,'w') as f:
      for n in os.listdir(S):
        t=open(S+n).read()
        if n=='manifest.json': t=t.replace('https://www.flightradar24.com/*','http://localhost/*').replace('"zones.js", "parse.js"','"shim.js", "zones.js", "parse.js"')
        f.writestr(n,t)
      f.writestr('shim.js',SHIM)
    d.install_addon(z,temporary=True)
  d.get(f'http://localhost:{PORT}/UAL61/432e2089');time.sleep(2)
  J=d.execute_script;read=lambda:(J("sessionStorage.speed='';dispatchEvent(new Event('speed'))"),json.loads(J("return sessionStorage.speed") or '{}'))[1]
  first=read();print('page load, own work ms',round(first.get('ms',0),1),'longest',round(first.get('max',0),1),'dark',J("return getComputedStyle(document.querySelector('.c')).backgroundColor"))
  def measure(p):
    read();fr=d.execute_async_script("run(arguments[0],4000,arguments[1])",p);r=read()
    print(f"{p:8} own work {r.get('ms',0)/4:6.1f} ms per second, longest {r.get('max',0):5.1f} ms, calls {r.get('n',0):4} | frames {fr[0]}, median {fr[1]}, p99 {fr[2]}, over 25 ms: {fr[3]}")
  for p in ('map','panel','body','hover'): measure(p)
  for p,u in (('history','flights/ua1607'),('aircraft','aircraft/n29961'),('replay','playback/43289001')):
    d.get(f'http://localhost:{PORT}/data/{u}');time.sleep(3);r=read();print(p,'load ms',round(r.get('ms',0),1),'longest',round(r.get('max',0),1));measure(p)
  print('table on replay',J("return document.querySelector('#bfm-table')?.getBoundingClientRect().height"),'summary/panel',J("return !!document.querySelector('#bfm-times')"))
finally:d.quit()
