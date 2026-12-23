# 글꼴에서 자주 쓰는 한글 2350자와 기호만 뽑아 작게 만든다
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
# KS X 1001 hangul 2350 + ascii + punctuation
ks=[]
for hi in range(0xB0,0xC9):
    for lo in range(0xA1,0xFF):
        try: ks.append(bytes([hi,lo]).decode('euc-kr'))
        except Exception: pass
hang=[c for c in ks if '가'<=c<='힣']
print(len(hang))
extra='…·—–“”‘’•→←↑↓×÷±≤≥°©㈜№「」『』〈〉《》【】○●◎△▲▽▼□■◇◆☆★✓✔※ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣ①②③④⑤⑥⑦⑧⑨⑩₩'
text=''.join(chr(c) for c in range(0x20,0x7f))+''.join(chr(c) for c in range(0xa0,0x100))+extra+''.join(hang)
def rename(f,name):
    for r in list(f['name'].names):
        if r.nameID in (1,3,4,6,16,21,25): r.string=name.replace(' ','') if r.nameID in(6,25) else name
        elif r.nameID in (0,5,7,8,9,10,11,12,13,14): pass
def run(src,out,name,axis=None,layout=('kern','ccmp','calt','tnum','locl')):
    f=TTFont(src)
    if axis: f=instancer.instantiateVariableFont(f,axis)
    o=subset.Options(); o.flavor='woff2'; o.layout_features=list(layout); o.name_IDs=[0,1,2,3,4,5,6,13,14]; o.hinting=False; o.desubroutinize=False; o.notdef_outline=True
    s=subset.Subsetter(o); s.populate(text=text); s.subset(f); rename(f,name); f.flavor='woff2'; f.save(out)
import os
# 쓰는 법: python3 tools/subset-fonts.py PretendardVariable.woff2  (pip install fonttools brotli)
A='assets/fonts/'
run(sys.argv[1],A+'hn-guide-text.woff2','HN Guide Text',{'wght':(400,400,700)})
print(os.path.getsize(A+'hn-guide-text.woff2'))
