const S=require('./base.js');(async()=>{const {open,msg,done,wait}=await S.start();
// (1) 사내가공 실적등록
let p=await open('machining_result_input.html',5000);
await p.evaluate(J=>{jobQ.value=J;return loadJob(J)},S.JOB);await wait(2500);
console.log('사내가공 조회:',await msg(p));
console.log('  부품:',JSON.stringify(await p.evaluate(()=>PARTS.map(x=>x.part+'('+(x.steps||[]).length+'공정)'))),'차수표',JSON.stringify(await p.evaluate(()=>CYC)),'기존 실적',await p.evaluate(()=>RES.length),'iptk 작업자목록 포함?',await p.evaluate(()=>WORKERS.includes('iptk')));
await p.evaluate(()=>{pickPart(PARTS.findIndex(x=>x.part==='B16A'))});await wait(1200);
console.log('  B16A 공정 선택지:',await p.evaluate(()=>[...proc.options].map(o=>o.value+':'+o.text).join(', ')),'| 날짜',await p.evaluate(()=>workDate.value),'| 작업자 기본',await p.evaluate(()=>worker.value),'| 단가',await p.evaluate(()=>rate.value));
await p.evaluate(()=>{proc.value='MS';proc.dispatchEvent(new Event('change'));minutes.value='30';calcCost();if(!worker.value)worker.value=WORKERS.includes('iptk')?'iptk':WORKERS[0];return addResult()});await wait(3000);
console.log('  등록:',await msg(p));
// (2) 조립 실적
p=await open('assembly_result_input.html',6000);
let ji=await p.evaluate(J=>jobView.findIndex(x=>x.job===J),S.JOB);console.log('조립: 제번 목록에 있음?',ji>=0,'(전체',await p.evaluate(()=>jobView.length),'건)');
await p.evaluate(i=>pickJob(i),ji);await wait(2000);console.log('  조회:',await msg(p));
await p.evaluate(()=>hxOpen(null,ALL));await wait(1500);
console.log('  실적 창:',await p.evaluate(()=>hxTitle.textContent),'| 작업자',await p.evaluate(()=>document.getElementById('hxWorker').value),'| 단가',await p.evaluate(()=>document.getElementById('hxRate').value));
await p.evaluate(()=>{document.getElementById('hxMin').value='180';document.getElementById('hxHc').value='2';hxCalc();return hxSave()});await wait(3000);console.log('  등록:',await msg(p));
// (3) 설계 실적
p=await open('design_result_input.html',6000);
ji=await p.evaluate(J=>jobView.findIndex(x=>x.job===J),S.JOB);console.log('설계: 제번 목록에 있음?',ji>=0);
await p.evaluate(i=>pickJob(i),ji);await wait(2000);console.log('  조회:',await msg(p),'| 행:',await p.evaluate(()=>PARTS.map(x=>x.part).join(',')));
await p.evaluate(()=>hxOpen(null,ALL));await wait(1500);
console.log('  실적 창:',await p.evaluate(()=>hxTitle.textContent),'| 단가',await p.evaluate(()=>document.getElementById('hxRate').value));
await p.evaluate(()=>{document.getElementById('hxMin').value='240';hxCalc();return hxSave()});await wait(3000);console.log('  등록:',await msg(p));
await done()})();
