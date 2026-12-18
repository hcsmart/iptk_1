const S=require('./base.js');(async()=>{const {open,msg,done,wait,log}=await S.start();
const pick=async p=>{await p.evaluate(J=>{jobQ.value=J;jobPick()},S.JOB);await wait(3500)};
const rts=p=>p.evaluate(()=>ROUTES.map((r,ri)=>ri+' '+r.part+(r.old?'(이전)':'')+' '+rowCyc(r)+'차 '+(r.saved?'저장됨':'미저장')+' | '+(r.steps||[]).map((s,i)=>procName(s)+(isHouse(r,i)?'[사내'+(houseDone(r,i)?'✔':'')+']':'')+(planV(r,i)?'['+planV(r,i)+']':'')+'<'+(isHouse(r,i)?'':stepState(r,i))+'>').join(' → ')));
const EV='({preventDefault(){},clientX:300,clientY:200})';
let p=await open('outsourcing_order_input.html',6000);await pick(p);
// (가) 공정편집: 면삭(외주·MK테크) → 밀링(사내) → 열처리(외주·베스텍)
await p.evaluate(()=>{const ri=ROUTES.findIndex(r=>r.part==='B16A');MESROUTE.open(null,ri);for(let i=6;i>=3;i--)MESROUTE.del(i);MESROUTE.setCode(2,'HQ');MESROUTE.setHouse(1,true);MESROUTE.setVendor(0,'MK테크');MESROUTE.setVendor(2,'베스텍');return MESROUTE.savePlan()});
await wait(3000);console.log('(가) 가공계획 적용:',await msg(p));
// (나) 화면을 완전히 다시 열어 계획 업체가 남아 있는지
p=await open('outsourcing_order_input.html',6000);await pick(p);
console.log('(나) 다시 열기 후:');(await rts(p)).forEach(x=>console.log('   ',x));
console.log('    공정편집 창 업체 칸:',JSON.stringify(await p.evaluate(()=>{const ri=ROUTES.findIndex(r=>r.part==='B16A');MESROUTE.open(null,ri);const v=[...document.querySelectorAll('#rtBody input[list]')].map(x=>x.value);ctxClose();return v})));
// (다) 공정1 발주
const order=async(ri,i,price,tag)=>{const pre=await p.evaluate(`(async()=>{ctxMenu(${EV},${ri},${i});await new Promise(r=>setTimeout(r,1500));const t=document.querySelector('#ctxPop .hd,#ctxPop .ttl0,#ctxPop')?.innerText.split('\\n')[0];const v=document.getElementById('cxVendor');return {t,vendor:v&&v.value,price:(document.getElementById('cxPrice')||{}).value}})()`);
 console.log(tag,'창:',JSON.stringify(pre));
 if(pre.vendor==null)return console.log('   → 발주 창이 아님:',await p.evaluate(()=>document.getElementById('ctxPop').innerText.replace(/\s+/g,' ').slice(0,300)));
 await p.evaluate(pr=>{const e=document.getElementById('cxPrice');e.value=String(pr);ctxPriceEdit(e);return ctxOrderNow()},price);await wait(3500);
 console.log('   결과:',await msg(p));
 await p.evaluate(()=>{try{document.querySelectorAll('[id^=mm],[id*=mail],[id*=Mail]').forEach(x=>{if(x.classList&&x.classList.contains('on'))x.classList.remove('on')})}catch(e){}})};
const recv=async(ri,i,withC,tag)=>{await p.evaluate(`ctxMenu(${EV},${ri},${i})`);await wait(1200);
 console.log(tag,'창:',await p.evaluate(()=>document.getElementById('ctxPop').innerText.split('\n')[0]));
 await p.evaluate(w=>ctxReceiveNow(w),withC);await wait(3500);console.log('   결과:',await msg(p))};
await order(0,0,100000,'(다) 공정1 발주');
console.log('   메일 창 떴는지:',await p.evaluate(()=>[...document.querySelectorAll('div')].filter(d=>/발주서|메일/.test((d.id||'')+(d.className||''))&&d.offsetParent).map(d=>d.id||d.className).slice(0,5)));
// 공정3 (열처리·베스텍 계획): 공정1 입고 전인데 발주 가능한지 (v400)
await order(0,2,50000,'(라) 공정3 선발주(공정1 입고 전, 계획 업체 있음)');
await recv(0,0,true,'(마) 공정1 입고+확정');
// 사내 공정2 완료
await p.evaluate(`ctxMenu(${EV},0,1)`);await wait(1500);
console.log('(바) 사내 창:',await p.evaluate(()=>document.getElementById('ctxPop').innerText.split('\n')[0]),'| 날짜',await p.evaluate(()=>hxDate.value),'작업자',await p.evaluate(()=>hxWorker.value),'단가',await p.evaluate(()=>document.getElementById('hxRate').value));
await p.evaluate(()=>{document.getElementById('hxMin').value='120';ctxHouseAmt();return ctxHouseSave()});await wait(3000);console.log('   결과:',await msg(p));
await recv(0,2,false,'(사) 공정3 입고만');
await p.evaluate(`ctxMenu(${EV},0,2)`);await wait(1200);console.log('(아) 확정 창:',await p.evaluate(()=>document.getElementById('ctxPop').innerText.split('\n')[0]));
await p.evaluate(()=>{document.getElementById('cxRate').value='10';ctxFixFromRate();return ctxConfirmNow()});await wait(3000);console.log('   결과:',await msg(p));
(await rts(p)).forEach(x=>console.log('   ',x));
await done()})();
