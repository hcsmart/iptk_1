const S=require('./base.js');(async()=>{const {open,msg,done,wait,log}=await S.start();
const pick=async p=>{await p.evaluate(J=>{jobQ.value=J;jobPick()},S.JOB);await wait(3500)};
const rts=p=>p.evaluate(()=>ROUTES.map((r,ri)=>ri+' '+r.part+(r.old?'(이전)':'')+' '+rowCyc(r)+'차 | '+(r.steps||[]).map((s,i)=>procName(s)+(isHouse(r,i)?'[사내'+(houseDone(r,i)?'✔':'')+']':'')+'<'+(isHouse(r,i)?'':stepState(r,i))+'>').join(' → ')));
const EV='({preventDefault(){},clientX:300,clientY:200})';
const top=p=>p.evaluate(()=>document.getElementById('ctxPop').innerText.split('\n')[0]);
let p=await open('outsourcing_order_input.html',6000);await pick(p);
// (자) 추가발주: 완료된 공정3
await p.evaluate(`ctxMenu(${EV},0,2)`);await wait(1200);console.log('(자) 완료 창:',await top(p));
await p.evaluate(()=>ctxExtraOrder());await wait(1500);console.log('   추가발주 창:',await top(p),'업체',await p.evaluate(()=>cxVendor.value));
await p.evaluate(()=>{const e=document.getElementById('cxPrice');e.value='20000';ctxPriceEdit(e);return ctxOrderNow()});await wait(3500);
(await rts(p)).forEach(x=>console.log('   ',x));
console.log('   공정3 수량:',JSON.stringify(await p.evaluate(()=>{const o=stepInfo(ROUTES[0],2);return {st:o.st,ord:o.orderQty,rcv:o.receiptQty,rem:o.remainQty,open:(o.openLines||[]).length}})));
await p.evaluate(`ctxMenu(${EV},0,2)`);await wait(1200);console.log('   입고 창:',await top(p));
await p.evaluate(()=>ctxReceiveNow(true));await wait(3500);
(await rts(p)).forEach(x=>console.log('   ',x));
// (차) 신규발주(공정편집 창) → 신규진행 창 → 2차
await p.evaluate(()=>{MESROUTE.open(null,0);MESROUTE.newOrder()});await wait(2500);
console.log('(차) 신규진행 창:',await p.evaluate(()=>{const m=document.getElementById('cycMask');return m?[...m.querySelectorAll('tbody tr')].map(t=>t.innerText.replace(/\s+/g,' ')).join(' / '):'안 뜸: '+message.textContent}));
await p.evaluate(()=>{const m=document.getElementById('cycMask');m.querySelectorAll('tbody input[data-i]:not(:disabled)').forEach(c=>c.checked=true);m.querySelector('#cycMemo').value='시뮬 재가공';m.querySelector('#cycGo').click()});await wait(4000);
console.log('   결과:',await msg(p));(await rts(p)).forEach(x=>console.log('   ',x));
// (카) 2차 줄에서 공정1 발주 → 입고+확정
const ri2=await p.evaluate(()=>ROUTES.findIndex(r=>r.part==='B16A'&&!r.old));
const riOld=await p.evaluate(()=>ROUTES.findIndex(r=>r.part==='B16A'&&r.old));
console.log('   줄 번호: 이전',riOld,'현재',ri2);
await p.evaluate(`ctxMenu(${EV},${riOld},0)`);await wait(1000);console.log('(카) 이전 차수 줄 공정1 누르면:',await top(p));await p.evaluate(()=>ctxClose());
await p.evaluate(`ctxMenu(${EV},${ri2},0)`);await wait(1500);console.log('   2차 공정1 창:',await top(p),'업체',await p.evaluate(()=>(document.getElementById('cxVendor')||{}).value));
await p.evaluate(()=>{const e=document.getElementById('cxPrice');e.value='110000';ctxPriceEdit(e);return ctxOrderNow()});await wait(3500);
await p.evaluate(`ctxMenu(${EV},${ri2},0)`);await wait(1200);console.log('   입고 창:',await top(p));
await p.evaluate(()=>ctxReceiveNow(true));await wait(3500);
(await rts(p)).forEach(x=>console.log('   ',x));
// (타) 같은 공정 중복 발주 방지: 2차 공정1 다시 → 완료 창이어야 함
await p.evaluate(`ctxMenu(${EV},${ri2},0)`);await wait(1000);console.log('(타) 완료된 칸 다시 누르면:',await top(p));await p.evaluate(()=>ctxClose());
// 2차 사내 공정2 완료 (차수 2로 저장되는지)
await p.evaluate(`ctxMenu(${EV},${ri2},1)`);await wait(1500);console.log('(파) 2차 사내 창:',await top(p));
await p.evaluate(()=>{document.getElementById('hxMin').value='60';ctxHouseAmt();return ctxHouseSave()});await wait(3000);console.log('   결과:',await msg(p));
(await rts(p)).forEach(x=>console.log('   ',x));
await done()})();
