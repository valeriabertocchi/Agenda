// Prova l'app su un iPad e un iPhone simulati: node prove/prova.js (serve Playwright). Le foto finiscono in FOTO.
const FOTO=process.env.FOTO||require('os').tmpdir();
const {chromium,devices}=require('playwright');const S=require('./finto-supabase.js');
let ko=0;const ok=(n,c,x)=>{if(!c)ko++;console.log((c?'ok   ':'NO   ')+n+(c||x===undefined?'':' -> '+JSON.stringify(x)));};
const attendi=async(f,ms=6000)=>{const t=Date.now();let v;while(Date.now()-t<ms){v=await f();if(v)return v;await new Promise(r=>setTimeout(r,80));}return v;};
(async()=>{S.app.listen(8701);S.db.listen(8702);
 const b=await chromium.launch();const U='http://localhost:8701/agenda/';
 const err=[];
 const nuovo=async(o)=>{const c=await b.newContext({locale:'it-IT',timezoneId:'Europe/Rome',...o});c.setDefaultTimeout(5000);const p=await c.newPage();p.on('pageerror',e=>err.push(String(e)));await p.clock.install({time:new Date('2026-12-22T11:05:00+01:00')});S.t0=0;return{c,p};};
 const lista=(p,n)=>p.$$eval(`#ul-${n} li`,L=>L.map(l=>l.innerText.replace(/\s+/g,' ').trim()+(l.classList.contains('fatta')?' ✓':'')));
 const entra=async(p)=>{await p.goto(U);await p.waitForSelector('#accesso:not([hidden])');await p.fill('#a-email','prova@example.com');await p.fill('#a-password','sbagliata');await p.click('#a-invia');await p.waitForSelector('#a-errore:not([hidden])');const t=await p.textContent('#a-errore');await p.fill('#a-password','giusta');await p.click('#a-invia');await p.waitForSelector('#app:not([hidden])');return t;};
 const {c:c1,p:ipad}=await nuovo({viewport:{width:1180,height:820},hasTouch:true});
 const {c:c2,p:tel}=await nuovo({...devices['iPhone 13']});
 ok('password sbagliata spiegata',(await entra(ipad))==='Email o password non corretti.');
 await entra(tel);
 const giro=async(p)=>{await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.clock.runFor(400);};
 const scrivi=async(p,l,t)=>{await p.fill('#v-'+l,t);await p.press('#v-'+l,'Enter');};
 await scrivi(ipad,'oggi','Pagare la bolletta');await scrivi(ipad,'oggi','<b>Marta</b> & co');await scrivi(ipad,'domani','Fare la spesa');await scrivi(ipad,'nessuna','Sistemare le foto');await scrivi(ipad,'nessuna','Tende nuove');
 ok('campo svuotato e ancora attivo',await ipad.evaluate(()=>document.activeElement.id==='v-nessuna'&&!document.activeElement.value));
 ok('testo con simboli resta testo',(await lista(ipad,'oggi'))[1]==='<b>Marta</b> & co',await lista(ipad,'oggi'));
 await ipad.clock.runFor(1000);ok('inviate 5 voci',await attendi(()=>S.righe.size===5),S.righe.size);
 await giro(tel);ok('telefono: stessi dati',await attendi(async()=>(await lista(tel,'oggi')).length===2&&(await lista(tel,'nessuna')).length===2),await lista(tel,'oggi'));
 // evento
 await ipad.click('#nuovo-evento');await ipad.click('#s-salva');ok('evento senza titolo rifiutato',await ipad.isVisible('#s-errore'));
 await ipad.fill('#s-titolo','Pranzo con Anna');await ipad.fill('#s-data','2026-12-24');await ipad.uncheck('#s-tutto');await ipad.fill('#s-ora','13:00');await ipad.fill('#s-fine','12:00');await ipad.press('#s-fine','Tab');
 ok('fine prima di inizio: avvisa che è il giorno dopo',await ipad.isVisible('#s-dopo')&&!(await ipad.isVisible('#s-errore')));await ipad.fill('#s-fine','14:00');await ipad.click('#s-salva');
 await ipad.click('#nuovo-evento');await ipad.fill('#s-titolo','Vigilia');await ipad.click('#s-salva');
 ok('eventi del giorno, tutto il giorno per primo',JSON.stringify(await ipad.$$eval('#eventi-del-giorno .evento',L=>L.map(x=>x.innerText)))===JSON.stringify(['Vigilia\nTutto il giorno','Pranzo con Anna\n13:00 – 14:00']),await ipad.$$eval('#eventi-del-giorno .evento',L=>L.map(x=>x.innerText)));
 ok('eventi non finiscono tra le cose da fare',!(await lista(ipad,'dopo')).length);
 // trascinare col mouse/penna su iPad
 const presa=async(p,t)=>{const m=p.locator('li',{hasText:t}).locator('.maniglia');await m.scrollIntoViewIfNeeded();return m.boundingBox();};
 const centro=(q)=>[q.x+q.width/2,q.y+q.height/2];
 let q=await presa(ipad,'Sistemare le foto'),d=await ipad.locator('.lista[data-drop=domani]').boundingBox();
 await ipad.mouse.move(...centro(q));await ipad.mouse.down();await ipad.mouse.move(q.x-60,q.y+10,{steps:4});await ipad.mouse.move(...centro(d),{steps:6});
 await ipad.screenshot({path:''+FOTO+'/ipad-trascina.png'});await ipad.mouse.up();
 ok('trascinata a domani',await attendi(async()=>(await lista(ipad,'domani')).includes('Sistemare le foto')),await lista(ipad,'domani'));
 await ipad.click('#messaggio-tasto');ok('annulla lo spostamento',(await lista(ipad,'nessuna')).includes('Sistemare le foto'));
 q=await presa(ipad,'Tende nuove');const cas=ipad.locator('.casella[data-drop="2026-12-29"]');await ipad.mouse.move(...centro(q));await ipad.mouse.down();await ipad.mouse.move(q.x,815,{steps:3});ok('vicino al bordo la pagina scorre',await attendi(async()=>{d=await cas.boundingBox();return d.y+d.height<815;}),d);
 await ipad.mouse.move(...centro(d),{steps:6});await ipad.mouse.up();
 ok('trascinata su un giorno del calendario',await attendi(async()=>(await lista(ipad,'dopo'))[0]==='Tende nuove mar 29 dic'),await lista(ipad,'dopo'));
 // trascinare col dito sul telefono (eventi touch veri via CDP)
 await tel.clock.runFor(31000);await giro(tel);await attendi(async()=>(await lista(tel,'dopo')).length===1);
 const cdp=await c2.newCDPSession(tel);const tocco=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
 q=await presa(tel,'Sistemare le foto');const sc0=await tel.evaluate(()=>scrollY);let [x,y]=centro(q);await tocco('touchStart',x,y);for(let i=1;i<=5;i++)await tocco('touchMove',x-i*8,y-i*6);
 ok('striscia dei giorni visibile sul telefono',await tel.isVisible('#striscia'));await tel.screenshot({path:''+FOTO+'/tel-trascina.png'});
 d=await tel.locator('#striscia [data-drop="oggi"]').boundingBox();for(let i=1;i<=5;i++)await tocco('touchMove',x+(centro(d)[0]-x)*i/5,y+(centro(d)[1]-y)*i/5);await tel.waitForTimeout(300);await tocco('touchEnd');
 ok('col dito spostata a oggi',await attendi(async()=>(await lista(tel,'oggi')).includes('Sistemare le foto')),await lista(tel,'oggi'));
 ok('la pagina non è scorsa',sc0===await tel.evaluate(()=>scrollY));
 // toccare la maniglia
 await tel.locator('li',{hasText:'Fare la spesa'}).locator('.maniglia').tap();ok('tocco: finestra sposta',await tel.isVisible('#sposta'));await tel.screenshot({path:''+FOTO+'/tel-sposta.png'});await tel.locator('#sposta [data-drop=nessuna]').tap();
 ok('tocco: spostata senza programma',(await lista(tel,'nessuna')).includes('Fare la spesa'));
 // spunta
 await tel.locator('li',{hasText:'Pagare la bolletta'}).locator('input').tap();ok('spuntata va in fondo',(await lista(tel,'oggi')).at(-1)==='Pagare la bolletta ✓',await lista(tel,'oggi'));
 await tel.clock.runFor(1000);await attendi(()=>[...S.righe.values()].some(r=>r.dati.fatta));await giro(ipad);
 ok('iPad vede la spunta e gli spostamenti',await attendi(async()=>{const o=await lista(ipad,'oggi');return o.includes('Pagare la bolletta ✓')&&o.includes('Sistemare le foto');}),await lista(ipad,'oggi'));
 // senza internet, modifiche sulla stessa voce da due dispositivi
 await c2.setOffline(true);await tel.locator('.apri',{hasText:'Marta'}).tap();await tel.fill('#s-note','portare il libro');await tel.tap('#s-salva');await scrivi(tel,'oggi','Scritta senza internet');await tel.clock.runFor(1000);
 ok('stato senza internet',(await tel.getAttribute('#spia','class'))==='offline');
 await ipad.locator('.apri',{hasText:'Marta'}).click();await ipad.fill('#s-titolo','Chiamare Marta');await ipad.click('#s-salva');await ipad.clock.runFor(1000);await attendi(()=>[...S.righe.values()].some(r=>r.dati.titolo==='Chiamare Marta'));
 await tel.reload();ok('riapertura senza internet: app e dati ci sono',(await lista(tel,'oggi')).includes('Scritta senza internet'),await lista(tel,'oggi'));
 await c2.setOffline(false);await tel.clock.runFor(1000);
 const m=()=>[...S.righe.values()].find(r=>r.dati.titolo==='Chiamare Marta');
 ok('tornato internet: le due modifiche si uniscono',await attendi(()=>m()&&m().dati.note==='portare il libro'),m()&&m().dati);
 ok('voce scritta offline arrivata',await attendi(()=>[...S.righe.values()].some(r=>r.dati.titolo==='Scritta senza internet')));
 // elimina + annulla
 await giro(ipad);await ipad.locator('.apri',{hasText:'Fare la spesa'}).click();await ipad.click('#s-elimina');ok('eliminata',!(await lista(ipad,'nessuna')).includes('Fare la spesa'));await ipad.click('#messaggio-tasto');ok('annulla elimina',(await lista(ipad,'nessuna')).includes('Fare la spesa'));
 await ipad.locator('.apri',{hasText:'Fare la spesa'}).click();await ipad.click('#s-elimina');await ipad.clock.runFor(1000);await attendi(()=>[...S.righe.values()].some(r=>r.eliminata));await tel.clock.runFor(1000);await giro(tel);
 ok('eliminata anche sul telefono',await attendi(async()=>!(await lista(tel,'nessuna')).includes('Fare la spesa')));
 await ipad.screenshot({path:''+FOTO+'/ipad.png',fullPage:true});await tel.screenshot({path:''+FOTO+'/tel.png',fullPage:true});
 await tel.evaluate(()=>{window.__n=0;new MutationObserver(()=>__n++).observe(document.getElementById('ul-oggi'),{childList:true});});await giro(tel);await tel.waitForTimeout(400);ok('nessun ridisegno se non cambia niente',await tel.evaluate(()=>__n)===0,await tel.evaluate(()=>__n));
 // il giorno dopo
 await ipad.clock.setFixedTime(new Date('2026-12-23T08:00:00+01:00'));await ipad.clock.runFor(31000);
 ok('il giorno dopo: non finite riproposte',(await lista(ipad,'oggi')).includes('Sistemare le foto da ieri'),await lista(ipad,'oggi'));
 ok('il giorno dopo: le fatte non tornano',!(await lista(ipad,'oggi')).some(x=>x.includes('bolletta')));
 ok('data salvata non toccata',[...S.righe.values()].find(r=>r.dati.titolo==='Sistemare le foto').dati.data==='2026-12-22');
 await ipad.locator('li',{hasText:'Sistemare le foto'}).locator('input').click();ok('finita oggi: resta visibile, spuntata',(await lista(ipad,'oggi')).includes('Sistemare le foto ✓'),await lista(ipad,'oggi'));
 // accesso scaduto senza internet
 await c2.setOffline(true);await tel.clock.setFixedTime(new Date('2026-12-22T15:00:00+01:00'));await tel.reload();await tel.waitForTimeout(1500);
 ok('accesso scaduto senza internet: si lavora lo stesso',await tel.isVisible('#app')&&(await lista(tel,'oggi')).length>0);
 await c2.setOffline(false);
 // versione nuova
 S.versione='agenda-9999';await ipad.evaluate(()=>navigator.serviceWorker.getRegistration().then(r=>r.update()));
 ok('avviso versione nuova',await attendi(async()=>(await ipad.textContent('#messaggio-testo')).includes('versione nuova')));
 await Promise.all([ipad.waitForNavigation(),ipad.click('#messaggio-tasto')]);ok('aggiornata, dati ancora lì',await attendi(async()=>(await lista(ipad,'oggi')).length>0));
 // uscita
 await ipad.click('#tasto-account');await ipad.click('#esci');ok('uscita: torna l\'accesso e i dati spariscono dal dispositivo',await attendi(async()=>await ipad.isVisible('#accesso')&&await ipad.evaluate(()=>!localStorage.getItem('agenda.voci.v1')||localStorage.getItem('agenda.voci.v1')==='{}')));
 for(const [n,p] of [['ipad',ipad],['tel',tel]])ok(n+': niente esce dai bordi',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 ok('nessun errore nella pagina',!err.length,err);
 console.log(ko?ko+' PROBLEMI':'TUTTO BENE');await b.close();process.exit(ko?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
