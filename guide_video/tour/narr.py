"""나레이션 녹음: python narr.py <대본.json> <결과 폴더> [장면 id …]  — 대본 = [[id, 글], …], 결과 = <폴더>/<id>.wav + narr.json(길이)"""
import json,subprocess,sys,os,wave,re
sys.path.insert(0,'/home/user/youtubeshot')
src,out=sys.argv[1],sys.argv[2].rstrip('/')+'/';only=sys.argv[3:];os.makedirs(out,exist_ok=True)
T=json.load(open(src,encoding='utf-8'))
from 나레이션_쉼표 import add_commas_sentence, boundary_commas
SAY=[('HC Smart','에이치씨 스마트'),('3D','쓰리디'),('X-ray','엑스레이'),('T/O','티오'),('PartList','파트리스트'),('MES','엠이에스'),('KPI','케이피아이'),('QR','큐알'),('PDF','피디에프'),('EXCEL','엑셀'),('DWG','디더블유지'),('SET','세트'),('PPT','피피티'),('작업단가','작업단까'),('단가 같은','단까 같은'),('보고 때 쓰기','보고 때, 쓰기')]   # 뒤 세 개 = 듣기 지적(된소리 · 띄어 읽기)
def prep(t):
    for a,b in SAY:t=t.replace(a,b)
    o=[]
    for s in re.findall(r'[^.]+\.',t):
        s=s.strip()
        try:
            for fn in (add_commas_sentence,boundary_commas):
                r=fn(s); s=r[0] if isinstance(r,tuple) else r
        except Exception as e: print('쉼표 실패',e)
        o.append(s)
    return ' '.join(o)
p=subprocess.Popen(['.supertonic_venv/bin/python','-X','utf8','supertonic_local_worker.py','--model-dir','supertonic_assets'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf-8',cwd='/home/user/youtubeshot',env=dict(os.environ,PYTHONUTF8='1'))
print(p.stdout.readline().strip()[:80])
res=json.load(open(out+'narr.json',encoding='utf-8')) if os.path.exists(out+'narr.json') else {}
for k,t in T:
    tt=prep(t)
    if (not only or k in only) and (only or res.get(k,{}).get('tts')!=tt or not os.path.exists(out+k+'.wav')):
        p.stdin.write(json.dumps({"text":tt,"voice":"F7","out":out+k+'.wav',"speed":1.0},ensure_ascii=False)+'\n');p.stdin.flush();r=p.stdout.readline().strip()
        if 'true' not in r: print(k,r)
        print('녹음',k)
    w=wave.open(out+k+'.wav');d=w.getnframes()/w.getframerate();w.close();res[k]={"text":t,"tts":tt,"dur":round(d,2)}
p.stdin.close()
res={k:res[k] for k,_ in T}
json.dump(res,open(out+'narr.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
for k in res:print(k,res[k]['dur'],res[k]['tts'][:70])
