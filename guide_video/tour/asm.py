"""조립: python asm.py [장면 id …]  — 장면마다 seg/<id>.mp4 (화면+나레이션+자막) 를 만들고, 전부 이어 본영상.mp4 를 만든다.
   한 장면만 고쳤으면 그 id 만 주면 그 조각만 다시 만들고 이어 붙인다."""
import json,subprocess,re,os,sys
D=os.path.dirname(os.path.abspath(__file__))+'/'+os.environ.get('TOUR_DIR','main')+'/'
N=json.load(open(D+'narr.json',encoding='utf-8'));only=sys.argv[1:];os.makedirs(D+'seg',exist_ok=True)
W,H,PAD,LEAD=1280,720,0.8,0.3
ts=lambda t:'%d:%02d:%05.2f'%(t//3600,t%3600//60,t%60)
def split(t):
    out=[]
    for s in re.findall(r'[^.?!]+[.?!]?',t):
        s=s.strip()
        if not s:continue
        parts=[s]
        if len(s)>30:
            parts=[];cur=''
            for c in re.split(r'(?<=,)\s*',s):
                if cur and len(cur)+len(c)>30:parts.append(cur.strip());cur=c
                else:cur=(cur+' '+c).strip()
            if cur:parts.append(cur)
        out+=parts
    return out
HEAD='''[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: S,NanumGothic,34,&H00FFFFFF,&H00FFFFFF,&H00101010,&H96000000,1,0,0,0,100,100,0,0,3,7,0,2,40,40,34,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
'''
tot=0
for k in N:
    seg=D+'seg/%s.mp4'%k
    if (not only or k in only) or not os.path.exists(seg):
        R=json.load(open(D+'rec/%s.json'%k));a,b,M=R['start'],R['end'],R['meta'];real=b-a;dur=N[k]['dur']+PAD;sp=real/dur
        fr=[(n,t) for n,t in M if t>=a-.5]
        L=["ffconcat version 1.0"]
        for j,(n,t) in enumerate(fr):
            t2=fr[j+1][1] if j+1<len(fr) else b
            L.append("file '%sframes/%s/%s'\nduration %.4f"%(D,k,n,max(.001,(t2-max(t,a))/sp)))
        L.append("file '%sframes/%s/%s'"%(D,k,fr[-1][0]));open(D+'seg/%s.txt'%k,'w').write('\n'.join(L))
        ps=split(N[k]['text']);n=sum(len(x) for x in ps);t=LEAD;ev=[]
        for x in ps:
            d=N[k]['dur']*len(x)/n;ev.append('Dialogue: 0,%s,%s,S,,0,0,0,,%s'%(ts(t),ts(t+d-.05),x));t+=d
        open(D+'seg/%s.ass'%k,'w',encoding='utf-8').write(HEAD+'\n'.join(ev)+'\n')
        subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',D+'seg/%s.txt'%k,'-i',D+k+'.wav','-filter_complex',
          '[0:v]fps=30,scale=%d:%d:force_original_aspect_ratio=decrease,pad=%d:%d:(ow-iw)/2:(oh-ih)/2,ass=%sseg/%s.ass,format=yuv420p[v];[1:a]aresample=44100,adelay=%d:all=1,apad[a]'%(W,H,W,H,D,k,int(LEAD*1000)),
          '-map','[v]','-map','[a]','-t','%.3f'%dur,'-c:v','libx264','-preset','medium','-crf','20','-c:a','aac','-b:a','160k','-ar','44100',seg],check=True)
        print(k,'장면 %.1f초 (촬영 %.1f초, 배속 %.2f, 그림 %d장)'%(dur,real,sp,len(fr)))
    tot+=N[k]['dur']+PAD
open(D+'seg/list.txt','w').write('\n'.join("file '%sseg/%s.mp4'"%(D,k) for k in N))
subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',D+'seg/list.txt','-c','copy','-movflags','+faststart',D+'본영상.mp4'],check=True)
print('본영상 %.1f초'%tot)
