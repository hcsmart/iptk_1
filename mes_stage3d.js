/* 원재료·구매품 입체보기 — 메뉴 「원재료 입체보기」「구매품 입체보기」(발주 화면을 ?view=3d 로 연 것)에서만 움직인다.
 * 가로 = 진행 단계(미발주 → 발주 → 입고), 세로 = 금형. 입고확정까지 끝난 품목은 숨긴다. DB 는 읽기만 한다.
 * 진행 중인 금형 = 이 구분으로 발주가 한 건이라도 나갔고, 아직 입고확정이 안 끝난 품목이 남은 금형. */
(function(){
 var sc=document.currentScript,VIEW=/[?&]view=3d/.test(location.search);
 window.STAGE_VIEW=VIEW;if(!VIEW||!sc)return;
 var CAT=sc.dataset.cat,TBL=sc.dataset.table,PAGE=sc.dataset.page,VER=(String(sc.src).match(/[?&]v=(\d+)/)||[])[1]||'1',MAT=CAT==='원재료';
 var DATA=null;
 function say(t){try{msg(t)}catch(e){}}
 function mask(){var m=document.getElementById('stage3dMask');
  if(!m){m=document.createElement('div');m.id='stage3dMask';m.style.cssText='position:fixed;inset:0;z-index:9800;background:#eef2f5;display:flex;align-items:center;justify-content:center;color:#56646f;font-size:14px;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent';document.body.appendChild(m)}
  return m}
 /* 1000줄씩 끝까지 읽는다 */
 async function all(table,q){var out=[];for(var off=0;off<60000;off+=1000){var rs=await MESDB.table(table).select(q+'&limit=1000&offset='+off,{fresh:true});(rs||[]).forEach(function(x){out.push(x)});if(!rs||rs.length<1000)break}return out}
 async function byJobs(table,sel,jobs,extra){var out=[];for(var i=0;i<jobs.length;i+=20){
   var inl=encodeURIComponent('('+jobs.slice(i,i+20).map(function(x){return '"'+String(x).replace(/"/g,'')+'"'}).join(',')+')');
   (await all(table,'select='+sel+'&job_no=in.'+inl+(extra||''))).forEach(function(x){out.push(x)})}return out}
 async function load(){
  for(var i=0;i<300&&!(window.MESDB&&MESDB.online);i++)await new Promise(function(r){setTimeout(r,100)});
  if(!(window.MESDB&&MESDB.online))throw new Error('DB에 연결되지 않았습니다');
  var c=encodeURIComponent(CAT),lines;
  try{lines=await all('order_lines','select=line_id,job_no,part_no,vendor_name,order_qty,status,cycle_no&category=eq.'+c+'&order=line_id')}
  catch(e){lines=await all('order_lines','select=line_id,job_no,part_no,vendor_name,order_qty,status&category=eq.'+c+'&order=line_id')}
  lines=lines.filter(function(l){return ['발주','입고','입고확정'].indexOf(String(l.status||''))>=0&&l.job_no&&l.part_no});
  var jobs=[...new Set(lines.map(function(l){return String(l.job_no)}))];
  if(!jobs.length)return {parts:[],done:0,jobs:[]};
  var pl=await byJobs(TBL,'job_no,part_no,part_name,spec,qty,image_url,row_no'+(MAT?',shape,thickness_dia,length,width':''),jobs,'&order=row_no');
  /* 현재 차수 (신규진행을 하면 새 차수가 생긴다) — 표가 없으면 모두 1차 */
  var cyc={},ended={};
  try{var cs;try{cs=await byJobs('part_cycles','job_no,part_no,cycle_no,ended_at',jobs,'&category=eq.'+c)}catch(e){cs=await byJobs('part_cycles','job_no,part_no,cycle_no',jobs,'&category=eq.'+c)}
   cs.forEach(function(r){var k=r.job_no+'|'+r.part_no,n=Number(r.cycle_no)||1;if(n>=(cyc[k]||1)){cyc[k]=n;ended[k]=!!r.ended_at}})}catch(e){}
  var dw={};try{(await byJobs('drawings','job_no,part_no,drawing_no,file_url',jobs,'&part_no=not.is.null&file_url=not.is.null&order=drawing_no')).forEach(function(x){var k=x.job_no+'|'+x.part_no;if(!dw[k])dw[k]=x.file_url})}catch(e){}
  var model={};try{(await all('job_pool','select=job_no,model&order=row_no')).forEach(function(r){model[r.job_no]=r.model||''})}catch(e){}
  var L={};lines.forEach(function(l){var k=l.job_no+'|'+l.part_no;if((Number(l.cycle_no)||1)!==(cyc[k]||1))return;(L[k]=L[k]||[]).push(l)});
  var seen={},parts=[],done=0;
  pl.forEach(function(r){var k=r.job_no+'|'+r.part_no;if(!r.part_no||seen[k])return;seen[k]=1;
   var a=L[k]||[],n={발주:0,입고:0,입고확정:0},oq=0,vendor='';a.forEach(function(l){n[l.status]++;oq+=Number(l.order_qty)||0;if(l.status!=='입고확정'||!vendor)vendor=l.vendor_name||vendor});
   var qty=Number(r.qty)||1,lane,state,stateText;
   if(ended[k]||(a.length&&!n.발주&&!n.입고)){done++;return}
   if(!a.length){lane=0;state='wait';stateText='미발주'}
   else if(n.발주){lane=1;state='order';stateText='발주 '+oq+'/'+qty+' — 입고 기다림'+(n.입고+n.입고확정?' (일부 입고)':'')}
   else{lane=2;state='recv';stateText='입고 — 입고확정 전'}
   var dim='';if(MAT){var d=[r.thickness_dia,r.length,r.width].map(Number).filter(function(v){return v>0});dim=d.length===3?d.join('*'):''}
   var spec=MAT?((r.spec&&/\d+\s*[*xX×]\s*\d+\s*[*xX×]\s*\d+/.test(r.spec))?r.spec:(dim||r.spec||'')):(r.spec||'');
   var nums=MAT?String(spec).split(/[*xX×]/).map(function(v){return parseFloat(v)}).filter(function(v){return v>0}):[];
   parts.push({job:String(r.job_no),part:r.part_no,name:r.part_name||'',qty:qty,lane:lane,state:state,stateText:stateText,where:CAT+(cyc[k]>1?' '+cyc[k]+'차':''),proc:'',vendor:vendor,defect:0,
    spec:spec,shape:r.shape||'',round:/환봉|원형|봉/.test(String(r.shape||'')),dim:nums.length>=2?nums.slice(0,3):null,img:r.image_url||'',pdf:dw[k]||'',geo:null})});
  var jm=new Map();parts.forEach(function(p){var o=jm.get(p.job)||{job:p.job,model:model[p.job]||'',n:0};o.n++;jm.set(p.job,o)});
  return {parts:parts,done:done,jobs:[...jm.values()]}}
 window.stage3dData=function(){if(!DATA)return null;
  return {title:CAT,label:CAT+' 입체보기',states:['wait','order','recv'],names:{order:'발주'},noDefect:true,
   help:'가로 = 진행 단계(미발주 → 발주 → 입고) · 세로 = 금형(발주가 나간 금형만) · 입고확정까지 끝난 품목은 사라짐 · '+(MAT?'PDF 도면이 있는 부품은 부품 그림을 윗면에':'부품 그림이 등록된 품목은 그림을 윗면에'),
   lanes:[{no:'미발주',name:'아직 발주 전',kind:'wait'},{no:'발주',name:'입고 기다림',kind:'step'},{no:'입고',name:'입고확정 전',kind:'step'}],
   parts:DATA.parts,done:DATA.done,jobs:DATA.jobs}};
 window.stage3dClose=function(){};
 window.stage3dPick=function(job,part){try{(window.parent.MES_GO||window.MES_GO)(PAGE,{job:job,part:part,from:'입체보기'})}catch(e){}};
 (async function(){var m=mask();m.textContent='🧊 '+CAT+' 부품 3D 를 불러오는 중입니다…';
  try{DATA=await load();m.style.display='block';m.innerHTML='<iframe src="stage3d.html?v='+VER+'" style="position:absolute;inset:0;width:100%;height:100%;border:0" title="입체보기"></iframe>';say(CAT+' 입체보기 화면을 열었습니다.')}
  catch(e){m.textContent='입체보기를 열지 못했습니다: '+String(e&&e.message||e).slice(0,120)}})();
})();
