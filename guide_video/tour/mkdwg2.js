/* 촬영용 임의 도면(예시) PDF 를 만든다: node mkdwg.js → sample_dwg.pdf */
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();for(const [FN,NM,X] of [['B17A_BUTTON_DIE_A3','BUTTON DIE',0],['B21A_PUNCH_NOTCHING_A3','PUNCH NOTCHING',0],['B38A_DRAWING_DIE_A3','DRAWING DIE',0],['C22A_UPPER_DIE_A3','UPPER DIE',1]]){const p=await b.newPage();
 const holes=[[150,150],[790,150],[150,430],[790,430]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="16"/><circle cx="${x}" cy="${y}" r="26" stroke-dasharray="6 4" stroke-width="1"/><path d="M${x-36} ${y}H${x+36}M${x} ${y-36}V${y+36}" stroke-width=".7" stroke-dasharray="14 3 3 3"/>`).join('');
 const slots=[250,370,490,610].map(x=>`<rect x="${x}" y="240" width="80" height="100" rx="14"/><circle cx="${x+40}" cy="205" r="7"/><circle cx="${x+40}" cy="375" r="7"/>`).join('');
 const dimH=(x1,x2,y,t)=>`<path d="M${x1} ${y}H${x2}M${x1} ${y-8}V${y+8}M${x2} ${y-8}V${y+8}" stroke-width=".8"/><text x="${(x1+x2)/2}" y="${y-6}" text-anchor="middle">${t}</text>`;
 const dimV=(x,y1,y2,t)=>`<path d="M${x} ${y1}V${y2}M${x-8} ${y1}H${x+8}M${x-8} ${y2}H${x+8}" stroke-width=".8"/><text x="${x-8}" y="${(y1+y2)/2}" text-anchor="middle" transform="rotate(-90 ${x-8} ${(y1+y2)/2})">${t}</text>`;
 await p.setContent(`<html><body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1188 840" width="1188" height="840" font-family="sans-serif" font-size="15" fill="none" stroke="#111" stroke-width="1.6">
 <rect x="20" y="20" width="1148" height="800" stroke-width="2.4"/>
 <g transform="translate(40,26)"><rect x="100" y="100" width="740" height="380" stroke-width="2.2"/>${holes}${slots}
  <path d="M100 290H60M840 290H880M470 100V60M470 480V520" stroke-width=".7" stroke-dasharray="14 3 3 3"/>
  <g fill="#111" stroke="none">${dimH(100,840,60,'620')}${dimH(150,790,560,'540')}${dimV(60,100,480,'340')}${dimV(900,150,430,'240')}</g>
  <g stroke="#111">${dimH(100,840,60,'')}${dimH(150,790,560,'')}${dimV(60,100,480,'')}${dimV(900,150,430,'')}</g>
  <rect x="100" y="610" width="740" height="46" stroke-width="2.2"/><path d="M150 610V656M790 610V656M250 610V656M330 610V656M370 610V656M450 610V656M490 610V656M570 610V656M610 610V656M690 610V656" stroke-width=".8" stroke-dasharray="7 4"/>
  <g fill="#111" stroke="none"><text x="880" y="640">t = 42</text><text x="100" y="700">4 - Ø16 DRILL THRU, Ø26 C'BORE DP 18</text><text x="100" y="722">4 - POCKET 80 x 100, R14</text><text x="100" y="744">8 - M8 TAP DP 16</text></g></g>
 <g transform="translate(748,690)"><rect width="420" height="130" stroke-width="2"/><path d="M0 44H420M0 88H420M150 0V130M290 44V130" stroke-width="1"/>
  <g fill="#111" stroke="none"><text x="10" y="28" font-size="20" font-weight="bold">HC Smart</text><text x="160" y="28" font-size="17">예시 도면 (SAMPLE)</text>
  <text x="10" y="72">품명</text><text x="160" y="72">${NM}</text><text x="300" y="72">재질 SS400</text><text x="10" y="116">척도 1:2</text><text x="160" y="116">수량 1</text><text x="300" y="116">A3</text></g></g>
 ${X?'<path d="M30 30L1158 810M1158 30L30 810" stroke="#111" stroke-width="2.5"/>':''}</svg></body></html>`);
 await p.pdf({path:'sample/'+FN+'.pdf',width:'1188px',height:'840px',printBackground:true,pageRanges:'1'});await p.close()}await b.close()})();
