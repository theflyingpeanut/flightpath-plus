import puppeteer from 'puppeteer';
const port=process.argv[2],mode=process.argv[3],U=`http://localhost:${port}/data/`,T='/tmp/ff/t2/';
const px=process.env.HTTPS_PROXY.replace(/\/$/,'');
const b=await puppeteer.launch({headless:true,pipe:true,enableExtensions:['/tmp/ff/chrome/ext'],args:['--no-sandbox','--window-size=1800,1000','--proxy-server='+px,'--proxy-bypass-list=localhost','--enable-unsafe-swiftshader'],defaultViewport:{width:1800,height:914}});
const p=await b.newPage();const w=ms=>new Promise(r=>setTimeout(r,ms));p.on('pageerror',e=>console.log('PAGE ERROR',e.message));
const J=s=>p.evaluate(s);const hist=async()=>(await (await fetch(`http://localhost:${port}/log`)).text()).split('\n').filter(l=>l.includes('/flights/')).length;
const play=async id=>{await p.goto(U+'playback/'+id);await p.waitForFunction("window.map&&map.getZoom&&document.querySelector('.gm-style')",{timeout:20000});await w(2500)};
// closed shadow roots are read through the DevTools tree
const shadow=async id=>{const c=await p.createCDPSession();const {root}=await c.send('DOM.getDocument',{depth:-1,pierce:true});let o='';const f=(n,i)=>{if(i&&n.nodeType===3&&n.parentTag!=='STYLE')o+=n.nodeValue+' | ';for(const k of[...(n.shadowRoots||[]),...(n.children||[])]){k.parentTag=n.nodeName;f(k,i||(n.attributes||[]).includes(id))}};f(root,false);return o.replace(/\s+/g,' ').slice(0,420)};
try{
 if(mode==='main'){
  await play('43289001');await hist();
  console.log('no history yet:',await shadow('bfm-times'));
  await p.goto(U+'flights/real');await w(2000);console.log('summary:',await shadow('bfm-summary'));console.log('deltas',await J("document.querySelectorAll('[data-bfm-delta]').length"));
  await play('43289001');await hist();console.log('panel:',await shadow('bfm-times'));console.log('table:',(await shadow('bfm-table')).slice(0,200));
  await p.mouse.move(900,200);const z0=await J('map.getZoom()');await p.mouse.wheel({deltaY:-200});await w(1200);const z1=await J('map.getZoom()');await p.mouse.wheel({deltaY:200});await w(1200);console.log('zoom',z0,z1,await J('map.getZoom()'),'page scroll',await J('scrollY'));
  console.log('layout',await J("(()=>{const q=e=>e.getBoundingClientRect();const m=q(document.querySelector('.gm-style')),c=q(card);return {mapBottom:m.bottom,cardBottom:c.bottom,strip:q(air).top-m.bottom,table:q(document.querySelector('#bfm-table')).top-q(air).bottom,dark:getComputedStyle(about).backgroundColor}})()"));
  await p.keyboard.press('h');await w(700);console.log('H hides card:',await J("getComputedStyle(card).visibility"));await p.keyboard.press('h');await w(500);
  await p.screenshot({path:T+'chrome_replay.png'});
 }else{
  await p.goto(U+'flights/none');await J("document.cookie='mode=real;path=/'");await hist();
  await play('43289001');console.log('automatic off: requests',await hist());
  const id=[...(await b.extensions()).keys()][0];const q=await b.newPage();q.on('pageerror',e=>console.log('POPUP ERROR',e.message));await q.goto(`chrome-extension://${id}/popup.html`);await w(500);
  console.log('popup',await q.evaluate("[...document.querySelectorAll('input')].map(i=>i.name+':'+i.checked).join(' ')+' '+document.getElementById('version').textContent"));
  await q.click('[name=auto]');await w(400);await p.bringToFront();await play('43289001');await w(800);console.log('automatic on: requests',await hist(),(await shadow('bfm-table')).slice(0,120));
  await play('43289002');console.log('second replay: requests',await hist());
  await p.goto(`http://localhost:${port}/UAL61/432e2089`);await w(1500);console.log('live panel',await J("getComputedStyle(panel).backgroundColor"));
  await q.bringToFront();await q.click('[name=dark]');await w(300);await p.bringToFront();await w(900);console.log('dark off: panel',await J("getComputedStyle(panel).backgroundColor"));
 }
}catch(e){console.log('FAIL',e.message)}finally{await b.close()}
