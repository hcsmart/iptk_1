const S=require('./base.js');(async()=>{const {open,msg,done,wait}=await S.start();
for(const [f,rf,nm] of [['material_order_input.html','material_receipt_input.html','원재료'],['purchase_order_input.html','purchase_receipt_input.html','구매품']]){
 let p=await open(f,6000);
 await p.evaluate(J=>selectJobRow(J),S.JOB);await wait(3000);
 console.log(`[${nm} 발주] 조회:`,await msg(p));
 console.log('  자재표:',JSON.stringify(await p.evaluate(()=>((jobView[jobIdx]||{}).bom||[]).map(b=>[b.part,b.name,b.mat||b.type||'',b.spec,b.qty,b.oq||0]))));
 await p.evaluate(()=>{bomBody.querySelectorAll('input[type=checkbox]:not(:disabled)').forEach(c=>c.checked=true);pickVendor(0)});
 console.log('  고른 업체:',await p.evaluate(()=>pickedVendors()[0]));
 await p.evaluate(()=>pushDown());await wait(1500);
 console.log('  요청 리스트:',JSON.stringify(await p.evaluate(()=>REQ.map(r=>[r.part,r.ord,r.buyPrice||r.price||0,r.amount||0,r.odate,r.rdate]))),'|',await msg(p));
 await p.evaluate(()=>{REQ.forEach((r,i)=>setBuy(r.no,String(10000*(i+1))))});await wait(500);
 console.log('  단가 입력 후:',JSON.stringify(await p.evaluate(()=>REQ.map(r=>[r.part,r.ord,r.buyPrice,r.amount]))));
 await p.evaluate(()=>save());await wait(4500);console.log('  저장:',await msg(p));
 // 입고
 p=await open(rf,6000);
 const info=await p.evaluate(J=>{const mine=rows.filter(r=>r.job===J);return {all:rows.length,mine:mine.map(r=>[r.no,r.part,r.vendor,r.ord,r.price,r.status,r.odate]),inDate:inDate.value}},S.JOB);
 console.log(`[${nm} 입고] 대기 목록:`,JSON.stringify(info));
 await p.evaluate(J=>{document.querySelectorAll('#body input[type=checkbox]').forEach(c=>{const r=rows.find(x=>x.no===Number(c.dataset.no));c.checked=!!(r&&r.job===J)})},S.JOB);
 console.log('  선택 건수:',await p.evaluate(()=>selected().length),'/ 다른 제번 선택 0?',await p.evaluate(J=>selected().every(r=>r.job===J),S.JOB));
 await p.evaluate(()=>applyReceipt());await wait(4500);console.log('  입고처리:',await msg(p));
}
await done()})();
