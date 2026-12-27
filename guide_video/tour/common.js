/* 소개 영상 촬영 도구 — DB 는 읽기만 하고, 화면에 나오는 업체·고객·사람 이름과 제번·금액은 임시 값으로 바꿔 보여 준다 (저장소·DB 는 그대로) */
const {chromium}=require('playwright');
const sleep=exports.sleep=ms=>new Promise(r=>setTimeout(r,ms));
const W=1280,H=720;exports.W=W;exports.H=H;
const AB='ABCDEFGHIJKLMNOPQRSTUVWXYZ';const code=i=>i<26?AB[i]:AB[Math.floor(i/26)-1]+AB[i%26];
const KIND=[['열처리','열처리'],['정밀','정밀'],['테크','테크'],['ENG','ENG'],['디자인','디자인'],['특수강','특수강'],['정공','정공'],['기계','기계'],['금속','금속'],['레이저','레이저'],['산업','산업'],['기공','기공'],['물산','상사'],['통운','물류'],['로지스','물류']];
const A={V:new Map(),C:new Map(),P:new Map(),I:new Map(),J:new Map()},R=new Map();   /* 진짜→임시, R = 임시→진짜 */
const KEEP=new Set(['일평기연','사내','','-','가전','자동차','hcsmart','iptk']);
const ITEMS=['도어 브래킷(TRF)','시트 레일(TRF)','커버 플레이트(TRF)','힌지 보강판(TRF)','센터 필러(TRF)','루프 레일(TRF)','범퍼 스테이(TRF)','쿼터 패널(TRF)','플로어 멤버(TRF)','대시 로어(TRF)'];
const put=(m,real,fake)=>{m.set(real,fake);R.set(fake,real);return fake};
const al={V:n=>A.V.get(n)||put(A.V,n,'협력'+code(A.V.size)+((KIND.find(k=>n.includes(k[0]))||[0,'산업'])[1])),
 C:n=>A.C.get(n)||put(A.C,n,'고객사'+code(A.C.size)),P:n=>A.P.get(n)||put(A.P,n,'담당'+code(A.P.size)),
 I:n=>A.I.get(n)||put(A.I,n,ITEMS[A.I.size%ITEMS.length]+(A.I.size>=ITEMS.length?' '+(A.I.size/ITEMS.length|0):'')),
 J:s=>A.J.get(s)||put(A.J,s,'26MD'+AB[A.J.size%26]+String(101+A.J.size))};
const KV=/^(vendor_name|vendor|maker|maker_name|supplier|partner_vendor_name|design_vendor_name|mass_production_vendor_name|design_vendor|tryout_vendor|assembly_vendor|machining_vendor|mass_vendor|complete_vendor)$/,KC=/^(customer_name|customer)$/,
 KP=/(^|_)(manager|worker|owner|designer|inspector|requester|writer|author)(_name)?$|_by$|^(user_name|customer_contact|next_owner|ceo_name|charge_name|person)$/,KB=/^(phone|email|mobile_phone|contact_phone|address|auth_email|login_email|to_addr|biz_no|fax|tel)$/,KI=/^(item_name|product_name|model|model_name)$/,KM=/(price|amount|cost|amt)$/;
const JOB=/\b(\d{2}[A-Z]{3}\d{3})(?=[A-Z]?\b)/g;
const learn=(o,url)=>{if(Array.isArray(o))return o.forEach(x=>learn(x,url));if(!o||typeof o!=='object')return;const usr=/\/users\b/.test(url),itm=/\/(sale_orders|sales_plans|jobs|job_pool|job_progress_view|sale_order_status_rows|sales_plan_status_rows|status_board_rows|status_board_pool)\b/.test(url);
 for(const k of Object.keys(o)){const v=o[k];if(typeof v==='string'){const s=v.trim();if(s==='hcsmart'&&KP.test(k)){o[k]='관리자';continue}if(KEEP.has(s)||s.length>24)continue;
   if(KB.test(k))o[k]='';else if(KV.test(k)&&!/[,\/]/.test(s))al.V(s);else if(KC.test(k))al.C(s);else if(KP.test(k)||(usr&&k==='name')){if(!/^\d/.test(s))al.P(s)}else if(itm&&KI.test(k))al.I(s)}
  else if(typeof v==='number'){if(KM.test(k)&&v>=100)o[k]=Math.round(v*1.27/100)*100}else learn(v,url)}};
const esc=s=>JSON.stringify(s).slice(1,-1);
const swap=t=>{const all=[];for(const m of [A.V,A.C,A.P,A.I])for(const [r,f] of m)all.push([r,f]);all.sort((a,b)=>b[0].length-a[0].length);
 for(const [r,f] of all){const er=esc(r),ef=esc(f);if(r.length>=3)t=t.split(er).join(ef);else t=t.split('"'+er+'"').join('"'+ef+'"')}
 return t.split('일평기연').join('HC Smart').split('"SEMI+단발"').join('"TRANSFER"').replace(JOB,(m,s)=>al.J(s))};
const back=t=>{const all=[...R].sort((a,b)=>b[0].length-a[0].length);for(const [f,r] of all){t=t.split(encodeURIComponent(f)).join(encodeURIComponent(r));if(t.includes(f))t=t.split(f).join(r)}return t};
exports.alias=A;exports.swapText=swap;
exports.open=async(opt={})=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const ctx=await b.newContext({viewport:{width:W,height:H},timezoneId:'Asia/Seoul',locale:'ko-KR'});
 await ctx.route(/supabase\.co\/(rest|storage)\/v1\//,async r=>{const q=r.request(),m=q.method(),u=q.url();
  if(/\/storage\/v1\/object\/sign\//.test(u))return r.continue();
  const read=m==='GET'||(m==='POST'&&/\/rpc\/(login|get_|list_|search|fn_get|my_)/i.test(u));
  if(read&&/\/rest\/v1\//.test(u)&&!/\/rpc\/login/i.test(u)){try{const u2=back(u),pd=q.postData();const res=await r.fetch({url:u2,postData:pd?back(pd):undefined});const ct=res.headers()['content-type']||'';
    if(/json/.test(ct)){let j=await res.json();learn(j,u2);return r.fulfill({response:res,body:swap(JSON.stringify(j))})}return r.fulfill({response:res})}catch(e){return r.continue()}}
  if(read||m==='HEAD'||m==='OPTIONS')return r.continue();return r.abort()});
 await ctx.addInitScript(()=>{   /* 회사 이름·로고를 HC Smart 로 */
  const fixT=n=>{const v=n.nodeValue;if(v&&/IPTK|일평기연/.test(v))n.nodeValue=v.replace(/IPTK MES/g,'HC Smart MES').replace(/IPTK/g,'HC Smart').replace(/일평기연/g,'HC Smart')};
  const walk=r=>{if(!r)return;if(r.nodeType===3)return fixT(r);const w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode())fixT(n);
   (r.querySelectorAll?r.querySelectorAll('img.logo,img[src*="iptk_logo"]'):[]).forEach(i=>{const s=document.createElement('span');s.textContent='HC Smart';s.style.cssText='font:800 19px/1 Arial,sans-serif;color:#5cc8ff;letter-spacing:.3px;white-space:nowrap';i.replaceWith(s)})};
  const start=()=>{walk(document.documentElement);try{document.title=document.title.replace(/IPTK/g,'HC Smart')}catch(_){}
   new MutationObserver(ms=>{for(const m of ms){if(m.type==='characterData')fixT(m.target);else m.addedNodes.forEach(walk)}}).observe(document.documentElement,{childList:true,subtree:true,characterData:true})};
  if(document.documentElement)start();else addEventListener('DOMContentLoaded',start)});
 await ctx.addInitScript(()=>{const pos=e=>{let x=e.clientX,y=e.clientY,w=window;try{while(w!==w.top){const r=w.frameElement.getBoundingClientRect();x+=r.left;y+=r.top;w=w.parent}}catch(_){}return [x,y,w]};
  const cur=d=>{let c=d.getElementById('__cur');if(!c&&d.documentElement){c=d.createElement('div');c.id='__cur';c.style.cssText='position:fixed;z-index:2147483647;pointer-events:none;left:0;top:0;width:0;height:0';
    c.innerHTML='<div id="__rip" style="position:absolute;left:-20px;top:-20px;width:40px;height:40px;border-radius:50%;background:rgba(255,196,0,.6);opacity:0"></div><svg width="26" height="26" viewBox="0 0 24 24" style="position:absolute;left:-3px;top:-2px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))"><path d="M4 2l15 9.5-6.6 1.3 3.9 7.4-2.7 1.4-3.9-7.5L4 19z" fill="#fff" stroke="#111" stroke-width="1.4"/></svg>';d.documentElement.appendChild(c)}return c};
  addEventListener('mousemove',e=>{const [x,y,w]=pos(e);const c=cur(w.document);if(c)c.style.transform=`translate(${x}px,${y}px)`},true);
  addEventListener('mousedown',e=>{const [x,y,w]=pos(e);const c=cur(w.document);if(!c)return;const r=w.document.getElementById('__rip');r.style.transition='none';r.style.opacity='1';setTimeout(()=>{r.style.transition='opacity .45s';r.style.opacity='0'},130)},true)});
 const p=await ctx.newPage();p.on('dialog',d=>d.dismiss().catch(()=>{}));p.on('pageerror',e=>console.log('pageerror',e.message.slice(0,160)));
 await p.goto('http://localhost:8765/index.html');await p.waitForSelector('#lgEmail',{timeout:30000});
 if(opt.beforeLogin)await opt.beforeLogin(p);
 await p.fill('#lgEmail',process.env.MES_USER);await p.fill('#lgPw',process.env.MES_PW);await p.click('#lgBtn');
 await p.waitForFunction(()=>!!(window.MES_AUTH&&window.MES_AUTH.token),null,{timeout:30000});await sleep(2500);
 /* 이름 목록을 먼저 익힌다 (업체·사용자·수주) — 화면에는 안 나옴 */
 if(!opt.nowarm){for(const n of ['수주현황','제작진행현황','업체관리','사용자정보']){await p.evaluate(n=>MES_GO(n),n);await sleep(4000)}
  await p.evaluate(()=>document.getElementById('tabCloseAll').click());await sleep(800)}
 return {b,ctx,p}};
/* 화면 도우미 */
exports.tools=(p,K=1)=>{const T={mx:640,my:420};const sl=ms=>sleep(ms*K);
 T.mv=async(x,y,ms=700)=>{const tot=ms*K,n=Math.max(2,Math.round(ms/40)),x0=T.mx,y0=T.my,t0=Date.now();for(let i=1;i<=n;i++){const t=i/n,e=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;await p.mouse.move(x0+(x-x0)*e,y0+(y-y0)*e);const w=t0+tot*i/n-Date.now();if(w>0)await sleep(w)}T.mx=x;T.my=y};
 T.cl=async()=>{await p.mouse.down();await sleep(70);await p.mouse.up()};
 T.topPos=n=>p.evaluate(n=>{const e=[...document.querySelectorAll('.top-menu > *')].find(x=>(x.firstChild&&x.firstChild.textContent||'').trim()===n||x.textContent.trim().startsWith(n));if(!e)return null;const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+28]},n);
 T.menuPos=n=>p.evaluate(n=>{const c=[...document.querySelectorAll('.top-menu .mega *')].filter(x=>x.children.length===0&&x.getBoundingClientRect().width>0);const e=c.filter(x=>x.textContent.trim()===n).pop()||c.filter(x=>x.textContent.trim().endsWith(n)).pop();if(!e)return null;const b=e.getBoundingClientRect();return [b.left+Math.min(b.width/2,60),b.top+b.height/2]},n);
 T.frame=()=>{const fs=p.frames().filter(f=>f!==p.mainFrame()&&!f.parentFrame().parentFrame());return fs};
 /* 지금 보이는 화면(탭)의 iframe — 다른 탭의 iframe 도 남아 있으므로 화면 한 점에 실제로 보이는 것을 고른다 */
 T.cur=async()=>{for(const [x,y] of [[24,640],[640,560],[1250,640]]){try{const hd=await p.evaluateHandle(([x,y])=>{const e=document.elementFromPoint(x,y);return e&&e.tagName==='IFRAME'?e:null},[x,y]);const el=hd.asElement();if(!el)continue;const f=await el.contentFrame(),box=await el.boundingBox();if(f&&box)return {f,box}}catch(e){}}return null};
 T.waitCur=async(ms=9000)=>{const t=Date.now();while(Date.now()-t<ms){const c=await T.cur();if(c){try{if(await c.f.evaluate(()=>document.readyState==='complete'))return c}catch(e){}}await sleep(250)}return null};
 T.sl=sl;return T};
