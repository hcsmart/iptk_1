"""촬영용 예시 PART LIST 엑셀 두 개를 만든다: python3 mkxl.py → sample/ (정상 표 · 금형번호 칸이 빠진 표)"""
import openpyxl,os
rows=[("B11A","다이 플레이트","SKD11","320*250",30,1,""),("B12A","다이 인서트","SKD11","80*60",25,4,"TD 코팅"),("B17A","버튼 다이","SKH51","Ø20*30",20,6,""),("C21A","펀치 플레이트","S45C","320*250",25,1,""),("C25A","피어싱 펀치","SKH51","Ø12*70",12,6,""),("C41A","스트리퍼","SKD11","300*230",20,1,""),("D11A","상형 홀더","SS400","400*300",40,1,""),("D12A","하형 홀더","SS400","400*300",45,1,""),("E51A","리프터 블록","S45C","60*40",35,4,""),("E57A","스토퍼","S45C","35*80",20,4,""),("F11A","가이드 포스트 홀더","S45C","90*90",30,4,""),("G21A","트랜스퍼 핑거 블록","A6061","120*60",25,8,"TRF")]
os.makedirs("sample",exist_ok=True)
def mk(name,shift):
    wb=openpyxl.Workbook();ws=wb.active;ws.title="원자재"
    ws.append(["PART LIST (원자재) — HC Smart 예시"])
    hd=["금형번호","품명","재질","규격","두께","수량","비고"]
    ws.append(hd[1:] if shift else hd)
    for r in rows: ws.append(list(r[1:]) if shift else list(r))
    wb.save("sample/"+name)
mk("PARTLIST_원자재_예시.xlsx",False); mk("PARTLIST_품번칸없음_예시.xlsx",True)
