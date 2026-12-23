# pptx-extract.mjs가 뽑은 deck.json + 블록 PNG로 교안 PPT(16:9)를 만든다.
# python -I make-pptx.py <뽑은폴더> <출력.pptx> <student|teacher> <site-packages 경로>
# 디자인은 슬라이드 페이지(slides.mjs의 CSS)를 따른다: 제목·칸 이름·번호는 Do Hyeon, 본문은 Noto Sans KR,
# 목표 칸의 미션은 흰 카드 + 빨간 번호, 굵은 말은 노란 형광펜. 1280px 화면 = 슬라이드 너비, 1px = 0.75pt.
# 글은 고칠 수 있는 텍스트 상자, 블록만 그림. 블록이 작아지면 다음 장으로, 긴 블록 하나는 잘라서 여러 장으로.
import sys, json, math, os
sys.path.insert(0, sys.argv[4])
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.oxml.ns import qn
from PIL import Image

D, OUT, MODE = sys.argv[1], sys.argv[2], sys.argv[3]
deck = json.load(open(os.path.join(D, 'deck.json'), encoding='utf-8'))
HEAD, BODY = 'Do Hyeon', 'Noto Sans KR'
RED, INK, SOFT, MINT = '#ff4d4d', '#1b1b22', '#5b5b68', '#0b8c81'
YTINT, YEL, YSHADOW, CARD, CODE, ITEM_LN, HL = '#fff6d6', '#ffd23f', '#f0c419', '#f4f4f8', '#eef0f4', '#f1dc8a', '#ffe27a'
SW, SH = 13.333, 7.5
PX = SW / 1280                     # CSS px 하나의 인치
M, TOP = 52 * PX, 30 * PX          # 옆 여백, 위 여백
BASE, NBMAX, MINS = 1 / 62, 1 / 85, 1 / 105   # 블록 그림: CSS px당 인치 (최대 / 새 블록 칸 최대 / 이보다 작아지면 나눔)
QUIZ = bool(os.environ.get('PPT_QUIZ'))   # PPT에는 퀴즈를 넣지 않는다(웹에만). 넣으려면 PPT_QUIZ=1
FITS = 1 / 100                     # 목표와 한 장에 넣을 때 블록이 이보다 작아지면 제작하기를 다음 장으로
TALL = 1 / 80                      # 블록 하나가 이보다 작아지면 그 블록을 잘라 여러 장에

rgb = lambda h: RGBColor.from_string(h.lstrip('#'))
prs = Presentation(); prs.slide_width, prs.slide_height = Inches(SW), Inches(SH)
BLANK = prs.slide_layouts[6]

def wlen(s):  # 글자 폭(em): 한글 약 0.93, 영숫자 약 0.56
    return sum(0.93 if ord(c) > 0x2E80 else 0.56 for c in s)

def nlines(text, w_in, pt):
    per = (w_in * 72) / pt
    return sum(max(1, math.ceil(wlen(part) / per * 1.04)) for part in text.split('\n'))

def box(sl, x, y, w, h, fill, line=None, lw=1.5, shape=MSO_SHAPE.ROUNDED_RECTANGLE, r=18, dash=None):
    s = sl.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    if fill: s.fill.solid(); s.fill.fore_color.rgb = rgb(fill)
    else: s.fill.background()
    if line:
        s.line.color.rgb = rgb(line); s.line.width = Pt(lw)
        if dash: s.line.dash_style = dash
    else: s.line.fill.background()
    s.shadow.inherit = False
    if shape == MSO_SHAPE.ROUNDED_RECTANGLE: s.adjustments[0] = min(0.5, r * PX / min(w, h))
    s.text_frame.text = ''
    return s

def style_run(r, t, o, pt, color, bold, font):
    r.text = t; f = r.font
    f.size = Pt(o.get('pt', pt)); f.bold = o.get('b', bold); f.color.rgb = rgb(o.get('color', color))
    fam = o.get('font', font); f.name = fam
    rPr = r._r.get_or_add_rPr()
    latin = rPr.find(qn('a:latin'))
    if o.get('hl'):   # 형광펜: <a:highlight>는 latin보다 앞에
        hl = rPr.makeelement(qn('a:highlight'), {}); c = hl.makeelement(qn('a:srgbClr'), {'val': o['hl'].lstrip('#').upper()}); hl.append(c)
        latin.addprevious(hl)
    ea = rPr.makeelement(qn('a:ea'), {'typeface': fam}); latin.addnext(ea)

def text(sl, x, y, w, h, paras, pt=15, color=INK, bold=False, font=BODY, align=None, anchor=MSO_ANCHOR.TOP, space=3, line=None):
    """paras: [ [ (글, {b, color, pt, font, hl}) ... ], ... ]"""
    tb = sl.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h)); tf = tb.text_frame
    tf.word_wrap = True; tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0; tf.vertical_anchor = anchor
    for i, runs in enumerate(paras):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        if align: p.alignment = align
        p.space_after = Pt(space)
        if line: p.line_spacing = line
        for t, o in runs: style_run(p.add_run(), t, o, pt, color, bold, font)
    return tb

def circle(sl, x, y, d, label, pt, fill=RED):
    c = box(sl, x, y, d, d, fill, shape=MSO_SHAPE.OVAL); tf = c.text_frame
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0; tf.vertical_anchor = MSO_ANCHOR.MIDDLE; tf.word_wrap = False
    p = tf.paragraphs[0]; p.alignment = PP_ALIGN.CENTER
    style_run(p.add_run(), label, {}, pt, '#ffffff', False, HEAD)

def text_h(paras, w, pt, lh=1.42, space=3):
    return sum(nlines(''.join(t for t, _ in p), w, max((o.get('pt', pt) for _, o in p), default=pt)) * max((o.get('pt', pt) for _, o in p), default=pt) * lh / 72 + space / 72 for p in paras)

# ---------- 블록 그림 ----------
def trimmed(name):
    # 돌려주는 값: 잘라낸 그림 경로, 잘라낸 크기, 원래 너비(px) — 배율은 원래 너비 / CSS 너비
    p = os.path.join(D, name); im = Image.open(p).convert('RGBA'); w0 = im.size[0]; bb = im.getchannel('A').getbbox()
    if bb and bb != (0, 0) + im.size:
        im = im.crop(bb); p = os.path.join(D, 'trim-' + name); im.save(p)
    return p, im.size, w0

def img_css(name, css_w):
    _, (pw, ph), w0 = trimmed(name); k = w0 / css_w if css_w else 2.5
    return pw / k, ph / k

def pic(sl, name, css_w, x, y, maxw, maxh, cap=BASE):
    p, (pw, ph), w0 = trimmed(name); k = w0 / css_w if css_w else 2.5
    w_css, h_css = pw / k, ph / k; s = min(cap, maxw / w_css, maxh / h_css)
    sl.shapes.add_picture(p, Inches(x), Inches(y), Inches(w_css * s), Inches(h_css * s))
    return w_css * s, h_css * s

def split_tall(u, n):
    """블록 그림 하나를 위아래 n조각으로 자른다. 자르는 곳은 가운데 근처에서 블록 폭이 가장 좁은 줄(블록 사이)."""
    p, (pw, ph), w0 = trimmed(u['img']); im = Image.open(p).convert('RGBA'); a = im.getchannel('A').load()
    k = w0 / u['w']
    def width(y):
        for x in range(pw - 1, -1, -1):
            if a[x, y] > 40: return x
        return 0
    cuts = [0]
    for i in range(1, n):
        lo, hi = int(ph * (i / n - 0.12)), int(ph * (i / n + 0.12))
        ws = [(sum(width(y) for y in range(yy - 3, yy + 4)), yy) for yy in range(max(lo, 4), min(hi, ph - 4), 2)]
        cuts.append(min(ws)[1] if ws else ph * i // n)
    cuts.append(ph); out = []
    for i in range(n):
        piece = im.crop((0, cuts[i], pw, cuts[i + 1])); name = f"piece{i}-{u['img']}"; piece.save(os.path.join(D, name))
        out.append({'img': name, 'w': pw / k, 'piece': True, 'label': u.get('label', '') if i == 0 else ((u.get('label', '').split('\n')[0] + ' (이어서)') if u.get('label') else '(이어서)')})
    return out

# ---------- 머리 ----------
def header(sl, r):
    d = 48 * PX; circle(sl, M, TOP + 8 * PX, d, r['num'], 20)
    x = M + d + 14 * PX
    text(sl, x, TOP - 0.02, SW - x - M, 0.25, [[(r['part'], {'b': True})]], pt=11, color=SOFT)
    tpt = 30 if wlen(r['title']) <= 26 else 26 if wlen(r['title']) <= 32 else 22
    text(sl, x, TOP + 0.22, SW - x - M, 0.5, [[(r['title'], {})]], pt=tpt, font=HEAD)
    return TOP + 64 * PX + 20 * PX

def tag(sl, x, y, w, label, sub=None, color=INK):
    runs = [(label, {'font': HEAD, 'pt': 16, 'color': color})]
    if sub: runs.append(('  ' + sub, {'font': BODY, 'pt': 11, 'color': SOFT}))
    text(sl, x, y, w, 0.3, [runs], pt=16)

# ---------- 목표 칸 ----------
def runs_of(rr, pt, hl=True):
    out = []
    for x in rr:
        if x.get('q'): out.append((' ? ', {'b': True, 'color': '#3b3e47', 'hl': '#c7cad2', 'pt': pt}))
        elif x['b']: out.append((x['t'], {'b': True, 'pt': pt, **({'hl': HL} if hl else {})}))
        else: out.append((x['t'], {'pt': pt}))
    return out

def goal_items(goal):
    """목표 줄을 [('p'|'h', 줄) | ('li', 줄, [하위 줄...])] 로 묶는다"""
    items = []
    for g in goal:
        if g['k'] == 'sub' and items and items[-1][0] == 'li': items[-1][2].append(g['r'])
        elif g['k'] == 'li': items.append(('li', g['r'], []))
        else: items.append((g['k'], g['r']))
    return items

def gif_h(name, w):
    w0, h0 = Image.open(os.path.join(D, name)).size; return (w - 0.2) * h0 / w0 + 0.5

def goal_panel(sl, x, y, w, goal, pt=15, h=None, gif=None, gifw=0):
    """목표 칸을 그린다(sl이 None이면 높이만 잰다). gif가 있으면 칸 안 왼쪽에 놓고 글은 그 오른쪽에. 높이를 돌려준다."""
    px, py = 18 * PX, 16 * PX; x0, w0 = x, w
    if gif: x = x0 + gifw + 20 * PX; w = w0 - gifw - 20 * PX
    iw = w - 2 * px
    parts, cy, n, f = [], y + py + 0.38, 0, pt / 15   # f: 글이 작아지면 카드도 같이 줄인다
    for it in goal_items(goal):
        if it[0] == 'li':
            n += 1; tw = iw - 60 * PX * f - 14 * PX
            paras = [runs_of(it[1], pt)] + [[('└ ', {'color': MINT, 'b': True, 'pt': pt - 2})] + runs_of(s, pt - 2) for s in it[2]]
            th = text_h(paras, tw, pt); ch = max(th + 20 * PX * f, 44 * PX * f)
            parts.append(('li', cy + 9 * PX * f, ch, paras, n, tw)); cy += 9 * PX * f + ch
        else:
            paras = [[(t, dict(o, font=HEAD, b=False, pt=pt - 1)) for t, o in runs_of(it[1], pt, hl=False)]] if it[0] == 'h' else [runs_of(it[1], pt)]
            gap = 12 * PX if it[0] == 'h' and parts else (8 * PX if parts else 0)
            th = text_h(paras, iw, pt); parts.append(('p', cy + gap, th, paras)); cy += gap + th
    total = max(cy + py - y, h or 0, gif_h(gif, gifw) + 2 * py if gif else 0)
    if sl is None: return total
    box(sl, x0, y + 4 * PX, w0, total, YSHADOW)                 # 아래로 깔린 진한 노랑(그림자 대신)
    box(sl, x0, y, w0, total, YTINT, YEL, 2.25)
    if gif: ok_gif(sl, gif, x0 + py, y + py, gifw)
    tag(sl, x + px, y + py - 0.02, iw, '목표')
    for p in parts:
        if p[0] == 'li':
            _, yy, ch, paras, num, tw = p
            box(sl, x + px, yy, iw, ch, '#ffffff', ITEM_LN, 1.5, r=14)
            d = 34 * PX * f; circle(sl, x + px + 14 * PX * f, yy + (ch - d) / 2 if ch < 60 * PX * f else yy + 10 * PX * f, d, str(num), 16 * f, MINT)
            text(sl, x + px + 60 * PX * f, yy + 10 * PX * f, tw, ch - 18 * PX * f, paras, pt=pt, anchor=MSO_ANCHOR.MIDDLE if ch < 60 * PX * f else MSO_ANCHOR.TOP)
        else:
            _, yy, th, paras = p
            text(sl, x + px, yy, iw, th, paras, pt=pt)
    return total

# ---------- 새 블록 칸 ----------
NBPT, NBCAP = 13, 1 / 78
def nb_panel(sl, x, y, w, nb, k=1.0, cols=False):
    """새 블록 칸: 블록과 설명을 왼쪽부터 나란히, 넘치면 다음 줄로 (sl이 None이면 높이만). cols면 칸을 똑같이 나눠 모두 한 줄에"""
    pad = 16 * PX; iw = w - 2 * pad; pt = NBPT * k; colw = (iw - 0.4 * (len(nb) - 1)) / max(len(nb), 1) if cols else iw
    for q in (1, 0.9, 0.8, 0.72, 1):   # 두세 개는 조금 줄여서라도 한 줄에 나란히. 그래도 안 되면 제 크기로 여러 줄
        cap = NBCAP * k * q; cx, cy, rowh, rows = 0, y + pad + 0.36, 0, []
        for it in nb:
            cw, ch = img_css(it['img'], it['w']); s = min(cap, colw / cw, 1.8 / ch); w1, h1 = cw * s, ch * s
            paras = [runs_of(it['r'], pt, hl=False)]; tw = min(iw, max(w1, min(wlen(''.join(t for t, _ in paras[0])) * pt / 72 * 1.06 + 0.05, 5.6)))
            if cols: tw = colw
            th = text_h(paras, tw, pt)
            if cx > 0 and cx + tw > iw + 1e-6: cx = 0; cy += rowh + 0.14; rowh = 0
            rows.append((cx, cy, tw, h1, th, paras, it)); cx += tw + 0.4; rowh = max(rowh, h1 + 0.07 + th)
        if cy == y + pad + 0.36: break
    total = cy + rowh + pad * 0.8 - y
    if sl is None: return total
    box(sl, x, y, w, total, CARD); tag(sl, x + pad, y + pad - 0.02, iw, '새 블록')
    for rx, ry, tw, h1, th, paras, it in rows:
        pic(sl, it['img'], it['w'], x + pad + rx, ry, colw, 1.8, cap=cap)
        text(sl, x + pad + rx, ry + h1 + 0.07, tw, th, paras, pt=pt, color='#33333d')
    return total

# ---------- 제작하기 / 정답 칸 ----------
LBL = 13
def lab_h(u): return (len(u['label'].split('\n')) * LBL * 1.4 / 72 + 0.06) if u.get('label') else 0
def sizes(us): return [img_css(u['img'], u['w']) for u in us]
def notes_h(im, w): return (text_h([[(t, {})] for t in im['notes']], w, 13) + 0.08) if im.get('notes') else 0
CPAD, CTOP = 16 * PX, 0.55        # 칸 안쪽 여백, 칸 이름 아래 그림 시작

def pack(units, aw, s, gap=0.25, labs=None):
    """한 줄에 들어가는 만큼 왼쪽부터 놓고 넘치면 다음 줄로. (자리 목록, 전체 높이) 또는 None. 자리 높이에 라벨이 들어간다"""
    pos, x, y, rowh = [], 0, 0, 0
    for i, (cw, ch) in enumerate(units):
        w, h = cw * s, ch * s + (labs[i] if labs else 0)
        if w > aw + 1e-6: return None
        if x > 0 and x + w > aw: y += rowh + gap; x = 0; rowh = 0
        pos.append((x, y, w, h)); x += w + gap; rowh = max(rowh, h)
    return pos, y + rowh

def best_scale(units, aw, ah, smax=BASE, labs=None):
    s = smax
    while s >= 1 / 400:
        r = pack(units, aw, s, labs=labs)
        if r and r[1] <= ah: return s, r[0]
        s *= 0.96
    return None, None

def code_panel(sl, x, y, w, h, im, label, sub=None, color=INK, s=None, pos=None):
    box(sl, x, y, w, h, CODE)
    tag(sl, x + CPAD, y + CPAD - 0.02, w - 2 * CPAD, label, sub, color)
    aw = w - 2 * CPAD; nh = notes_h(im, aw); labs = [lab_h(u) for u in im['u']]
    if s is None: s, pos = best_scale(sizes(im['u']), aw, h - CTOP - CPAD - nh, labs=labs)
    for u, lh, (px, py, pw, ph) in zip(im['u'], labs, pos):
        if lh:
            lines = u['label'].split('\n')
            text(sl, x + CPAD + px, y + CTOP + py, max(pw, 3.0), lh,
                 [[(t, {'font': BODY if t.startswith('·') else HEAD, 'pt': LBL if t.startswith('·') else LBL + 2})] for t in lines], pt=LBL, color='#33333d', space=0)
        p, _, _ = trimmed(u['img']); sl.shapes.add_picture(p, Inches(x + CPAD + px), Inches(y + CTOP + py + lh), Inches(pw), Inches(ph - lh))
    if im['notes']:
        text(sl, x + CPAD, y + h - CPAD - nh, aw, nh, [[(t, {})] for t in im['notes']], pt=13, color='#33333d')

GIFW = 2.75   # 단계 GIF 폭(인치)
def ok_gif(sl, name, x, y, w=GIFW):
    """"이렇게 되면 성공" GIF: 민트 테두리 칸 + 글"""
    p = os.path.join(D, name); w0, h0 = Image.open(p).size; h = (w - 0.2) * h0 / w0
    box(sl, x, y, w, h + 0.5, '#ffffff', MINT, 1.75, r=12)
    sl.shapes.add_picture(p, Inches(x + 0.1), Inches(y + 0.1), Inches(w - 0.2), Inches(h))
    text(sl, x, y + h + 0.14, w, 0.32, [[('이렇게 되면 성공', {})]], pt=15, font=HEAD, color=MINT, align=PP_ALIGN.CENTER)
    return h + 0.5

def quiz_slide(r, q, choices, answer):
    """퀴즈 한 장: 질문과 보기. answer가 있으면 정답 보기를 칠하고 까닭을 적는다"""
    sl = prs.slides.add_slide(BLANK); y0 = header(sl, r); W_ = SW - 2 * M; H_ = SH - 0.35 - y0
    b = box(sl, M, y0, W_, H_, '#eefaf8', MINT, 2.5, dash=MSO_LINE_DASH_STYLE.DASH)
    tag(sl, M + 0.3, y0 + 0.2, W_ - 0.6, '퀴즈' if not answer else '퀴즈 정답', None, MINT)
    ql = [[(q, {'b': True})]]; qh = text_h(ql, W_ - 0.6, 22); text(sl, M + 0.3, y0 + 0.65, W_ - 0.6, qh, ql, pt=22)
    y = y0 + 0.65 + qh + 0.2
    for c in choices:
        on = bool(answer) and c['ok']; h = max(0.58, text_h([[(c['t'], {})]], W_ - 1.2, 18) + 0.2)
        box(sl, M + 0.3, y, W_ - 0.6, h, MINT if on else '#ffffff', MINT if on else '#cfe5e2', 1.5, r=14)
        text(sl, M + 0.55, y, W_ - 1.1, h, [[(c['t'], {'b': on})]], pt=18, color='#ffffff' if on else INK, anchor=MSO_ANCHOR.MIDDLE); y += h + 0.12
    if answer: text(sl, M + 0.3, y + 0.05, W_ - 0.6, 0.8, [[(answer, {})]], pt=17)

def code_slides(r, im, label, sub, color, first_sl, cy):
    """블록 칸을 넣는다. first_sl의 cy 아래에 넣어 보고, 작으면 새 장(들)에 나눈다."""
    W_ = SW - 2 * M; aw = W_ - 2 * CPAD; bottom = SH - 0.3
    y0 = TOP + 64 * PX + 20 * PX
    nh = notes_h(im, aw); ah = bottom - y0 - CTOP - CPAD - nh
    # 혼자 한 장을 써도 작은 긴 블록은 위아래로 잘라 둔다
    us0 = []
    for u in im['u']:
        cw, ch = img_css(u['img'], u['w']); s1 = min(BASE, aw / cw, (ah - lab_h(u)) / ch)
        if s1 < TALL and aw / cw > (ah - lab_h(u)) / ch:
            us0 += split_tall(u, 2)
        else: us0.append(u)
    im = {'u': us0, 'notes': im['notes']}
    us = sizes(im['u']); labs = [lab_h(u) for u in im['u']]
    split = any(u.get('piece') for u in im['u'])   # 자른 블록이 있으면 조각마다 따로 한 장
    if first_sl is not None and not split:
        s, pos = best_scale(us, aw, bottom - cy - CTOP - CPAD - nh, labs=labs)
        if s and s >= MINS: code_panel(first_sl, M, cy, W_, bottom - cy, im, label, sub, color, s, pos); return
    s, pos = best_scale(us, aw, ah, 1 / 50, labs=labs)   # 한 장을 혼자 쓰면 조금 더 크게
    if s and s >= MINS and not split:
        sl = prs.slides.add_slide(BLANK); header(sl, r); code_panel(sl, M, y0, W_, bottom - y0, im, label, sub, color, s, pos); return
    # 한 장에도 작으면 블록 묶음을 여러 장으로 나눈다
    groups, cur = [], []
    for i in range(len(us)):
        t = cur + [i]; ok = pack([us[j] for j in t], aw, TALL, labs=[labs[j] for j in t])
        brk = cur and im['u'][cur[-1]].get('piece')   # 조각 뒤에서만 끊는다: 작은 블록은 첫 조각과 같은 장에
        if cur and (brk or not (ok and ok[1] <= ah)): groups.append(cur); cur = [i]
        else: cur = t
    groups.append(cur)
    for gi, g in enumerate(groups):
        sub_im = {'u': [dict(im['u'][j]) for j in g], 'notes': im['notes'] if gi == len(groups) - 1 else []}
        if not sub_im['u'][0].get('label'):   # 칸 중간에서 나뉘면 그 칸 제목을 다시 붙인다
            prev = next((im['u'][j]['label'] for j in range(g[0], -1, -1) if im['u'][j].get('label')), '')
            if prev and not prev.startswith('(이어서)'): sub_im['u'][0]['label'] = prev.split('\n')[0].replace(' (이어서)', '') + ' (이어서)'
        sl = prs.slides.add_slide(BLANK); header(sl, r)
        code_panel(sl, M, y0, W_, bottom - y0, sub_im, label + (f' ({gi + 1}/{len(groups)})' if len(groups) > 1 else ''), sub, color)

# ---------- 장 ----------
def cover(r):
    sl = prs.slides.add_slide(BLANK)
    x, w = 1.4, SW - 2.8
    bw = wlen(r['pno']) * 15 / 72 + 24 * PX
    b = box(sl, x, 0.75, bw, 0.36, RED, r=8); tf = b.text_frame; tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0; tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]; p.alignment = PP_ALIGN.CENTER; style_run(p.add_run(), r['pno'], {}, 15, '#ffffff', False, HEAD)
    title = r['title'] + (' — 선생님용' if MODE == 'teacher' else '')
    tpt = 48 if wlen(title) <= 20 else 40
    while wlen(title) * tpt / 72 > w * 0.94 and tpt > 26: tpt -= 2   # 두 줄이 되면 소개 글과 겹친다
    text(sl, x, 1.22, w, 0.85, [[(title, {})]], pt=tpt, font=HEAD)
    lp = [runs_of(r['lead'], 15, hl=False)]; lh = text_h(lp, w, 15)
    text(sl, x, 2.15, w, lh, lp, pt=15, color='#33333d')
    n = len(r['toc']); y = 2.15 + lh + 24 * PX; rh = min(52 * PX + 8 * PX, (SH - 0.4 - y) / max(n, 1))
    for it in r['toc']:
        box(sl, x, y, w, rh - 8 * PX, CARD, r=14)
        d = min(36 * PX, rh - 16 * PX); circle(sl, x + 14 * PX, y + (rh - 8 * PX - d) / 2, d, it['n'], 15)
        text(sl, x + 14 * PX + d + 14 * PX, y, w - d - 0.5, rh - 8 * PX, [[(it['t'], {})]], pt=13.5, anchor=MSO_ANCHOR.MIDDLE)
        y += rh

def code_fits(im, h):
    """제작하기 칸이 높이 h 안에 알아볼 크기로 들어가는지"""
    aw = SW - 2 * M - 2 * CPAD; us = sizes(im['u']); labs = [lab_h(u) for u in im['u']]
    s, _ = best_scale(us, aw, h - CTOP - CPAD - notes_h(im, aw), labs=labs)
    return bool(s and s >= FITS)

def step_student(r):
    """위에서 아래로: 목표(왼쪽에 GIF) → 새 블록 → 제작하기. 제작하기가 안 들어가면 다음 장으로 넘기고 첫 장을 크게 쓴다"""
    sl = prs.slides.add_slide(BLANK); y0 = header(sl, r)
    gap = 14 * PX; full = SW - 2 * M; bottom = SH - 0.3; gif, goal = r.get('okg'), r['goal']; code = r['cd'] and r['cd']['u']
    def top(gifw, pt, k, cols=False):
        h = goal_panel(None, M, y0, full, goal, pt, None, gif, gifw) + gap if goal or gif else 0
        return h + (nb_panel(None, M, y0, full, r['nb'], k, cols) + gap if r['nb'] else 0)
    plan, one, cols = None, False, False
    if code:
        for t in ((2.75, 15, 1.0), (2.35, 14, 0.95), (2.0, 13, 0.9), (1.8, 12.5, 0.85)):
            if code_fits(r['cd'], bottom - y0 - top(*t)): plan, one = t, True; break
    if not plan:
        for t in ((4.6, 20, 1.45), (4.2, 18, 1.35), (3.8, 17, 1.2), (3.2, 16, 1.1), (2.75, 15, 1.0), (2.75, 14, 1.0), (2.4, 13, 0.9), (2.2, 12, 0.9)):
            plan = t
            if y0 + top(*t) <= bottom + gap: break
        else:   # 그래도 아래로 넘치면 새 블록을 한 줄에 나란히
            cols = True
            for t in ((2.75, 15, 1.0), (2.75, 14, 1.0), (2.4, 13, 0.9), (2.2, 12, 0.9)):
                plan = t
                if y0 + top(*t, True) <= bottom + gap: break
    gifw, pt, k = plan; y = y0
    if goal or gif: y += goal_panel(sl, M, y, full, goal, pt, None, gif, gifw) + gap
    if r['nb']: y += nb_panel(sl, M, y, full, r['nb'], k, cols) + gap
    if code: code_slides(r, r['cd'], '제작하기', '물음표 칸은 직접 채워요', INK, sl if one else None, y)
    if QUIZ:
        for z in r.get('quiz') or []: quiz_slide(r, z['q'], z['c'], None); quiz_slide(r, z['q'], z['c'], z['a'])

def step_teacher(r):
    for z in (r.get('quizT') or []) if QUIZ else []: quiz_slide(r, z['q'], [{'t': z['t'], 'ok': True}], z['a'])
    if r['an'] and r['an']['u']: code_slides(r, r['an'], '정답 코드', None, MINT, None, 0); return
    sl = prs.slides.add_slide(BLANK); y0 = header(sl, r)
    gh = goal_panel(sl, M, y0, SW - 2 * M, r['goal']) if r['goal'] else 0
    notes = (r.get('an') or {}).get('notes') or []
    if notes:   # 정답이 글뿐인 단계(블록 그림 없음): 목표 아래에 정답 칸
        y = y0 + gh + 22 * PX; w = SW - 2 * M; paras = [[(t, {})] for t in notes]
        h = text_h(paras, w - 2 * CPAD, 16) + CTOP + CPAD
        box(sl, M, y, w, h, CODE); tag(sl, M + CPAD, y + CPAD - 0.02, w - 2 * CPAD, '정답', None, MINT)
        text(sl, M + CPAD, y + CTOP, w - 2 * CPAD, h - CTOP - CPAD, paras, pt=16)

def preview(r):   # 미리보기: 게임 화면 / 나오는 것들 (그림 한 장)
    sl = prs.slides.add_slide(BLANK); y0 = header(sl, r)
    aw, ah = SW - 2 * M, SH - 0.3 - y0
    if r.get('gifs'):   # GIF: 가운데에 크게, 아래에 설명
        g = r['gifs'][0]; gp = os.path.join(D, g['img']); w0, h0 = Image.open(gp).size
        s = min((ah - 0.5) / h0, aw / w0); w, h = w0 * s, h0 * s; x = M + (aw - w) / 2
        sl.shapes.add_picture(gp, Inches(x), Inches(y0), Inches(w), Inches(h))
        text(sl, M, y0 + h + 0.1, aw, 0.4, [[(g['cap'], {})]], pt=16, align=PP_ALIGN.CENTER, color='#33333d')
        return
    p = r['pic']
    cw, ch = img_css(p['img'], p['w']); s = min(1 / 70, aw / cw, ah / ch)
    pic(sl, p['img'], p['w'], M + (aw - cw * s) / 2, y0, aw, ah, cap=1 / 70)

for r in deck:
    if r['kind'] == 'cover': cover(r)
    elif r['kind'] == 'pv': preview(r)
    elif MODE == 'teacher': step_teacher(r)
    else: step_student(r)
prs.save(OUT); print(len(prs.slides._sldIdLst), 'slides', OUT)
