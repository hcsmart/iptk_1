/* 본영상(자세히) 장면별 마우스 동작. at(0~1) = 나레이션 길이의 그 비율 시점까지 기다림. 한 장면만 고쳐서 TOUR_DIR=det node rec.js <id> 로 다시 찍는다.
   저장 단추는 누르지 않는다 (촬영 때는 저장 요청이 모두 막혀 있다). q(…) = 그 동작이 안 되면 건너뜀 */
const TOPS=['영업관리','설계관리','생산구매관리','조립관리','원가관리','기준정보','도면변환','보고서','사용메뉴얼'];
const XL='PARTLIST_원자재_예시.xlsx',BAD='PARTLIST_품번칸없음_예시.xlsx',PDFS=['B17A_BUTTON_DIE_A3.pdf','B21A_PUNCH_NOTCHING_A3.pdf','B38A_DRAWING_DIE_A3.pdf','C22A_UPPER_DIE_A3.pdf'];
const job=async(h,ms=3000)=>{await h.go({job:h.JOB});await h.sl(ms)};
/* 엑셀 읽기 부품을 미리 불러 둔다 (처음 한 번은 늦게 뜬다) */
const warmXl=async h=>{await h.p.evaluate(()=>MES_GO('PartList 등록(원재료)'));await h.T.waitCur(15000);await h.sl(2500);await h.go({job:h.JOB});await h.sl(3000);await h.drop([XL]);await h.sl(6000);await h.esc();await h.sl(500);await h.p.evaluate(()=>document.getElementById('tabCloseAll').click());await h.sl(600)};
module.exports={
d01:{run:async h=>{await h.at(.2);for(const n of TOPS){await h.top(n);await h.sl(520)}
  await h.at(.62);await h.mv(640,170,600);await h.at(.72);await h.mv(1205,28,600);await h.at(.84);await h.mv(930,28,700)}},
d02:{run:async h=>{await h.at(.03);await h.open('영업관리','수주등록');await h.at(.22);await h.q(async()=>{await h.el('#base_job',0);await h.cl();await h.type('26HCA001',110)});
  await h.at(.34);await h.q(async()=>{await h.el('#proc_cnt',0);await h.cl();await h.key('Control+a');await h.type('3');await h.key('Tab')});await h.at(.44);await h.q(()=>h.el('#job_preview',0));
  await h.at(.58);await h.q(()=>h.el('#order_date',0));await h.q(()=>h.el('#dlvp',0,.5,.5,900));await h.at(.72);await h.q(()=>h.el('#quo_price',0));await h.q(()=>h.el('#order_price',0,.5,.5,600));
  await h.at(.8);await h.q(()=>h.elt('button','저장'));await h.at(.9);await h.q(()=>h.elt('button','엑셀양식'));await h.q(()=>h.elt('button','엑셀등록',0,600))}},
d03:{run:async h=>{await h.at(.02);await h.open('영업관리','수주현황');await h.at(.2);await h.el('tbody tr',0,.3,.5);await h.el('tbody tr',2,.3,.5,900);
  await h.at(.36);await h.el('tbody tr',1,.3,.5,500);await h.dc();await h.at(.5);await h.q(()=>h.el('#dQMask td',1,.5,.5,700));await h.at(.62);await h.q(()=>h.el('#dQMask td',12,.5,.5,900));await h.q(()=>h.el('#dQMask td',16,.5,.5,900));
  await h.at(.86);await h.q(()=>h.elt('#dQMask button','수정'))}},
d04:{run:async h=>{await h.at(.02);await h.open('영업관리','수주진척현황');await h.at(.22);await h.fr(.08,.42);await h.fr(.92,.42,3200);
  await h.at(.56);await h.q(async()=>{await h.elt('button.pill','영업');await h.elt('button.pill','설계',0,500);await h.elt('button.pill','구매',0,500);await h.elt('button.pill','전체',0,500)});
  await h.at(.8);await h.q(async()=>{await h.el('.chead',0,.2,.5);await h.cl()});await h.at(.92);await h.fr(.5,.6,900)}},
d05:{run:async h=>{await h.at(.02);await h.open('영업관리','제번종합현황');await h.at(.3);await h.fr(.3,.4);await h.fr(.7,.5,1500);
  await h.at(.48);await h.q(async()=>{await h.elt('button','보드',1);await h.cl()});await h.at(.62);await h.q(async()=>{await h.elt('button','리스트');await h.cl()});await h.at(.78);await h.fr(.5,.5,900);
  await h.at(.88);await h.q(async()=>{await h.elt('button','대시보드');await h.cl()})}},
d06:{run:async h=>{await h.at(.01);await h.open('영업관리','제작계획등록');await h.sl(900);await h.q(async()=>{const f=await h.frame();await f.evaluate(j=>loadJob(j),h.JOB)});await h.sl(1500);await h.at(.14);await h.fr(.2,.2);await h.fr(.7,.26,1600);
  await h.at(.26);await h.q(()=>h.elt('th,td','접수'));await h.q(()=>h.elt('th,td','완료',0,2600));
  await h.at(.5);await h.q(()=>h.elt('th,td','요구일정'));await h.q(()=>h.elt('th,td','목표일정',0,900));await h.q(()=>h.elt('th,td','완료일정',0,900));
  await h.at(.74);await h.q(async()=>{const f=await h.frame();const r=await f.evaluate(()=>{const tr=[...document.querySelectorAll('tr')].find(t=>t.textContent.includes('목표일정'));const e=tr&&tr.querySelectorAll('input')[2];if(!e)return null;const q=e.getBoundingClientRect();return [q.left+q.width/2,q.top+q.height/2]});
    if(r){const b=(await h.T.cur()).box;await h.mv(b.x+r[0],b.y+r[1],700);await h.wheel(-100,3,700);await h.sl(600);await h.wheel(100,1,700)}})}},
d07:{run:async h=>{await h.at(.02);await h.open('영업관리','제작진행현황');await h.at(.18);await h.el('tbody tr td:nth-child(4)',0);await h.at(.3);await h.fr(.55,.36,900);await h.fr(.8,.36,1500);
  await h.at(.56);await h.el('tbody tr td:nth-child(2)',1,.5,.5,600);await h.dc();await h.at(.7);await h.q(()=>h.el('#mask table',1,.5,.6,900));
  await h.at(.82);await h.esc();await h.q(async()=>{await h.elt('#mask button','닫기');await h.cl()});await h.q(async()=>{await h.elt('button','출력');await h.cl()})}},
d08:{run:async h=>{await h.at(.02);await h.open('영업관리','설계외주발주');await h.at(.2);await h.q(async()=>{await h.el('table tbody tr',0,.4,.5);await h.cl()});await h.at(.3);await h.q(()=>h.el('table',1,.5,.5,900));
  await h.at(.42);await h.q(async()=>{await h.el('#fOdate',0);await h.el('#fQuote',0,.5,.5,900);await h.elt('button','발주등록',0,900)});
  await h.at(.6);await h.open('영업관리','설계외주입고');await h.at(.76);await h.q(async()=>{await h.el('#fRate',0);await h.elt('button','입고처리',0,900)});
  await h.at(.88);await h.top('영업관리');await h.sl(350);await h.q(()=>h.item('SET외주발주'))}},
d09:{run:async h=>{await h.at(.03);await h.open('설계관리','설계실적등록');await h.sl(400);await job(h,1500);await h.at(.24);await h.q(()=>h.el('table tbody tr',0,.4,.5));
  await h.at(.36);await h.q(async()=>{await h.elt('td','미등록');await h.rc()});await h.at(.56);await h.q(async()=>{await h.el('#hxPop input[type=date]',0);await h.el('#hxPop input[placeholder*="90"]',0,.5,.5,900);await h.cl();await h.type('120',200);await h.key('Tab')});
  await h.at(.78);await h.q(()=>h.elt('#hxPop *','설계비',0,700,1.6,.5));await h.at(.9);await h.q(()=>h.elt('#hxPop button','닫기'))}},
d10:{run:async h=>{await h.at(.02);await h.open('설계관리','PartList 등록(원재료)');await h.sl(400);await job(h,1500);await h.at(.26);await h.q(()=>h.elt('th','금형번호'));await h.q(()=>h.elt('th','수량',0,2400));
  await h.at(.55);await h.q(()=>h.elt('button','수정',0,600));await h.at(.66);await h.q(async()=>{await h.elt('button','수동등록');await h.cl()});await h.at(.82);await h.q(()=>h.el('#mMask input',0,.5,.5));await h.q(()=>h.el('#mMask input',1,.5,.5,900))}},
d11:{pre:warmXl,run:async h=>{await h.p.evaluate(()=>MES_GO('PartList 등록(원재료)'));await h.T.waitCur(15000);await h.sl(1500);await job(h,1500);
  await h.mv(1240,690,300);await h.at(.12);await h.chip('📗 '+XL);await h.fr(.5,.5,2200);await h.at(.3);await h.chip(null);await h.drop([XL]);await h.sl(400);await h.mv(h.T.mx+2,h.T.my+2,100);
  await h.at(.42);await h.q(()=>h.el('#xMask textarea',0,.4,.5));await h.at(.55);await h.q(()=>h.elt('#xMask span','제목행'));await h.at(.72);await h.q(()=>h.elt('#xMask span','신규',0,700));
  await h.at(.88);await h.q(()=>h.elt('#xMask button','리스트에 추가'))}},
d12:{pre:warmXl,run:async h=>{await h.p.evaluate(()=>MES_GO('PartList 등록(원재료)'));await h.T.waitCur(15000);await h.sl(1500);await job(h,1500);
  await h.mv(1240,690,300);await h.at(.1);await h.chip('📗 '+BAD);await h.fr(.5,.5,2200);await h.at(.32);await h.chip(null);await h.drop([BAD]);await h.sl(400);await h.mv(h.T.mx+2,h.T.my+2,100);
  await h.at(.5);await h.q(()=>h.el('#xMask textarea',0,.3,.5));await h.at(.62);await h.q(()=>h.elt('#xMask *','칸이 밀린',0,800,.3,.5));await h.at(.85);await h.q(()=>h.elt('#xMask button','리스트에 추가'))}},
d13:{run:async h=>{await h.p.evaluate(()=>MES_GO('PartList 등록(원재료)'));await h.T.waitCur(15000);await h.sl(1500);await job(h,1500);
  await h.mv(1240,690,300);await h.at(.06);await h.chip('📄 도면 PDF 4개');await h.fr(.5,.5,2000);await h.at(.2);await h.chip(null);await h.drop(PDFS);await h.sl(400);await h.mv(h.T.mx+2,h.T.my+2,100);
  await h.ws('#dwgPop td');await h.at(.42);await h.q(()=>h.elt('#dwgPop td','B17A_',0,700,.4,.5));await h.q(()=>h.elt('#dwgPop td','B38A_',0,1200,.4,.5));await h.at(.56);await h.q(()=>h.elt('#dwgPop td','연결',0,700));
  await h.at(.7);await h.q(()=>h.elt('#dwgPop td','C22A_',0,800,.4,.5));await h.at(.84);await h.q(()=>h.elt('#dwgPop td','취소 도면',0,800,.4,.5))}},
d14:{run:async h=>{await h.at(.02);await h.open('설계관리','PartList 등록(구매품)');await h.sl(400);await job(h,1200);await h.at(.24);await h.q(async()=>{await h.elt('button','엑셀불러오기');await h.cl()});
  await h.at(.4);await h.q(()=>h.elt('#xMask button,button','엑셀파일 선택'));await h.at(.56);await h.esc();await h.q(async()=>{await h.elt('button','취소');await h.cl()});await h.open('설계관리','PartList 현황');await h.sl(700);await h.q(async()=>{await h.elt('button','조회',0,500);await h.cl()});
  await h.at(.8);await h.q(()=>h.elt('th','발주구분'));await h.at(.92);await h.fr(.5,.5,800)}},
d15:{run:async h=>{await h.at(.02);await h.open('생산구매관리','원재료 발주');await h.sl(400);await job(h,1500);await h.at(.24);await h.fr(.5,.3);await h.fr(.7,.6,1600);
  await h.at(.42);await h.q(async()=>{await h.elt('td','B38A');await h.rc()});await h.at(.58);await h.q(()=>h.el('#oxPop table',0,.5,.6,700));await h.at(.7);await h.q(async()=>{await h.elt('#oxPop button','입고 처리');await h.elt('#oxPop button','추가 발주',0,900)});
  await h.at(.84);await h.q(async()=>{await h.elt('#oxPop button','닫기');await h.cl()});await h.q(async()=>{await h.el('tbody input[type=checkbox]',3);await h.cl();await h.el('tbody input[type=checkbox]',4,.5,.5,400);await h.cl()})}},
d16:{run:async h=>{await h.at(.02);await h.open('생산구매관리','원재료 발주입고현황');await h.at(.2);await h.fr(.3,.4);await h.fr(.8,.5,1800);
  await h.at(.4);await h.q(async()=>{await h.el('tbody tr td:nth-child(5)',3);await h.rc()});await h.at(.56);await h.q(async()=>{await h.el('#sxPop input[placeholder*="45,000"]',0);await h.cl();await h.type('45000',130)});
  await h.at(.68);await h.q(async()=>{await h.el('#sxPop input[placeholder="예: 5"]',0);await h.cl();await h.type('5',150);await h.key('Tab')});await h.at(.78);await h.q(()=>h.el('#sxPop input[placeholder*="42,750"]',0,.5,.5,700));
  await h.at(.9);await h.q(()=>h.elt('#sxPop button','닫기'))}},
d17:{run:async h=>{await h.at(.02);await h.open('생산구매관리','구매품 발주');await h.sl(400);await job(h,1500);await h.at(.2);await h.q(async()=>{await h.el('tbody tr td input[type=checkbox]',2);await h.cl();await h.el('tbody tr td input[type=checkbox]',3,.5,.5,450);await h.cl()});
  await h.at(.36);await h.q(async()=>{await h.el('tbody tr td:nth-child(3)',3,.5,.5,500);await h.rc()});await h.at(.52);await h.q(()=>h.el('#oxPop table',0,.4,.6,800));
  await h.at(.72);await h.q(()=>h.elt('#oxPop button','발주서',0,900));await h.at(.9);await h.q(()=>h.elt('#oxPop button','닫기'))}},
d18:{run:async h=>{await h.at(.02);await h.open('생산구매관리','사내외가공 발주');await h.sl(1500);await h.go({job:h.JOB});await h.ws('#routeTable tbody tr td.route',9000);await h.at(.3);await h.q(()=>h.el('#routeTable tbody tr',0,.2,.5));await h.at(.38);await h.q(()=>h.el('#routeTable tbody tr',0,.75,.5,1800));
  await h.at(.52);await h.q(()=>h.el('#routeTable td.s-next',0));await h.at(.63);await h.q(()=>h.el('#routeTable td.s-out',0));await h.at(.75);await h.q(()=>h.el('#routeTable tbody tr:nth-child(1) td:nth-child(8)',0));
  await h.at(.86);await h.q(()=>h.el('#routeTable td.s-house',0))}},
d19:{pre:async h=>{await h.p.evaluate(()=>MES_GO('사내외가공 발주'));await h.T.waitCur(15000);await h.sl(2500);await h.go({job:h.JOB});await h.ws('#routeTable tbody tr td.route',15000);await h.sl(800)},run:async h=>{
  await h.at(.03);await h.q(async()=>{await h.el('#routeTable tbody tr:nth-child(3) td:nth-child(9)',0);await h.sl(500);await h.rc()});await h.at(.3);await h.q(()=>h.el('#ctxPop',0,.3,.3,800));
  await h.at(.56);await h.q(async()=>{await h.el('#ctxPop input',0,.5,.5,700);await h.el('#ctxPop input[type=date]',0,.5,.5,800)});await h.at(.72);await h.q(()=>h.elt('#ctxPop button','입고 처리'));
  await h.at(.86);await h.q(()=>h.elt('#ctxPop button','발주서',0,800))}},
d20:{pre:async h=>{await h.p.evaluate(()=>MES_GO('사내외가공 발주'));await h.T.waitCur(15000);await h.sl(2500);await h.go({job:h.JOB});await h.ws('#routeTable tbody tr td.route',15000);await h.sl(800)},run:async h=>{
  await h.at(.03);await h.q(async()=>{await h.el('#routeTable tbody tr:nth-child(3) td:nth-child(8)',0);await h.sl(500);await h.rc()});await h.at(.3);await h.q(async()=>{await h.el('#ctxPop input[type=date]',0);await h.el('#ctxPop select',0,.5,.5,800)});
  await h.at(.46);await h.q(async()=>{await h.el('#ctxPop input[placeholder*="240"]',0);await h.cl();await h.type('240',200);await h.key('Tab')});await h.at(.62);await h.q(()=>h.elt('#ctxPop *','가공비',0,700,1.8,.5));
  await h.at(.78);await h.q(()=>h.elt('#ctxPop button','가공완료 등록'))}},
d21:{run:async h=>{await h.at(.02);await h.open('생산구매관리','외주가공발주현황');await h.at(.18);await h.fr(.3,.4);await h.fr(.8,.5,1600);await h.at(.34);await h.q(async()=>{await h.el('tbody tr td:nth-child(5)',2);await h.rc()});
  await h.at(.46);await h.esc();await h.open('생산구매관리','외주가공 진척현황');await h.at(.62);await h.q(async()=>{await h.elt('button','업체 보드');await h.cl()});await h.at(.74);await h.fr(.15,.5);await h.fr(.8,.55,2200);
  await h.at(.92);await h.q(()=>h.el('#bLate',0))}},
d22:{run:async h=>{await h.at(.02);await h.open('조립관리','조립실적등록');await h.sl(400);await job(h,1200);await h.at(.22);await h.q(()=>h.el('table tbody tr',0,.4,.5));
  await h.at(.32);await h.q(async()=>{await h.elt('td','미등록');await h.rc()});await h.at(.48);await h.q(async()=>{await h.el('#hxPop input[type=date]',0);await h.el('#hxPop input[placeholder*="90"]',0,.5,.5,900);await h.cl();await h.type('90',200);await h.key('Tab')});
  await h.at(.66);await h.q(()=>h.elt('#hxPop *','조립비',0,700,1.6,.5));await h.at(.78);await h.esc();await h.open('조립관리','검사실적등록');await h.sl(300);await job(h,800);await h.at(.94);await h.q(()=>h.elt('td','미등록'))}},
d23:{run:async h=>{await h.at(.02);await h.open('원가관리','금형원가내역');await h.sl(400);await job(h,1500);await h.at(.16);await h.q(()=>h.el('#grid tbody tr',2,.1,.5));await h.q(()=>h.el('#grid tbody tr',2,.9,.5,2600));
  await h.at(.42);await h.q(()=>h.el('#grid tbody tr',3,.6,.5,700));await h.at(.56);await h.fr(.5,.6,500);await h.wheel(700,4,500);await h.at(.72);await h.fr(.3,.75,900);
  await h.at(.84);await h.q(async()=>{await h.el('#tab2',0);await h.cl()});await h.at(.93);await h.fr(.5,.5,700)}},
d24:{run:async h=>{await h.at(.02);await h.open('원가관리','원가 KPI');await h.at(.14);await h.fr(.1,.14);await h.fr(.8,.14,2000);await h.at(.28);await h.fr(.3,.5,800);
  await h.at(.38);await h.open('원가관리','업체별 가공비 합계');await h.sl(300);await h.q(async()=>{await h.elt('button','올해');await h.cl();await h.elt('button','조회',0,500);await h.cl()});await h.at(.58);await h.q(async()=>{await h.el('tbody tr',0,.3,.5);await h.cl()});
  await h.at(.74);await h.fr(.5,.75,800);await h.at(.8);await h.open('원가관리','매입현황');await h.sl(500);await h.q(async()=>{await h.elt('button','조회',0,400);await h.cl()});await h.at(.95);await h.fr(.5,.45)}},
d25:{run:async h=>{await h.at(.04);await h.top('기준정보');await h.at(.12);for(const n of ['사용자정보','설비등록']){await h.q(async()=>{await h.item(n);await h.sl(380)})}
  await h.at(.36);await h.item('업체관리');await h.sl(150);await h.cl();await h.mv(640,420,500);await h.at(.52);await h.fr(.3,.72);await h.fr(.3,.9,1200);
  await h.at(.68);await h.open('기준정보','작업단가');await h.at(.84);await h.q(()=>h.el('tbody tr',1,.5,.5));await h.q(()=>h.el('tbody tr',5,.6,.5,1200))}},
d26:{run:async h=>{await h.at(.03);await h.open('도면변환','도면변환');await h.at(.2);await h.q(()=>h.elt('button','DXF 올리기'));await h.at(.36);await h.fr(.5,.3);await h.at(.46);await h.q(()=>h.el('tbody tr',0,.5,.5,800));
  await h.at(.56);await h.q(async()=>{await h.elt('button','PDF zip');await h.cl()});await h.at(.68);await h.q(()=>h.elt('#pzPop button','원재료'));await h.at(.76);await h.q(()=>h.elt('#pzPop button','구매품',0,800));await h.at(.88);await h.q(()=>h.elt('#pzPop button','zip 파일',0,800))}},
d27:{run:async h=>{await h.at(.06);await h.open('보고서','월간보고서');await h.at(.26);await h.q(()=>h.el('#month',0));await h.q(async()=>{await h.elt('button','조회',0,600);await h.cl()});await h.at(.46);await h.fr(.5,.4);await h.wheel(500,4,650);
  await h.at(.84);await h.q(()=>h.el('#btnPpt',0))}},
d28:{run:async h=>{await h.at(.03);await h.open('보고서','통합 이력 검색');await h.at(.2);await h.fr(.3,.35);await h.fr(.8,.5,1500);await h.at(.42);await h.q(()=>h.el('#d1',0));await h.q(()=>h.el('#fPart',0,.5,.5,1100));await h.q(()=>h.el('#bGo',0,.5,.5,900));
  await h.at(.72);await h.q(async()=>{await h.el('#cf input[data-k="proc"]',0);await h.cl();await h.type('열처리',260)});await h.at(.95);await h.fr(.6,.5)}},
d29:{run:async h=>{await h.at(.03);await h.open('사용메뉴얼','사용메뉴얼');await h.at(.12);await h.fr(.15,.3);await h.fr(.15,.6,1400);await h.at(.3);await h.open('사용메뉴얼','수정요청게시판');await h.at(.42);await h.q(async()=>{await h.elt('button','신규');await h.cl()});
  await h.at(.52);await h.q(()=>h.el('#title',0));await h.at(.62);await h.q(()=>h.elt('button','파일 선택',0,800));await h.at(.8);await h.open('사용메뉴얼','조직도');await h.at(.93);await h.fr(.6,.5)}},
d30:{run:async h=>{await h.at(.1);await h.mv(88,28,800);await h.cl();await h.mv(640,380,900)}}
};
