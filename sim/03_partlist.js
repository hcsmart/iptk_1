const S=require('./base.js');(async()=>{const {open,msg,done,wait}=await S.start();
let p=await open('partlist_material_input.html');
await p.evaluate(J=>{q_job.value=J;return loadJob(J)},S.JOB);await wait(1500);console.log('원재료 조회:',await msg(p));
for(const r of [['B16A','DIE PUNCH, BENDING','STD11','30*650*260','30','1'],['C31A','P, GUIDE PUNCH, BENDING','STD11','65*60*25','65','2']]){
 await p.evaluate(r=>{manOpen();mPn.value=r[0];mName.value=r[1];mMat.value=r[2];mSpec.value=r[3];mThk.value=r[4];mQty.value=r[5];manAdd()},r);}
await p.evaluate(()=>{manClose();save();fBy.value='시뮬';return saveChecked()});await wait(3500);console.log('원재료 등록:',await msg(p));
await p.evaluate(J=>loadJob(J),S.JOB);await wait(1500);
console.log('원재료 다시 읽기:',JSON.stringify(await p.evaluate(()=>data.map(r=>[r.part_no,r.part_name,r.material,r.spec,r.thickness_dia,r.length,r.width,r.qty,r.registered_by,r.registered_date]))));
p=await open('partlist_purchase_input.html');
await p.evaluate(J=>{q_job.value=J;return loadJob(J)},S.JOB);await wait(1500);console.log('구매품 조회:',await msg(p));
await p.evaluate(()=>{manOpen();mPn.value='B12A';mName.value="PUNCH, PIERC'G";mType.value='SJAL';mSpec.value='8*60*P6.1';mMaker.value='MISUMI';mRemark.value='시뮬 비고';mQty.value='2';manAdd();manClose();save();fBy.value='시뮬';return saveChecked()});
await wait(3500);console.log('구매품 등록:',await msg(p));
await p.evaluate(J=>loadJob(J),S.JOB);await wait(1500);
console.log('구매품 다시 읽기:',JSON.stringify(await p.evaluate(()=>data.map(r=>[r.part_no,r.part_name,r.type,r.spec,r.maker,r.remark,r.qty]))));
console.log('표 머리글:',await p.evaluate(()=>[...document.querySelectorAll('thead th')].map(x=>x.textContent.trim()).join('|')));
await done()})();
