const S=require('./base.js');(async()=>{const {open,msg,done,wait}=await S.start();
const p=await open('sales_plan_input.html');
await p.evaluate(B=>loadJob(B),S.JOBB);await wait(2500);console.log('불러오기:',await msg(p));
const snap=()=>p.evaluate(()=>{const g=id=>(document.getElementById(id)||{}).value;return {job:g('job_no'),model:g('model'),pn:g('product_name'),cust:g('customer_name'),set:g('process_set_qty'),mk:g('make_type'),mass:g('mass_vendor'),dwg:g('drawing_no'),op:g('order_price'),tp:g('target_price'),goal:[g('receipt_date'),g('design_end_date'),g('machining_end_date'),g('assembly_end_date'),g('s1_planned_date'),g('delivery_planned_date')],can:['receipt','design','machining','assembly','tryout','complete'].map(k=>g('can_'+k+'_date')),r:[1,2,3,4,5,6,7,8].map(i=>g('r'+i)),profit:g('ad_profit'),amt:['design_internal_amount','raw_material_amount','purchase_amount','machining_external_amount','assembly_internal_amount'].map(g)}});
console.log('수주에서 채워진 값:',JSON.stringify(await snap()));
// 일정: 접수 오늘, 이후 10일 간격 (목표 = 완료일정 → 지연 없음)
await p.evaluate(()=>{const d=n=>{const x=new Date();x.setDate(x.getDate()+n);return x.toLocaleDateString('sv-SE')};const set=(id,v)=>{const e=document.getElementById(id);if(e){e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}};
 const G=['receipt_date','design_end_date','machining_end_date','assembly_end_date','s1_planned_date','delivery_planned_date'],K=['receipt','design','machining','assembly','tryout','complete'];
 G.forEach((id,i)=>set(id,d(i*10)));K.forEach((k,i)=>{set('can_'+k+'_date',d(i*10));set('req_'+k+'_date',d(i*10+2))});
 set('ad_profit','9000000');/* 배분율(r1~r8)은 건드리지 않는다 — 합계 100%로 저장하면 공용 기본 배분율이 덮어써진다 */try{adSum();autoDist()}catch(e){window.__e=String(e)}markLate()});
console.log('자동배분 후:',JSON.stringify(await snap()),await p.evaluate(()=>window.__e||''),'| 지연표시 칸',await p.evaluate(()=>document.querySelectorAll('table.ev .late').length));
await p.evaluate(()=>save());await wait(3500);console.log('저장:',await msg(p));
await p.evaluate(B=>{clearForm(true);return loadJob(B)},S.JOBB);await wait(2500);console.log('다시 읽기:',await msg(p));console.log(JSON.stringify(await snap()));
await done()})();
