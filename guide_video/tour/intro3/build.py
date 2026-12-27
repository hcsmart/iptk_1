"""새 인트로 (1280×720, 모델 없음): 기존 금형 영상에서 아나운서·옛 글자를 잘라내고 새 대본(AI 는 발전하는데 업무도 스마트하게)을 입힘 — 나레이션은 script.json, 끝 화면 글자는 아래 CARD 를 고치면 된다"""
import json,subprocess,os
from PIL import Image,ImageDraw,ImageFont,ImageFilter
D=os.path.dirname(os.path.abspath(__file__))+'/';SRC='/home/user/youtubeshot/인트로/인트로_역동_A4_1920.mp4';MUSIC=D+'../dm/htdemucs/intro44/no_vocals.wav'
N=json.load(open(D+'narr.json',encoding='utf-8'))
START={'i1':0.6,'i2':4.9,'i3':11.0,'i4':18.2,'i5':23.7}          # 나레이션 시작(초)
FULL=False
CUT=23.2;XF=0.8;TOTAL=31.6                              # 금형 영상 끝 · 끝 화면으로 넘어가는 시간 · 전체 길이
CHAIN=(9.2,18.1,'수주  ›  설계  ›  구매  ›  가공  ›  조립  ›  원가','금형 한 벌의 모든 과정이 하나로 이어집니다')   # 아나운서 자리에 걸려 잘린 글자를 다시 적음
CARD=('HC Smart','금형제작 MES','이제 업무도 스마트하게')
F=lambda s,b=True:ImageFont.truetype('/usr/share/fonts/truetype/nanum/NanumGothic%s.ttf'%('Bold' if b else ''),s)
W,H=1280,720
# 끝 화면
im=Image.new('RGB',(W,H),(4,8,16));g=Image.new('L',(W,H),0);ImageDraw.Draw(g).ellipse([W/2-520,H/2-330,W/2+520,H/2+250],fill=150);g=g.filter(ImageFilter.GaussianBlur(120))
im=Image.composite(Image.new('RGB',(W,H),(28,52,92)),im,g);d=ImageDraw.Draw(im)
def ctr(t,f,y,fill):
    w=d.textlength(t,font=f);d.text(((W-w)/2,y),t,font=f,fill=fill)
ctr(CARD[0],ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',118),200,(92,200,255))
ctr(CARD[1],F(50),372,(255,255,255));d.line([(W/2-190,452),(W/2+190,452)],fill=(214,170,90),width=2);ctr(CARD[2],F(24,False),472,(214,190,140))
im.save(D+'card.png')
ins=['-i',SRC,'-loop','1','-t',str(TOTAL),'-i',D+'card.png','-loop','1','-t',str(TOTAL),'-i',D+'card.png','-i',MUSIC]
for k in N:ins+=['-i',D+k+'.wav']
ts=lambda t:'%d:%02d:%05.2f'%(t//3600,t%3600//60,t%60)
open(D+'sub.ass','w',encoding='utf-8').write("""[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: S,NanumGothic,30,&H00FFFFFF,&H00FFFFFF,&H00000000,&HA0000000,1,0,0,0,100,100,0,0,1,2.5,1,2,40,40,46,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""+'\n'.join('Dialogue: 0,%s,%s,S,,0,0,0,,%s'%(ts(START[k]),ts(min(START[k]+N[k]['dur']+.3,CUT if k!='i5' else TOTAL)),N[k]['text']) for k in N if k!='i5')+'\n')
if FULL:   # 전체 화면 그대로 + 아래 자막 띠(옛 회사 이름)를 검게 덮고 새 자막
    head="[0:v]scale=1280:720,fps=30,trim=0:%g,setpts=PTS-STARTPTS,drawbox=x=0:y=636:w=1280:h=84:color=black:t=fill,ass=%ssub.ass[mv];"%(CUT+XF,D)
else:
    head="[0:v]crop=1248:702:640:0,scale=1280:720,fps=30,trim=0:%g,setpts=PTS-STARTPTS,ass=%ssub.ass[mv];"%(CUT+XF,D)
fc=head+("[1:v]fps=30,format=yuv420p,trim=0:%g,setpts=PTS-STARTPTS[k];[mv]format=yuv420p[mv2];[mv2][k]xfade=transition=fade:duration=%g:offset=%g,fade=in:st=0:d=0.6,fade=out:st=%g:d=0.8[v];"%(TOTAL-CUT,XF,CUT,TOTAL-.8))
mix=['[3:a]volume=0.55,apad[bg]'];names=['[bg]']
for i,k in enumerate(N):mix.append('[%d:a]aresample=44100,adelay=%d:all=1[n%d]'%(4+i,int(START[k]*1000),i));names.append('[n%d]'%i)
fc+=';'.join(mix)+';'+''.join(names)+'amix=inputs=%d:duration=first:normalize=0,atrim=0:%g,afade=out:st=%g:d=1.2[a]'%(len(names),TOTAL,TOTAL-1.2)
subprocess.run(['ffmpeg','-v','error','-y']+ins+['-filter_complex',fc,'-map','[v]','-map','[a]','-t',str(TOTAL),'-c:v','libx264','-preset','medium','-crf','19','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-ar','44100','-movflags','+faststart',D+'인트로.mp4'],check=True)
print('인트로 완성',D+'인트로.mp4')
