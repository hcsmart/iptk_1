/* mes_mold3d.js — v494  X-ray 금형 보기: 부품을 금형 안 어디에 놓을지 정한다 (계산만, DB·화면은 다루지 않는다)
 *  MOLD3D.layout(parts) → {items:[{p, shp, y, pos:[[x,z]…], grp, lay}], h, w, d}
 *   shp : {w,h,d} 상자 · {r,h} 원기둥 · {coil:[반지름,높이]} 스프링 · {w,h,d,win:[[x,z,w,d,원형]…]} 창이 뚫린 판
 *   grp : L 하형 · S 스트리퍼 · U 상형 · X 자리를 모르는 부품(금형 앞 바닥)      lay : 분해할 때의 층
 *  ⚠ 조립도를 읽는 것이 아니다. 층은 품번 앞 3자리(부품 종류 코드)로, 크기는 PartList 규격으로, 좌우 자리는 고르게 벌려 놓은 어림이다. */
(function(root){
const CAP=24;   /* 한 부품을 많아야 이만큼만 그린다 (수량 표시는 그대로) */
const ROLE={};const set=(r,s)=>s.split(' ').forEach(c=>ROLE[c]=r);
set('ushoe','C22');set('lshoe','C25');set('hold','C23 C27');set('back','C51');set('sub','C52 C53 C54');set('block','C26');
set('die','B16 B18 B31 B32 B33 B34 B35 B38 B42 C24');set('insert','B17');
set('punch','B11 B12 B13 B14 B15 B19 B20 B21 B22 B23 B24 B25 B26 B27 B28 B29');
set('strip','C41 C42 C46 C55 C57 E51 E52');set('guide','C31 C32 C33 C34 C43 C44 C45 C56 C61 E12');
set('post','D32 D35 D36 D37 D38');set('gpin','D31 D33 D39');set('bush','D34');set('bar','D57 D58 D59');
set('pin','D41 D42 D43 D52 D53 D54 D55 D56 T18');set('hang','D51 E31 E32 E55');set('spring','T12 T13 T14 T15 T19 T20 T28 T29');
set('lower','D81 D82 D91 E13 E21 E33 E53 E54 E56 E57 E61 E62 E63 E92 E93 E94 E95');
const code=p=>{const m=/^\s*([A-Za-z]\d{2})/.exec(p);return m?m[1].toUpperCase():''};
const RND=/[Øø\u00d8φΦ⌀￠¢]/,cl=(v,a,b)=>Math.min(b,Math.max(a,v));
/* 규격 → 크기. 「#」이 붙은 치수는 소재 치수, 안 붙은 하나는 다듬질 높이 → 그 치수를 높이로 본다. 없으면 첫 치수가 높이 */
function size(p){
 const t=String(p.spec||'').split(/[*xX×]/).map(s=>({raw:s,n:parseFloat((/\d+(\.\d+)?/.exec(s)||[])[0])})).filter(o=>o.n>0);
 if(p.kind==='구매품'){const n=(String(p.spec||'').match(/\d+(\.\d+)?/g)||[]).map(Number).filter(v=>v>0);return {r:cl((n[0]||16)/2,2,40),h:cl(n[1]||40,6,260),guess:!n.length}}
 if(!t.length)return {w:40,h:40,d:40,guess:true};
 if(t.length===1)return {w:cl(t[0].n,4,2000),h:cl(t[0].n,4,400),d:cl(t[0].n,4,2000),guess:true};
 if(RND.test(p.spec)||(/환봉|원형|봉/.test(p.shape)&&t.length===2))return {r:t[0].n/2,h:t[1].n};
 const fin=t.filter(o=>!/#/.test(o.raw));let hi=fin.length===1?t.indexOf(fin[0]):0;
 if(t.length===2){const o=t[1-hi].n;return {w:o,h:t[hi].n,d:o}}
 const r=t.slice(0,3).map(o=>o.n);if(hi>2)hi=0;
 /* 블록(C26)인데 # 표시가 없으면 가운데 크기가 높이 — 예: 두께 40 × 높이 100 × 길이 500 받침 막대 (넓은 판은 제외) */
 if(code(p.part)==='C26'&&fin.length!==1){const q=[...r].sort((x,y)=>x-y);if(q[1]<=q[0]*5)hi=r.indexOf(q[1])}
 const h=r.splice(hi,1)[0];return {w:r[0],h,d:r[1]}}
const FW=s=>s.r?s.r*2:s.w,FD=s=>s.r?s.r*2:s.d,area=s=>FW(s)*FD(s);
const lie=s=>s.r||s.w>=s.d?s:{...s,w:s.d,d:s.w};                                  /* 긴 쪽을 가로로 */
const flat=s=>{if(s.r)return s;const a=[s.w,s.h,s.d].sort((x,y)=>x-y);return {...s,w:a[2],h:a[0],d:a[1]}};   /* 판: 가장 얇은 쪽이 높이 */
/* 줄 맞춰 채우기: 겹치지 않게 놓고 가운데로 모은다. 안 들어가면 간격을 줄인다 (ok=false → 겹칠 수 있음) */
function pack(list,W,D,gap){
 const u=[];list.forEach(o=>{for(let i=0;i<Math.min(CAP,o.p.qty);i++)u.push({o,w:FW(o.s)+gap,d:FD(o.s)+gap})});
 u.sort((a,b)=>b.d-a.d||b.w-a.w);
 /* 줄 너비를 바꿔 가며 가장 덜 넘치는 배치를 고른다 */
 let best=null;for(const lim of[W,W*1.3,W*1.7,W*2.4]){const rows=[];let r=null;u.forEach(x=>{if(!r||r.w+x.w>lim&&r.a.length){r={a:[],w:0,d:0};rows.push(r)}r.a.push(x);r.w+=x.w;r.d=Math.max(r.d,x.d)});
  const w=Math.max(0,...rows.map(q=>q.w)),d=rows.reduce((a,q)=>a+q.d,0),over=Math.max(w/W,d/D);if(!best||over<best.over-.01)best={rows,w,d,over};if(over<=1)break}
 const kx=Math.min(1,W/best.w)||1,kz=Math.min(1,D/best.d)||1,ex=best.w<W?Math.min(1.5,W/best.w):1,ez=best.d<D?Math.min(1.5,D/best.d):1;let z=-best.d/2;
 list.forEach(o=>o.pos=[]);
 best.rows.forEach(r=>{let x=-r.w/2;r.a.forEach(q=>{q.o.pos.push([(x+q.w/2)*kx*ex,(z+r.d/2)*kz*ez]);x+=q.w});z+=r.d});
 return best.over<=1.001}
/* 네 귀퉁이부터, 4개가 넘으면 둘레를 따라 고르게 */
function ring(n,x,z){n=Math.min(CAP,n);if(n===1)return [[-x,-z]];if(n===2)return [[-x,-z],[x,z]];if(n<=4)return [[-x,-z],[x,-z],[-x,z],[x,z]].slice(0,n);
 const a=[],per=4*(x+z);for(let i=0;i<n;i++){let t=i/n*per;if(t<2*x)a.push([-x+t,-z]);else if((t-=2*x)<2*z)a.push([x,-z+t]);else if((t-=2*z)<2*x)a.push([x-t,z]);else a.push([-x,z-(t-2*x)])}return a}
function grid(n,x,z){n=Math.min(CAP,n);if(n===1)return [[0,z*.8]];const c=Math.max(2,Math.ceil(n/2)),a=[];for(let i=0;i<n;i++)a.push([-x+2*x*(i%c)/(c-1),i<c?-z:z]);return a}
function layout(parts){
 const by={},items=[],X=[];const R=k=>by[k]||[];
 parts.forEach(p=>{let r=ROLE[code(p.part)]||'x',s=size(p);const plate=/shoe|hold$|back|sub/.test(r);s=plate?flat(s):lie(s);(by[r]=by[r]||[]).push({p,s})});
 const big=a=>a.reduce((m,o)=>!m||area(o.s)>area(m.s)?o:m,null);
 /* 바닥 넓이 기준: 상·하 홀더. 없으면 가장 큰 판 */
 const ref=big([...R('lshoe'),...R('ushoe')])||big([...R('hold'),...R('die'),...R('strip'),...R('block')]);
 const W=cl(ref?FW(ref.s):600,160,4000),D=cl(ref?FD(ref.s):400,120,3000);
 const core=big([...R('die'),...R('strip'),...R('hold')]);
 const cw=cl(core?FW(core.s):W*.8,W*.45,W*.92),cd=cl(core?FD(core.s):D*.7,D*.4,D*.86);
 const put=(o,y,pos,grp,lay,shp)=>items.push({p:o.p,shp:shp||o.s,y,pos,grp,lay});
 const tall=a=>Math.max(0,...a.map(o=>o.s.h));
 /* 블록(C26): 이름에 U 가 있거나 두 번째 넓은 판이면 위쪽. 다리는 높이가 같은 것끼리 묶어 키 큰 쪽을 아래, 다음을 위(위 판이 있을 때) */
 const isPl=o=>!o.s.r&&area(o.s)>=W*D*.55&&o.s.h<=Math.min(FW(o.s),FD(o.s))*.4,up=o=>/-\s*U\b|UPPER|상형|상부/i.test(o.p.name);
 const bp=R('block').filter(isPl),legs=R('block').filter(o=>!isPl(o));
 const topPl=bp.filter(up),lowPl=bp.filter(o=>!up(o));if(!topPl.length&&lowPl.length>1)topPl.push(lowPl.pop());
 const topLeg=legs.filter(up),rest=legs.filter(o=>!up(o)),hs={};rest.forEach(o=>{const k=Math.round(o.s.h/4);(hs[k]=hs[k]||[]).push(o)});
 const near=Object.values(hs).sort((a,b)=>tall(b)-tall(a)),lowLeg=[],small=[];
 near.forEach(g=>{const h=tall(g);if(h<60&&near.length>1)small.push(...g);else if(!lowLeg.length||Math.abs(tall(lowLeg)-h)<5)lowLeg.push(...g);else if(topPl.length&&(!topLeg.length||Math.abs(tall(topLeg)-h)<5))topLeg.push(...g);else small.push(...g)});
 const legPos=a=>{const ok=pack(a,W*.94,D*.94,20);return ok};
 let y=0;
 const stack=(a,grp,lay,maxW,maxD)=>{if(!a.length)return;pack(a,maxW,maxD,4);a.forEach(o=>put(o,y,o.pos,grp,lay));y+=tall(a)};
 if(lowPl.length)lowPl.forEach(o=>{put(o,y,[[0,0]],'L',0);y+=o.s.h});
 if(lowLeg.length){legPos(lowLeg);lowLeg.forEach(o=>put(o,y,o.pos,'L',1));y+=tall(lowLeg)}
 stack(R('lshoe'),'L',2,W,D);const shoeTop=y;
 const plateLike=o=>o&&!o.s.r&&area(o.s)>=cw*cd*.6;
 R('sub').filter(plateLike).sort((a,b)=>area(b.s)-area(a.s)).forEach(o=>{put(o,y,[[0,0]],'L',3);y+=o.s.h});   /* 큰 보조판은 다이 밑에 한 장씩 쌓는다 */
 const dieY=y,dieH=Math.max(tall(R('die')),R('die').length?0:tall(R('insert')));
 /* 다이: 넓은 판이 있으면 가운데에 두고 나머지(다이편·작은 다이)는 그 안에 끼운다 */
 const dBig=R('die').filter(plateLike),dOne=dBig.length===1?dBig[0]:null,din=[...R('die').filter(o=>dBig.length>1?!dBig.includes(o):o!==dOne),...R('insert')];
 if(dBig.length>1){const n=dBig.reduce((a,o)=>a+Math.min(CAP,o.p.qty),0);if(dBig.reduce((a,o)=>a+(FD(o.s)+6)*o.p.qty,0)<=W&&n*FW(dBig[0].s)>W)dBig.forEach(o=>o.s={...o.s,w:o.s.d,d:o.s.w});pack(dBig,W*.98,D*.96,6);dBig.forEach(o=>put(o,dieY,o.pos,'L',4))}   /* 큰 다이가 여럿이면 나란히 */
 const dOk=din.length?pack(din,(dOne?FW(dOne.s):cw)*.9,(dOne?FD(dOne.s):cd)*.86,6):true;
 const win=a=>a.flatMap(o=>o.pos.map(([x,z])=>[x,z,FW(o.s)+1,FD(o.s)+1,!!o.s.r]));
 const cut=(o,a,ok)=>ok&&a.length?{...o.s,win:win(a)}:o.s;
 if(dOne)put(dOne,dieY,[[0,0]],'L',4,cut(dOne,din,dOk));
 din.forEach(o=>put(o,dBig.length?dieY+Math.max(1,dieH-o.s.h+1):dieY,o.pos,'L',dBig.length?5:4));
 y=dieY+(dieH||20);const dieTop=y;
 /* 스트리퍼·패드 → 펀치(펀치고정판에 매달림) */
 const st=R('strip'),c41=st.filter(o=>code(o.p.part)==='C41'),sm=c41.length>1&&area(c41.reduce((a,o)=>area(o.s)<area(a.s)?o:a).s)>cw*cd*.12?null:big(st),sOne=plateLike(sm)?sm:null,so=st.filter(o=>o!==sOne),pu=R('punch'),strY=dieTop+3,strH=tall(st);
 const pOk=pu.length?pack(pu,cw*.86,cd*.82,8):true;
 if(sOne)put(sOne,strY,[[0,0]],'S',7,cut(sOne,pu,pOk));if(so.length){pack(so,cw*.95,cd*.9,8);so.forEach(o=>put(o,strY+(sOne?1:0),o.pos,'S',sOne?8:7))}
 const holdY=strY+Math.max(st.length?strH+38:0,...pu.map(o=>o.s.h),30);
 pu.forEach(o=>put(o,holdY-o.s.h,o.pos,'U',10));
 y=holdY;stack(R('hold'),'U',11,cw*1.05,cd*1.05);stack(R('back'),'U',12,cw*1.05,cd*1.05);
 const ushY=y;stack(R('ushoe'),'U',13,W,D);
 if(topLeg.length){legPos(topLeg);topLeg.forEach(o=>put(o,y,o.pos,'U',14));y+=tall(topLeg)}
 topPl.forEach(o=>{put(o,y,[[0,0]],'U',15);y+=o.s.h});
 /* 구매품과 작은 부품 — 같은 종류가 여럿이면 자리를 조금씩 어긋나게 */
 const edge=(f,g)=>[(W/2)*f,(D/2)*g],sh=i=>1-(i%4)*.13;
 R('post').forEach((o,i)=>{const[x,z]=edge(.89*sh(i),.86);put({p:o.p},shoeTop,ring(o.p.qty,x,z),'L',6,{r:cl(o.s.r||16,8,40),h:ushY-shoeTop})});
 R('bar').forEach((o,i)=>{const[x,z]=edge(.62-.16*Math.floor(i/2),.84);if(i%2)put(o,ushY-Math.min(o.s.h,(ushY-shoeTop)/2),ring(o.p.qty,x,z),'U',12);else put(o,shoeTop,ring(o.p.qty,x,z),'L',4)});
 R('gpin').forEach((o,i)=>put(o,holdY-Math.min(o.s.h,holdY-shoeTop-4),ring(o.p.qty,cw/2*.93*sh(i),cd/2*.86),'U',10,{...o.s,h:Math.min(o.s.h,holdY-shoeTop-4)}));
 R('bush').forEach((o,i)=>put(o,i%2?dieY:strY-1,ring(o.p.qty,cw/2*.93*sh(i>>1),cd/2*.86),i%2?'L':'S',i%2?5:8));
 R('spring').forEach((o,i)=>{const gap=Math.max(20,holdY-(strY+strH));put(o,strY+strH,grid(o.p.qty,cw/2*(.62-.1*(i%3)),cd/2*.74),'S',9,{coil:[cl(o.s.r||10,4,26),cl(gap,14,120)]})});
 R('pin').forEach((o,i)=>put(o,dieY,grid(o.p.qty,cw/2*(.76-.07*(i%6)),cd/2*(.9-.06*(i%3))),'L',5,{r:cl(o.s.r||6,2,20),h:cl(o.s.h,8,(dieH||20)+8)}));
 R('hang').forEach((o,i)=>{const h=Math.min(o.s.h,holdY-dieY);put(o,holdY-h,ring(o.p.qty,cw/2*(.8-.12*(i%4)),cd/2*.66),'U',10,{...o.s,h})});
 const low=[...R('lower'),...small,...R('sub').filter(o=>!plateLike(o)),...R('guide')];
 low.forEach((o,i)=>{const s=o.s,g=R('guide').includes(o),y0=g?dieY:shoeTop,[x,z]=[Math.max(0,W/2-FW(s)/2-6),Math.max(0,D/2-FD(s)/2-6)],k=(i%5)*.17;put(o,y0,ring(o.p.qty,x*(1-k*.4),z*(1-k)),'L',5)});
 /* 자리를 모르는 부품 — 금형 앞 바닥에 한 줄씩 */
 let xx=-W/2,zz=D/2+Math.max(140,D*.35),row=0;R('x').forEach(o=>{const n=Math.min(8,o.p.qty),ps=[];for(let i=0;i<n;i++){if(xx+FW(o.s)>W/2&&xx>-W/2){xx=-W/2;zz+=row+20;row=0}ps.push([xx+FW(o.s)/2,zz+FD(o.s)/2]);xx+=FW(o.s)+18;row=Math.max(row,FD(o.s))}xx+=20;put(o,0,ps,'X',0)});
 return {items,h:y,w:Math.max(W,...lowPl.map(o=>FW(o.s))),d:Math.max(D,...lowPl.map(o=>FD(o.s))),unknown:R('x').length,guess:parts.filter(p=>size(p).guess).length}}
root.MOLD3D={layout,size,code,ROLE};
})(typeof window==='undefined'?globalThis:window);
