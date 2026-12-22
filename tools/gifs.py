# 찍은 프레임을 GIF로 묶는다: python -I gifs.py <pillow 경로> <프레임 폴더> <GIF 폴더>
import sys, os, json, glob
sys.path.insert(0, sys.argv[1])
from PIL import Image, ImageChops
src, dst = sys.argv[2], sys.argv[3]; os.makedirs(dst, exist_ok=True)
for d in sorted(glob.glob(src + '/*/')):
    fj = os.path.join(d, 'frames.json')
    if not os.path.exists(fj): continue
    t = json.load(open(fj)); fs = sorted(glob.glob(os.path.join(d, 'f*.png'))); name = os.path.basename(d.rstrip('/\\'))
    ims, dur = [], []
    for i, f in enumerate(fs):   # 앞 장면과 같은 장은 합친다
        im = Image.open(f).convert('RGB'); ms = (t[i + 1] - t[i]) if i + 1 < len(t) else 700
        if ims and ImageChops.difference(ims[-1], im).getbbox() is None: dur[-1] += ms
        else: ims.append(im); dur.append(ms)
    pal = [im.quantize(colors=48, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE) for im in ims]
    out = os.path.join(dst, name + '.gif')
    pal[0].save(out, save_all=len(pal) > 1, append_images=pal[1:], duration=[max(40, x) for x in dur] if len(pal) > 1 else 1000, loop=0, optimize=True)
    print(name, len(ims), 'frames', os.path.getsize(out) // 1024, 'KB')
