const S=require('./base.js');(async()=>{const {open,msg,done,wait}=await S.start();
for(const f of ['manufacturing_cost_inquiry.html','sales_status.html','job_cost_sheet.html','sales_plan_status.html','machining_purchase_progress.html','job_progress_board.html']){
 const p=await open(f,8000);
 const r=await p.evaluate(B=>{const trs=[...document.querySelectorAll('tr')].filter(t=>t.innerText.includes(B));
  const heads=[...document.querySelectorAll('thead tr')].map(t=>[...t.cells].map(c=>c.innerText.trim().replace(/\s+/g,' ')).join('|')).join(' // ').slice(0,900);
  return {heads,rows:trs.slice(0,4).map(t=>[...t.cells].map(c=>c.innerText.trim().replace(/\s+/g,' ')).join('|').slice(0,700)),msg:(document.getElementById('message')||{}).textContent}},S.JOBB);
 console.log('==',f,'\n 머리:',r.heads,'\n 행:',JSON.stringify(r.rows,null,1),'\n 메시지:',r.msg);
}
await done()})();
