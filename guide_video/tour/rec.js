/* 장면 촬영: node rec.js [장면 id …]  (없으면 전부) — 장면마다 frames/<id>/ 와 rec/<id>.json 을 따로 남겨, 한 장면만 다시 찍을 수 있다 */
const {open,sleep,tools,alias,W,H}=require('./common.js');const fs=require('fs');const path=require('path');
const DIR=process.env.TOUR_DIR||'main';const N=JSON.parse(fs.readFileSync(path.join(DIR,'narr.json'),'utf8'));const SC=require('./'+DIR+'/scenes.js');const PAD=0.8;
const want=process.argv.slice(2);const ids=Object.keys(N).filter(k=>!want.length||want.includes(k));
(async()=>{const {b,ctx,p}=await open();fs.mkdirSync(path.join(DIR,'rec'),{recursive:true});
 const stem=process.env.TOUR_JOB&&alias.J.get(process.env.TOUR_JOB)||[...alias.J.values()][0];const JOB=stem+'A';console.log('예시 제번',JOB);
 const cdp=await ctx.newCDPSession(p);let sink=null;
 cdp.on('Page.screencastFrame',async f=>{if(sink){const n=path.join(sink.dir,String(sink.i++).padStart(6,'0')+'.jpg');fs.writeFileSync(n,Buffer.from(f.data,'base64'));sink.meta.push([path.basename(n),f.metadata.timestamp])}try{await cdp.send('Page.screencastFrameAck',{sessionId:f.sessionId})}catch(e){}});
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:W,maxHeight:H,everyNthFrame:1});
 for(const id of ids){const sc=SC[id]||{};const K=sc.K||1;const T=tools(p,K);const dur=N[id].dur;
  /* 장면 준비: 탭을 모두 닫고 홈에서 시작 (장면마다 따로 찍을 수 있게) */
  await p.keyboard.press('Escape');await p.evaluate(()=>{const e=document.getElementById('__chip');if(e)e.remove();document.getElementById('tabCloseAll').click()});await sleep(600);await p.mouse.move(640,430);T.mx=640;T.my=430;
  let T0=0;const at=async f=>{const w=T0+f*dur*K*1000-Date.now();if(w>0)await sleep(w)};
  const box=async()=>{const c=await T.waitCur(6000);if(!c)throw new Error('화면 없음');return c};
  const h={p,T,JOB,at,sl:T.sl,mv:T.mv,cl:T.cl,dur,
   top:async n=>{h.last=n;const t=await T.topPos(n);await T.mv(t[0],t[1],550)},
   item:async n=>{let m=await T.menuPos(n);if(!m&&h.last){const t=await T.topPos(h.last);await T.mv(t[0]+6,t[1]+3,200);await T.mv(t[0],t[1],200);await T.sl(450);m=await T.menuPos(n)}if(!m)throw new Error('메뉴 없음 '+n);if(T.my<56)await T.mv(T.mx,Math.max(72,Math.min(m[1],96)),220);   /* 먼저 곧장 아래로 — 대각선으로 가면 옆 메뉴를 스쳐 다른 메뉴가 펼쳐진다 */
    await T.mv(m[0],m[1],450)},
   open:async(top,label)=>{await h.top(top);await T.sl(350);await h.item(label);await T.sl(200);await T.cl();await T.sl(250);await T.mv(640,400,450);await T.waitCur()},
   fr:async(fx,fy,ms=700)=>{const {box:b}=await box();await T.mv(b.x+b.width*fx,b.y+b.height*fy,ms)},
   el:async(sel,k=0,fx=.5,fy=.5,ms=700)=>{const {f,box:b}=await box();const r=await f.evaluate(([s,k,fx,fy])=>{const e=[...document.querySelectorAll(s)].filter(x=>x.getBoundingClientRect().width>0)[k];if(!e)return null;const q=e.getBoundingClientRect();return [q.left+q.width*fx,q.top+q.height*fy]},[sel,k,fx,fy]);if(!r)throw new Error('없음 '+sel);await T.mv(b.x+r[0],b.y+r[1],ms)},
   txt:async(t,k=0,ms=700)=>{const {f,box:b}=await box();const r=await f.evaluate(([t,k])=>{const e=[...document.querySelectorAll('td,th,button,span,div,a,label,b')].filter(x=>x.children.length===0&&x.textContent.trim()===t&&x.getBoundingClientRect().width>0)[k];if(!e)return null;const q=e.getBoundingClientRect();return [q.left+q.width/2,q.top+q.height/2]},[t,k]);if(!r)throw new Error('글자 없음 '+t);await T.mv(b.x+r[0],b.y+r[1],ms)},
   go:async o=>{const {f}=await box();await f.evaluate(o=>window.MES&&MES.go&&MES.go(o),o)},
   frame:async()=>(await box()).f,
   type:async(s,ms=140)=>{for(const ch of s){await p.keyboard.type(ch);await T.sl(ms)}},
   /* 자세히 판 도우미: 글자가 든 요소로 이동 · 오른쪽 단추 · 두 번 누르기 · Esc · 휠 · 파일 끌어다 놓기 */
   elt:async(sel,t,k=0,ms=700,fx=.5,fy=.5)=>{const {f,box:b}=await box();const r=await f.evaluate(([s,t,k,fx,fy])=>{const e=[...document.querySelectorAll(s)].filter(x=>x.getBoundingClientRect().width>0&&x.textContent.trim().includes(t))[k];if(!e)return null;const q=e.getBoundingClientRect();return [q.left+q.width*fx,q.top+q.height*fy]},[sel,t,k,fx,fy]);if(!r)throw new Error('없음 '+sel+' '+t);await T.mv(b.x+r[0],b.y+r[1],ms)},
   ws:async(sel,ms=12000)=>{const t=Date.now();while(Date.now()-t<ms){try{const {f}=await box();if(await f.evaluate(s=>[...document.querySelectorAll(s)].some(x=>x.getBoundingClientRect().width>0),sel))return true}catch(e){}await sleep(300)}return false},
   rc:async()=>{await p.mouse.down({button:'right'});await sleep(70);await p.mouse.up({button:'right'})},
   dc:async()=>{await p.mouse.dblclick(T.mx,T.my)},
   esc:async()=>{await p.keyboard.press('Escape')},
   key:async k=>{await p.keyboard.press(k)},
   wheel:async(dy,n=1,ms=450)=>{for(let i=0;i<n;i++){await p.mouse.wheel(0,dy);await T.sl(ms)}},
   chip:async t=>{await p.evaluate(t=>{const c=document.getElementById('__cur');if(!c)return;let e=document.getElementById('__chip');if(!t){if(e)e.remove();return}if(!e){e=document.createElement('div');e.id='__chip';e.style.cssText='position:absolute;left:18px;top:20px;white-space:nowrap;background:#fff;border:1.5px solid #2a6191;border-radius:6px;padding:5px 10px;font:600 13px/1.3 sans-serif;color:#123;box-shadow:0 4px 12px rgba(0,0,0,.35)';c.appendChild(e)}e.textContent=t},t)},
   drop:async(names,dir='sample')=>{const {f}=await box();const fl=names.map(n=>({name:n,b64:fs.readFileSync(path.join(dir,n)).toString('base64')}));await f.evaluate(fl=>{const dt=new DataTransfer();for(const f of fl){const b=atob(f.b64),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);dt.items.add(new File([u],f.name))}
     const t=document.elementFromPoint(innerWidth/2,innerHeight/2)||document.body;for(const ty of ['dragenter','dragover','drop'])t.dispatchEvent(new DragEvent(ty,{bubbles:true,cancelable:true,dataTransfer:dt}))},fl)},
   q:async fn=>{try{await fn()}catch(e){console.log('  건너뜀',String(e.message||e).slice(0,70))}}};
  if(sc.pre)try{await sc.pre(h)}catch(e){console.log(id,'준비 오류',String(e.message).slice(0,120))}
  const dir=path.join(DIR,'frames',id);fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
  sink={dir,i:0,meta:[]};await p.mouse.move(T.mx+1,T.my);await sleep(300);T0=Date.now();const a=T0/1000;
  try{if(sc.run)await sc.run(h)}catch(e){console.log(id,'오류',String(e.message||e).slice(0,160))}
  const late=(Date.now()-T0)/1000/K-dur;if(late>0)console.log(id,'늦음',late.toFixed(1));
  await at(1+PAD/dur);await p.mouse.move(T.mx+1,T.my+1);await sleep(250);const m=sink;sink=null;
  fs.writeFileSync(path.join(DIR,'rec',id+'.json'),JSON.stringify({start:a,end:Date.now()/1000,K,meta:m.meta}));console.log(id,'장',m.meta.length,'· K',K)}
 await b.close()})();
