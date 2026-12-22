# 미리보기 자료를 만든다: 녹화한 화면들 → GIF, 애셋 → 나오는 것들 그림, 둘을 pv.json으로.
# python -I hex2lesson/pv.py <pillow 경로> <단원 폴더>
# 입력: <단원>/pv/sim-play-frames/(fNNN.png, frames.json), <단원>/pv/sim-assets.json, sim-rawNN.*, sim-tilemapNN.png
# 출력: <단원>/pv/preview.gif, el-NN.png, pv.json {"shots":[["preview.gif", 설명]], "els":[[파일, 이름]]}
import sys, os, json, re, glob, hashlib
sys.path.insert(0, sys.argv[1])
from PIL import Image
U = sys.argv[2]; D = os.path.join(U, 'pv'); PROJ = os.path.join(U, 'project')
L = json.load(open(os.path.join(U, 'lesson.json'), encoding='utf-8'))

# 1) GIF: 게임 화면 부분만 잘라 원래 시간 간격대로, 크기는 2배(320 폭 안팎)
fd = os.path.join(D, 'sim-play-frames'); shots = []
if os.path.exists(os.path.join(fd, 'frames.json')):
    times = json.load(open(os.path.join(fd, 'frames.json')))
    fs = sorted(glob.glob(os.path.join(fd, 'f*.png')))
    frames = []
    for f in fs:
        im = Image.open(f).convert('RGB'); w, h = im.size
        im = im.crop((round(w * 0.032), round(h * 0.03), round(w * 0.968), round(h * 0.62)))   # 게임기 화면만 (311×366 기준)
        frames.append(im)
    if frames:
        dur = [max(40, (times[i + 1] - times[i])) for i in range(len(times) - 1)] + [600]
        pal = [f.quantize(colors=64, method=Image.Quantize.MEDIANCUT) for f in frames]
        pal[0].save(os.path.join(D, 'preview.gif'), save_all=True, append_images=pal[1:], duration=dur, loop=0, optimize=True)
        shots.append(['preview.gif', L.get('previewCaption') or '완성하면 이렇게 움직여요'])

# 2) 나오는 것들: 애셋 (쓰지 않는 이름 붙은 애셋, 빈 그림, 같은 그림은 뺀다)
def parse(meta):
    m = re.search(r'자산 미리 보기 (.*?) 타입\(유형\): (\S+) 크기: (\d+) x (\d+)', meta)
    if not m: return None
    return ('' if '이름 없음' in m.group(1) else m.group(1).strip()), m.group(2), int(m.group(3)), int(m.group(4))
def big(im, target):
    k = max(1, round(target / max(im.size))); return im.resize((im.width * k, im.height * k), Image.NEAREST)
MT = open(os.path.join(PROJ, 'main.ts'), encoding='utf-8').read()
UT = MT + ''.join(open(f, encoding='utf-8').read() for f in glob.glob(os.path.join(PROJ, '*.jres')))
rows, seen = [], set()
meta = json.load(open(os.path.join(D, 'sim-assets.json'), encoding='utf-8')) if os.path.exists(os.path.join(D, 'sim-assets.json')) else []
for it in meta:
    p = parse(it['meta'])
    if not p: continue
    name, typ, w, h = p; i = it['i']
    if name and name not in (MT if typ == '타일맵' else UT): continue
    if typ == '타일맵':
        f = os.path.join(D, f'sim-tilemap{i:02d}.png')
        if not os.path.exists(f): continue
        im = Image.open(f).convert('RGBA')
        if im.getchannel('A').getbbox() is None: continue
        label, order = (f'타일맵 · {name}' if name else '타일맵'), 1
        if im.width < 600: im = big(im, 600)
    else:
        fs = glob.glob(os.path.join(D, f'sim-raw{i:02d}.*'))
        if not fs: continue
        im = Image.open(fs[0]).convert('RGBA'); bb = im.getchannel('A').getbbox()
        if bb is None or max(im.size) <= 4 or (bb[2] - bb[0]) * (bb[3] - bb[1]) < 9: continue
        if typ == '이미지' and (w, h) == (160, 120): label, order = '배경', 0
        elif typ == '타일': label, order = (f'타일 · {name}' if name else '타일'), 3
        elif typ == '애니메이션': label, order = '애니메이션', 4
        else: label, order = (name or '스프라이트'), 2
        im = big(im, 320 if order == 0 else 96)
    hsh = hashlib.md5(im.tobytes()).hexdigest()
    if hsh in seen: continue
    seen.add(hsh); fn = f'el-{i:02d}.png'; im.save(os.path.join(D, fn)); rows.append((order, i, fn, label))
out = {'shots': shots, 'els': [[fn, label] for _, _, fn, label in sorted(rows)]}
json.dump(out, open(os.path.join(D, 'pv.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('미리보기', len(shots), 'GIF', len(out['els']), '요소')
