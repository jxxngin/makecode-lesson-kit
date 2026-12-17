import sys,glob; sys.path.insert(0,sys.argv[3])
from PIL import Image, ImageDraw
fs=sorted(glob.glob(sys.argv[1]+'/s*.png')); W,H=800,450; c=2; r=(len(fs)+c-1)//c
out=Image.new('RGB',(W*c+10*(c+1),H*r+10*(r+1)),'#888')
for i,f in enumerate(fs):
    im=Image.open(f).convert('RGB').resize((W,H)); x=10+(i%c)*(W+10); y=10+(i//c)*(H+10); out.paste(im,(x,y)); ImageDraw.Draw(out).text((x+4,y+4),str(i+1),fill='blue')
out.save(sys.argv[2])
