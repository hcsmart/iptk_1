/* 본영상 장면별 마우스 동작. at(0~1) = 나레이션 길이의 그 비율 시점까지 기다림. 한 장면만 고쳐서 node rec.js <id> 로 다시 찍는다 */
const TOPS=['영업관리','설계관리','생산구매관리','조립관리','원가관리','기준정보','도면변환','보고서','사용메뉴얼'];
module.exports={
m01:{run:async h=>{await h.at(.2);for(const n of TOPS){await h.top(n);await h.sl(520)}
  await h.at(.62);await h.mv(640,170,600);await h.at(.72);await h.mv(1205,28,600);await h.at(.84);await h.mv(930,28,700)}},
m02:{run:async h=>{await h.at(.1);await h.open('영업관리','수주등록');await h.at(.34);await h.el('input',0);await h.at(.5);await h.el('input',1);
  await h.at(.62);await h.open('영업관리','수주현황');await h.at(.82);await h.el('tbody tr',0,.5,.5);await h.el('tbody tr',2,.72,.5,1200)}},
m03:{run:async h=>{await h.at(.02);await h.open('영업관리','수주진척현황');await h.at(.25);await h.fr(.08,.3);await h.fr(.92,.3,2600);
  await h.at(.5);await h.fr(.2,.27,600);await h.at(.6);await h.fr(.3,.36,700);await h.at(.74);await h.open('영업관리','제번종합현황');await h.at(.88);await h.fr(.3,.35)}},
m04:{run:async h=>{await h.at(.02);await h.open('영업관리','제작계획등록');await h.at(.22);await h.fr(.1,.44);await h.fr(.55,.44,1800);
  await h.at(.42);await h.fr(.04,.5,500);await h.fr(.04,.56,1500);await h.at(.68);await h.open('영업관리','제작진행현황');await h.at(.86);await h.fr(.5,.35);await h.fr(.75,.42,1000)}},
m05:{run:async h=>{await h.at(.12);await h.top('영업관리');await h.sl(400);await h.item('설계외주발주');await h.at(.42);await h.item('SET외주발주');
  await h.at(.58);await h.item('설계외주입고');await h.sl(350);await h.item('설계외주현황');await h.sl(200);await h.cl();await h.mv(640,330,600);await h.at(.9);await h.fr(.5,.2)}},
m06:{run:async h=>{await h.at(.06);await h.open('설계관리','설계실적등록');await h.at(.25);await h.fr(.15,.2);await h.at(.33);await h.fr(.65,.33,900);
  await h.at(.42);await h.open('설계관리','PartList 등록(원재료)');await h.sl(600);await h.el('.mescb',0,.5,.5,500);await h.sl(1500);await h.go({job:h.JOB});await h.at(.62);await h.fr(.4,.3);await h.fr(.7,.5,1500);
  await h.at(.86);await h.top('설계관리');await h.sl(300);await h.item('PartList 등록(구매품)')}},
m07:{run:async h=>{await h.at(.05);await h.open('생산구매관리','원재료 발주');await h.at(.2);await h.txt(h.JOB);await h.cl();await h.at(.32);await h.fr(.6,.2);await h.fr(.8,.4,1500);
  await h.at(.48);await h.fr(.93,.075,700);await h.at(.62);await h.open('생산구매관리','구매품 발주');await h.sl(700);await h.txt(h.JOB);await h.cl();
  await h.at(.82);await h.open('생산구매관리','원재료 발주입고현황');await h.at(.93);await h.fr(.5,.4)}},
m08:{run:async h=>{await h.at(.02);await h.open('생산구매관리','사내외가공 발주');await h.sl(700);try{await h.txt(h.JOB);await h.cl()}catch(e){await h.go({job:h.JOB})}
  await h.at(.3);await h.fr(.45,.35);await h.fr(.9,.35,2200);await h.at(.5);await h.fr(.5,.5,800);await h.at(.72);await h.open('생산구매관리','외주가공 진척현황');await h.at(.86);await h.fr(.15,.5);await h.fr(.6,.5,1500)}},
m09:{run:async h=>{await h.at(.04);await h.open('조립관리','조립실적등록');await h.at(.3);await h.fr(.12,.2);await h.at(.42);await h.fr(.7,.25,800);
  await h.at(.56);await h.open('조립관리','검사실적등록');await h.at(.8);await h.fr(.7,.25,800)}},
m10:{run:async h=>{await h.at(.06);await h.open('원가관리','금형원가내역');await h.sl(500);await h.el('.mescb',0,.5,.5,500);await h.go({job:h.JOB});await h.at(.24);await h.fr(.2,.35);await h.fr(.9,.35,2200);
  await h.at(.44);await h.open('원가관리','원가 KPI');await h.at(.56);await h.fr(.1,.14);await h.fr(.8,.14,2200);await h.at(.7);await h.fr(.3,.5,700);
  await h.at(.8);await h.open('원가관리','매입현황');await h.at(.92);await h.fr(.5,.4)}},
m11:{run:async h=>{await h.at(.04);await h.top('기준정보');await h.at(.14);for(const n of ['사용자정보','설비등록','작업단가']){try{await h.item(n);await h.sl(380)}catch(e){}}
  await h.at(.5);await h.item('업체관리');await h.sl(150);await h.cl();await h.mv(640,420,500);await h.at(.7);await h.fr(.3,.72);await h.fr(.3,.9,1200);
  await h.at(.8);await h.open('기준정보','가공공정관리')}},
m12:{run:async h=>{await h.at(.04);await h.open('도면변환','도면변환');await h.at(.24);await h.el('button',1,.5,.5);await h.at(.4);await h.fr(.5,.3);await h.at(.56);await h.fr(.4,.43);await h.fr(.86,.43,1800);await h.at(.85);await h.fr(.5,.43,800)}},
m13:{run:async h=>{await h.at(.08);await h.open('보고서','월간보고서');await h.at(.24);await h.fr(.5,.3);await h.at(.36);await h.open('보고서','통합 이력 검색');await h.at(.5);await h.fr(.3,.3);await h.fr(.8,.5,1500);
  await h.at(.76);await h.el('#cf input[data-k="proc"]',0);await h.cl();await h.type('열처리',260);await h.at(.95);await h.fr(.6,.4)}},
m14:{K:4,pre:async h=>{await h.p.evaluate(()=>MES_GO('3D 공장 보기'));await new Promise(r=>setTimeout(r,12000));await h.p.evaluate(()=>document.getElementById('tabCloseAll').click())},
 run:async h=>{await h.at(.02);await h.open('보고서','3D 공장 보기');await h.at(.34);await h.fr(.3,.42);await h.fr(.6,.42,1500);
  await h.at(.5);const f=await h.frame();const pk=await f.evaluate(()=>{const q=(window.FACTORY&&FACTORY.picks||[]).find(q=>q.job&&!q.ghost);return q?[q.x,q.y]:null});
  if(pk){const b=(await h.T.cur()).box;await h.mv(b.x+pk[0],b.y+pk[1],800);await h.cl()}await h.at(.76);await h.el('#lk button',0);await h.sl(500);await h.el('#bXr',0)}},
m15:{run:async h=>{await h.at(.03);await h.open('사용메뉴얼','사용메뉴얼');await h.at(.2);await h.fr(.15,.3);await h.fr(.15,.6,1400);await h.at(.42);await h.open('사용메뉴얼','수정요청게시판');await h.at(.6);await h.fr(.75,.35);
  await h.at(.76);await h.open('사용메뉴얼','조직도');await h.at(.9);await h.fr(.6,.5)}},
m16:{run:async h=>{await h.at(.1);await h.mv(88,28,800);await h.cl();await h.mv(640,380,900)}}
};
