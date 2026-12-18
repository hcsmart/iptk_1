// 시뮬레이션 공통: 로그인 후 화면을 iframe 으로 열어 조작한다
const {chromium}=require('playwright');
// 로그인 정보는 파일에 적지 않는다 (저장소가 공개) — 실행할 때 환경변수로 준다: SIM_ID=아이디 SIM_PW=비밀번호 node sim/01_sale_order.js
const ID=process.env.SIM_ID,PW=process.env.SIM_PW,PORT=process.env.SIM_PORT||'8765';
if(!ID||!PW){console.error('SIM_ID / SIM_PW 환경변수가 필요합니다.');process.exit(1)}
// 시험 제번은 반드시 ZZ 로 시작 (운영 자료와 섞이지 않게)
exports.JOBB=process.env.SIM_JOB||'ZZ26SIM001';if(!/^ZZ/.test(exports.JOBB)){console.error('시험 제번은 ZZ 로 시작해야 합니다.');process.exit(1)}
exports.JOB=exports.JOBB+'A';
exports.start=async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1500,height:850},timezoneId:'Asia/Seoul'});const pg=await ctx.newPage();
 const log={errs:[],dlg:[],wr:[],bad:[]};
 pg.on('pageerror',e=>log.errs.push(String(e).slice(0,200)));
 pg.on('dialog',d=>{log.dlg.push(d.type()+': '+d.message().replace(/\s+/g,' ').slice(0,160));if(d.type()==='prompt')d.accept(exports.promptAns||'');else d.accept()});
 ctx.on('response',async r=>{const u=r.url();if(!/supabase\.co/.test(u))return;const m=r.request().method();
  if(r.status()>=400&&!/error_log/.test(u)){let t='';try{t=(await r.text()).slice(0,200)}catch(e){};log.bad.push(r.status()+' '+m+' '+u.split('.co/')[1].slice(0,110)+' :: '+t)}
  else if(!['GET','OPTIONS','HEAD'].includes(m)&&!/page_state|auth\/v1|fn_alert|my_permissions|login_email/.test(u))log.wr.push(m+' '+u.split('.co/')[1].split('?')[0])});
 await pg.goto('http://localhost:'+PORT+'/index.html');await pg.waitForSelector('#lgEmail');await pg.fill('#lgEmail',ID);await pg.fill('#lgPw',PW);await pg.keyboard.press('Enter');await pg.waitForTimeout(5000);
 const open=async(f,wait=5000)=>{await pg.evaluate(f=>{const o=document.getElementById('tst');if(o)o.remove();const i=document.createElement('iframe');i.src=f;i.id='tst';i.name='tst';i.style.cssText='position:fixed;left:0;top:0;width:1450px;height:820px;z-index:99999;background:#fff';document.body.appendChild(i)},f);await pg.waitForTimeout(wait);return pg.frame({name:'tst'})};
 const msg=p=>p.evaluate(()=>(document.getElementById('message')||{}).textContent||'');
 const done=async()=>{console.log('— 쓰기요청:',Object.entries(log.wr.reduce((a,x)=>(a[x]=(a[x]||0)+1,a),{})).map(([k,v])=>k+'×'+v).join(', ')||'없음');
  console.log('— 확인창:',log.dlg.length?log.dlg:'없음');console.log('— 서버오류:',log.bad.length?log.bad:'없음');console.log('— 화면오류:',log.errs.length?log.errs:'없음');await b.close()};
 return {pg,open,msg,log,done,wait:ms=>pg.waitForTimeout(ms)};
};
