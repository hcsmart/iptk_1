const S=require('./base.js');(async()=>{const {open,msg,done,wait}=await S.start();
const p=await open('sale_order_input.html');
await p.evaluate(B=>{clearForm();const set=(id,v)=>{const e=document.getElementById(id);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};
 set('base_job',B);set('proc_cnt','1');set('model','SIM-MODEL');set('product_name','시뮬레이션 제품');set('drawing_no','SIM-DWG-01');
 const d=n=>{const x=new Date();x.setDate(x.getDate()+n);return x.toLocaleDateString('sv-SE')};
 set('order_date',d(0));set('s1p',d(40));set('dlvp',d(60));set('quo_price','100000000');set('order_price','90000000');set('nego_amount','1000000');set('nego_note','시험');
 set('cust_name','나라엠엔디');set('mp_name','시험양산처(직접입력)');set('remark','시뮬레이션 점검용 — 삭제 예정');
 document.querySelector('.devbox input[data-dev="사내설계"]').click();document.querySelector('.devbox input[data-dev="사내제작"]').click()},S.JOBB);
console.log('미리보기 제번:',await p.evaluate(()=>job_preview.value),'/ 개발유형:',await p.evaluate(()=>devtype.value));
console.log('저장 결과:',await p.evaluate(()=>save()));await wait(2500);console.log('안내:',await msg(p));
// 다시 읽기
await p.evaluate(B=>{clearForm();base_job.value=B;return loadJob(B+'A',true)},S.JOBB);await wait(2500);
console.log('다시 읽은 값:',JSON.stringify(await p.evaluate(()=>({model:model.value,pn:product_name.value,dwg:drawing_no.value,mp:mp_name.value,mpc:mp_code.value,cust:cust_name.value,custc:cust_code.value,op:order_price.value,qp:quo_price.value,nego:nego_amount.value,cnt:proc_cnt.value,dev:devtype.value,od:order_date.value}))));
await done()})();
