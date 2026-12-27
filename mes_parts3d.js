/* mes_parts3d.js — v490  「3D 공장 보기」 안에서 여는 부품 3D 의 자료 (DB 는 읽기만 한다)
 *  PARTS3D.load('원재료' | '구매품' | '사내외가공') → stage3d.html 이 그리는 자료 {label, lanes, parts, done, jobs …}
 *  PARTS3D.mold(제번) → X-ray 금형 보기(mold3d.html)가 그리는 자료 {job, parts} — 끝난 부품까지 전부
 *  PARTS3D.PAGE[구분] → 부품을 두 번 눌렀을 때 열 발주 화면
 *  원재료·구매품: 가로 = 진행 단계(미발주 → 발주 → 입고), 발주가 한 건이라도 나간 금형만. 입고확정까지 끝난 품목은 숨긴다.
 *  사내외가공: 가로 = 공정 번호. 공정·발주·사내실적을 묶는 규칙은 「사내외가공 발주」(outsourcing_order_input.html)의
 *   buildBase · buildOrdered · orderAgg · stepInfo · buildHouse 와 같아야 한다 — 그쪽을 고치면 여기도 같이 고친다. */
(function(){
if(window.PARTS3D)return;
const PAGE={'원재료':'원재료 발주','구매품':'구매품 발주','사내외가공':'사내외가공 발주'};
const F={fresh:true},enc=encodeURIComponent,num=v=>Number(v)||0;
/* 1000줄씩 끝까지 읽는다 */
async function all(table,q){const out=[];for(let off=0;off<60000;off+=1000){const rs=await MESDB.table(table).select(`${q}&limit=1000&offset=${off}`,F);out.push(...(rs||[]));if(!rs||rs.length<1000)break}return out}
/* 제번 40개씩 끊어 읽는다 (한꺼번에 보내고 순서는 그대로) */
async function byJobs(table,sel,jobs,extra){const g=[];for(let i=0;i<jobs.length;i+=40)g.push(jobs.slice(i,i+40));
 return (await Promise.all(g.map(a=>all(table,`select=${sel}&job_no=in.${enc('('+a.map(x=>'"'+String(x).replace(/"/g,'')+'"').join(',')+')')}${extra||''}`)))).flat()}
const orEmpty=p=>p.catch(()=>[]);
const drawings=jobs=>orEmpty(byJobs('drawings','job_no,part_no,drawing_no,file_url',jobs,'&part_no=not.is.null&file_url=not.is.null&order=drawing_no'))
 .then(rs=>{const m={};rs.forEach(x=>{const k=x.job_no+'|'+x.part_no;if(!m[k])m[k]=x.file_url});return m});
/* 현재 차수 (신규진행을 하면 새 차수가 생긴다) — 표가 없으면 모두 1차 */
const cycles=(jobs,cat)=>{const q=c=>byJobs('part_cycles',c,jobs,`&category=eq.${enc(cat)}&order=cycle_no`);
 return orEmpty(q('job_no,part_no,cycle_no,ended_at').catch(()=>q('job_no,part_no,cycle_no')))
  .then(rs=>{const no={},ended={};rs.forEach(r=>{const k=r.job_no+'|'+String(r.part_no||'').trim(),n=num(r.cycle_no)||1;if(n>=(no[k]||1)){no[k]=n;ended[k]=!!r.ended_at}});return {no,ended}})};
const sizes=s=>String(s||'').split(/[*xX×]/).map(v=>parseFloat(v)).filter(v=>v>0);
const isRound=s=>/환봉|원형|봉/.test(String(s||''));
const jobList=(parts,model)=>{const m=new Map();parts.forEach(p=>{const o=m.get(p.job)||{job:p.job,model:model[p.job]||'',n:0};o.n++;m.set(p.job,o)});return [...m.values()]};

/* ── 원재료·구매품 ── */
async function loadBuy(CAT){
 const MAT=CAT==='원재료',c=enc(CAT),LQ=x=>`select=line_id,job_no,part_no,vendor_name,order_qty,status${x}&category=eq.${c}&order=line_id`;
 const lines=(await all('order_lines',LQ(',cycle_no')).catch(()=>all('order_lines',LQ('')))).filter(l=>['발주','입고','입고확정'].includes(String(l.status||''))&&l.job_no&&l.part_no);
 const jobs=[...new Set(lines.map(l=>String(l.job_no)))],parts=[],model={};let done=0;
 if(jobs.length){
  const [pl,cy,dw,jp]=await Promise.all([
   byJobs(MAT?'partlist_materials':'partlist_purchases','job_no,part_no,part_name,spec,qty,image_url,row_no'+(MAT?',shape,thickness_dia,length,width':''),jobs,'&order=row_no'),
   cycles(jobs,CAT),drawings(jobs),orEmpty(all('job_pool','select=job_no,model&order=row_no'))]);
  jp.forEach(r=>{model[r.job_no]=r.model||''});
  const cyc=k=>{const i=k.indexOf('|');return cy.no[k.slice(0,i+1)+k.slice(i+1).trim()]||1},end=k=>{const i=k.indexOf('|');return cy.ended[k.slice(0,i+1)+k.slice(i+1).trim()]};
  const L={};lines.forEach(l=>{const k=l.job_no+'|'+l.part_no;if((num(l.cycle_no)||1)===cyc(k))(L[k]=L[k]||[]).push(l)});
  const seen=new Set();
  pl.forEach(r=>{const k=r.job_no+'|'+r.part_no;if(!r.part_no||seen.has(k))return;seen.add(k);
   const a=L[k]||[],n={발주:0,입고:0,입고확정:0};let oq=0,vendor='';a.forEach(l=>{n[l.status]++;oq+=num(l.order_qty);if(l.status!=='입고확정'||!vendor)vendor=l.vendor_name||vendor});
   const qty=num(r.qty)||1;let lane,state,stateText;
   if(end(k)||(a.length&&!n.발주&&!n.입고)){done++;return}
   if(!a.length){lane=0;state='wait';stateText='미발주'}
   else if(n.발주){lane=1;state='order';stateText=`발주 ${oq}/${qty} — 입고 기다림`+(n.입고+n.입고확정?' (일부 입고)':'')}
   else{lane=2;state='recv';stateText='입고 — 입고확정 전'}
   const d=MAT?[r.thickness_dia,r.length,r.width].map(Number).filter(v=>v>0):[],dim=d.length===3?d.join('*'):'';
   const spec=MAT?((r.spec&&/\d+\s*[*xX×]\s*\d+\s*[*xX×]\s*\d+/.test(r.spec))?r.spec:(dim||r.spec||'')):(r.spec||''),ns=MAT?sizes(spec):[];
   parts.push({job:String(r.job_no),part:r.part_no,name:r.part_name||'',qty,lane,state,stateText,where:CAT+(cyc(k)>1?` ${cyc(k)}차`:''),proc:'',vendor,defect:0,
    spec,shape:r.shape||'',round:isRound(r.shape),dim:ns.length>=2?ns.slice(0,3):null,img:r.image_url||'',pdf:dw[k]||'',geo:null})});
 }
 return {title:CAT,label:CAT+' 부품 3D',states:['wait','order','recv'],names:{order:'발주'},noDefect:true,
  help:'가로 = 진행 단계(미발주 → 발주 → 입고) · 세로 = 금형(발주가 나간 금형만) · 입고확정까지 끝난 품목은 사라짐 · '+(MAT?'PDF 도면이 있는 부품은 부품 그림을 윗면에':'부품 그림이 등록된 품목은 그림을 윗면에'),
  lanes:[{no:'미발주',name:'아직 발주 전',kind:'wait'},{no:'발주',name:'입고 기다림',kind:'step'},{no:'입고',name:'입고확정 전',kind:'step'}],
  parts,done,jobs:jobList(parts,model)}}

/* ── 사내외가공 ── */
const MAXSTEP=10,code=s=>String((s&&typeof s==='object')?(s.process_code||s.code||''):(s??'')).trim();
/* 조 번호 — mes_ctx.js MESJO.norm 과 같은 규칙 (A→1, 2조→2, 1/3→1) */
const joNum=v=>{const s=String(v??'').trim();let m=/^(\d+)\s*(?:조.*)?$/.exec(s)||/^(\d+)\s*\/\s*\d+$/.exec(s);if(m)return String(Number(m[1]));
 if(/^[A-Za-z]{1,2}$/.test(s)){let n=0;for(const ch of s.toUpperCase())n=n*26+(ch.charCodeAt(0)-64);return String(n)}return s};
const okey=(p,k,c)=>[p||'',k||'',c==null?'':(num(c)||1)].join('|');
/* 가공계획 + (계획에 없는 PartList 부품 × 기준공정) → 부품 줄. 조 → PartList 순서 */
function routes(rs,pm,std){
 const out=[],planned=new Set();
 rs.forEach(r=>{const st=(Array.isArray(r.steps)?r.steps:[]).map(code).filter(Boolean).slice(0,MAXSTEP);planned.add(joNum(r.process_code)+'|'+r.part_no);
  out.push({part:r.part_no,name:r.part_name||'',jo:joNum(r.process_code),qty:r.qty!=null?Number(r.qty):1,steps:st,inhouse:st.map((_,i)=>!!(Array.isArray(r.inhouse)&&r.inhouse[i]))})});
 const s0=std&&std[0]||{},st=(Array.isArray(s0.steps)?s0.steps:[]).map(code).filter(Boolean).slice(0,MAXSTEP),ih=Array.isArray(s0.inhouse)?s0.inhouse:[];
 pm.forEach(r=>{if(!planned.has(joNum(r.process_code)+'|'+r.part_no))out.push({part:r.part_no,name:r.part_name||'',jo:joNum(r.process_code),qty:r.qty!=null?Number(r.qty):1,steps:st,inhouse:st.map((_,i)=>!!ih[i])})});
 const seen=new Set(),base=out.filter(r=>{const k=r.jo+'|'+r.part;return !seen.has(k)&&seen.add(k)});
 const PO=new Map();pm.forEach((x,i)=>{for(const k of[joNum(x.process_code)+'|'+x.part_no,'|'+x.part_no])if(!PO.has(k))PO.set(k,i)});
 const ord=r=>PO.get(r.jo+'|'+r.part)??PO.get('|'+r.part)??1e9;
 return base.sort((a,b)=>num(a.jo)-num(b.jo)||ord(a)-ord(b)||String(a.part).localeCompare(String(b.part),'ko',{numeric:true}))}
/* 한 공정의 발주 줄들 → 상태(출고·입고·완료)와 업체(가장 최근 발주). 추가발주가 하나라도 안 들어왔으면 출고 */
function agg(a){const rcv=l=>/입고/.test(String(l.status||''));
 const open=a.some(l=>!rcv(l)&&num(l.order_qty)>num(l.receipt_qty)),recv=a.some(l=>!(!rcv(l)&&num(l.order_qty)>num(l.receipt_qty))&&l.status!=='입고확정');
 return {st:open?'출고':recv?'입고':'완료',vendor:String(a[a.length-1].vendor_name||'')}}
async function loadMac(only){   /* only = 제번 하나만 (X-ray 금형 보기) — 끝난 부품까지 D.all 에 담는다 */
 const jp=only?[{job_no:only}]:await all('job_pool','select=job_no,model&order=row_no'),jobs=jp.map(r=>String(r.job_no)),C='외주가공',D={title:'전체 부품',label:'사내외가공 부품 3D',lanes:[],parts:[],done:0,jobs:[],all:[]};
 if(!jobs.length)return D;
 const OL=c=>byJobs('order_lines','line_id,job_no,part_no,vendor_name,machining_process_code,step_no,status,order_qty,receipt_qty'+c,jobs,`&category=eq.${enc(C)}&order=line_id`);
 const DR=c=>byJobs('design_results','job_no,part_no,machining_process_code,work_minutes'+c,jobs,'&work_type=eq.'+enc('가공')+'&order=row_no');
 const [mp,pm,std,ol,hs,pu,cy,dw,pn,nc,ps]=await Promise.all([
  byJobs('machining_plan_parts','job_no,part_no,part_name,process_code,qty,steps,inhouse,row_no',jobs,'&order=row_no'),
  byJobs('partlist_materials','job_no,part_no,part_name,process_code,qty,image_url,spec,shape,row_no',jobs,'&order=row_no'),
  MESDB.table('machining_standard_routes').select('select=*&order=standard_process_no&limit=1'),
  OL(',cycle_no').catch(()=>OL('')),orEmpty(DR(',cycle_no').catch(()=>DR(''))),
  orEmpty(byJobs('partlist_purchases','job_no,part_no,image_url,row_no',jobs,'&order=row_no')),cycles(jobs,C),drawings(jobs),
  orEmpty(all('processes','select=process_code,process_name&order=process_code')),
  orEmpty(byJobs('nonconformances','job_no,part_no,cycle_no,defect_qty',jobs,'&step_no=not.is.null&order=nc_no')),
  orEmpty(byJobs('part_shapes','job_no,part_no,shape',jobs,'&order=part_no'))]);
 const group=a=>{const m=new Map();a.forEach(x=>{const k=String(x.job_no);if(!m.has(k))m.set(k,[]);m.get(k).push(x)});return m};
 const gR=group(mp),gP=group(pm),PN={},IMG={},META={},GEO={},ORD=new Map(),HOUSE={},DEF={},model={};
 jp.forEach(r=>{model[r.job_no]=r.model||''});
 pn.forEach(p=>{const c=String(p.process_code||'').trim();if(c)PN[c]=PN[c.toUpperCase()]=p.process_name||''});
 const pname=c=>PN[c]||PN[c.toUpperCase()]||c;
 [...pm,...pu].forEach(x=>{if(x.image_url)IMG[x.job_no+'|'+x.part_no]=x.image_url});
 pm.forEach(x=>{META[x.job_no+'|'+x.part_no]=x});
 ps.forEach(x=>{if(x.shape&&(x.shape.o||x.shape.oc))GEO[x.job_no+'|'+x.part_no]=x.shape});
 ol.sort((a,b)=>num(a.line_id)-num(b.line_id)).forEach(l=>{if(!['발주','입고','입고확정'].includes(String(l.status||'')))return;
  const k=l.job_no+'|'+okey(l.part_no,l.step_no?'#'+l.step_no:l.machining_process_code,l.cycle_no);if(!ORD.has(k))ORD.set(k,[]);ORD.get(k).push(l)});
 hs.forEach(e=>{const k=e.job_no+'|'+okey(e.part_no,code(e.machining_process_code),e.cycle_no);HOUSE[k]=(HOUSE[k]||0)+num(e.work_minutes)});
 nc.forEach(d=>{const k=[d.job_no||'',d.part_no||'',num(d.cycle_no)||1].join('|');DEF[k]=(DEF[k]||0)+num(d.defect_qty)});
 /* 부품마다 현재 차수 한 줄 — 공정이 없는 부품은 뺀다 */
 const rows=jobs.flatMap(job=>routes(gR.get(job)||[],gP.get(job)||[],std).map(r=>({...r,job,cyc:cy.no[job+'|'+String(r.part||'').trim()]||1}))).filter(r=>r.steps.length);
 const maxN=Math.max(0,...rows.map(r=>r.steps.length));
 const step=(r,i)=>{const c=r.steps[i];let a=ORD.get(r.job+'|'+okey(r.part,'#'+(i+1),r.cyc));
  if(!a&&r.steps.indexOf(c)===i)a=ORD.get(r.job+'|'+okey(r.part,c,r.cyc));   /* 옛 발주(순번 없음)는 첫 동일코드 공정에만 */
  return a?agg(a):{st:'',vendor:''}};
 /* 칸 번호는 가장 긴 부품의 공정 수(maxN)까지. 부품은 자기 공정 수 대비 진행한 만큼 이동한다 (3공정짜리가 2번째 공정이면 전체의 2/3 지점) */
 D.lanes=[{no:'대기',name:'아직 시작 전',kind:'wait'},...Array.from({length:maxN},(_,k)=>({no:String(k+1),name:k+1===maxN?'마지막 공정':'',kind:'step'}))];
 rows.forEach(r=>{const own=r.steps.length;let cur=-1,s=null;
  for(let i=0;i<own;i++){const h=r.inhouse[i];s=h?null:step(r,i);if(h?(HOUSE[r.job+'|'+okey(r.part,r.steps[i],r.cyc)]||0)>0:(s.st==='입고'||s.st==='완료'))continue;cur=i;break}
  if(only){const h=cur>=0&&r.inhouse[cur];D.all.push({jo:r.jo,part:r.part,done:cur<0,
   started:cur!==0||(h?false:!!s.st)||r.steps.some((c,i)=>i>cur&&!r.inhouse[i]&&!!step(r,i).st),n:own,cur:cur+1,name:cur<0?'':pname(r.steps[cur]),st:cur<0?'':h?'사내작업 차례':s.st==='출고'?`업체에 나가 있음${s.vendor?' ('+s.vendor+')':''}`:s.st||'미발주'})}
  if(cur<0){D.done++;return}   /* 마지막 공정까지 끝난 부품은 보이지 않는다 */
  const c=r.steps[cur],h=r.inhouse[cur],k=r.job+'|'+r.part,m=META[k]||{},ns=sizes(m.spec);let lane=Math.max(1,Math.min(maxN,Math.ceil((cur+1)/own*maxN))),state,stateText,where=`공정 ${cur+1}/${own} ${pname(c)}`;
  if(!cur&&(h||!s.st)){lane=0;state='wait';stateText='아직 시작 전 (첫 공정 미발주)';where='대기 → '+where}
  else if(h){state='house';stateText='사내작업 차례'}
  else if(!s.st){state='wait';stateText='미발주 (앞 공정까지 끝남)'}
  else{state='order';stateText=s.st}
  D.parts.push({job:r.job,part:r.part,name:r.name,qty:num(r.qty)||1,lane,state,stateText,where,proc:c,vendor:h?'사내':s.vendor,defect:DEF[[r.job,r.part||'',r.cyc].join('|')]||0,
   spec:m.spec||'',shape:m.shape||'',round:isRound(m.shape),dim:ns.length>=2?ns.slice(0,3):null,img:IMG[k]||'',pdf:dw[k]||'',geo:GEO[k]||null})});
 D.jobs=jobList(D.parts,model);return D}

/* ── X-ray 금형 보기 (v494) — 금형 하나의 PartList 부품 전부와 지금 상태 ──
 *  state: wait 시작 전 · wip 진행 중 · done 완료.  제작품 = 공정이 모두 끝나면 완료(공정이 없는 부품은 원재료가 들어오면 완료)
 *  구매품 = 발주한 것이 모두 입고되면 완료.  go = 이어서 할 화면 */
async function buyState(job,CAT){
 const Q=x=>`select=line_id,part_no,vendor_name,order_qty,status${x}&job_no=eq.${enc(job)}&category=eq.${enc(CAT)}&order=line_id`;
 const [ls,cy]=await Promise.all([all('order_lines',Q(',cycle_no')).catch(()=>all('order_lines',Q(''))),cycles([job],CAT)]);
 return pn=>{const k=job+'|'+String(pn||'').trim(),c=cy.no[k]||1,a=ls.filter(l=>String(l.part_no||'').trim()===String(pn||'').trim()&&(num(l.cycle_no)||1)===c&&['발주','입고','입고확정'].includes(String(l.status||'')));
  if(cy.ended[k])return {st:'in',t:'입고 끝'};if(!a.length)return {st:'',t:'미발주'};
  const o=a.filter(l=>l.status==='발주');return o.length?{st:'order',t:`발주 — 입고 기다림${o[0].vendor_name?' ('+o[0].vendor_name+')':''}`}:{st:'in',t:a.every(l=>l.status==='입고확정')?'입고확정':'입고'}}}
async function loadMold(job){
 job=String(job);
 const [mt,pu,mac,mb,pb]=await Promise.all([byJobs('partlist_materials','job_no,part_no,part_name,process_code,material,shape,spec,qty,row_no',[job],'&order=row_no'),
  byJobs('partlist_purchases','job_no,part_no,part_name,type,spec,qty,row_no',[job],'&order=row_no'),loadMac(job),buyState(job,'원재료'),buyState(job,'구매품')]);
 const M=new Map();mac.all.forEach(x=>M.set(x.jo+'|'+x.part,x));
 const parts=[];
 mt.forEach(r=>{if(!r.part_no)return;const b=mb(r.part_no),x=M.get(joNum(r.process_code)+'|'+r.part_no);let state,text,go='사내외가공',amt=.12;   /* amt = 진행 중인 부품을 얼마나 진하게 칠할지 (0~1) */
  if(x?x.done:b.st==='in'){state='done';text=x?`공정 ${x.n}개 모두 끝남`:'원재료 '+b.t+' (등록된 공정 없음)'}
  else if(x&&x.started){state='wip';amt=.3+.6*(x.cur-1)/x.n;text=`공정 ${x.cur}/${x.n} ${x.name} — ${x.st}`}
  else if(b.st){state='wip';text='원재료 '+b.t+(b.st==='in'?' · 가공 시작 전':'');if(b.st==='order')go='원재료'}
  else{state='wait';text='원재료 미발주';go='원재료'}
  parts.push({id:'m'+r.row_no,kind:'제작품',part:String(r.part_no),name:r.part_name||'',mat:r.material||'',spec:r.spec||'',shape:r.shape||'',qty:num(r.qty)||1,state,amt,text,go:PAGE[go]})});
 pu.forEach(r=>{if(!r.part_no)return;const b=pb(r.part_no);
  parts.push({id:'p'+r.row_no,kind:'구매품',part:String(r.part_no),name:r.part_name||'',mat:r.type||'',spec:r.spec||'',shape:'',qty:num(r.qty)||1,state:b.st==='in'?'done':b.st?'wip':'wait',amt:.12,text:b.t,go:PAGE['구매품']})});
 return {job,parts}}

window.PARTS3D={PAGE,async mold(job){if(MESDB.ready)await MESDB.ready;if(!MESDB.online)throw new Error('DB에 연결되지 않았습니다');return loadMold(job)},
 async load(kind){if(MESDB.ready)await MESDB.ready;if(!MESDB.online)throw new Error('DB에 연결되지 않았습니다');return kind==='사내외가공'?loadMac():loadBuy(kind)}};
})();
