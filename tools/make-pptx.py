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

def goal_panel(sl, x, y, w, goal, pt=15, h=None):
    """목표 칸을 그린다(sl이 None이면 높이만 잰다). 높이를 돌려준다."""
    px, py = 18 * PX, 16 * PX; iw = w - 2 * px
    parts, cy, n, f = [], y + py + 0.38, 0, pt / 15   # f: 글이 작아지면 카드도 같이 줄인다
    for it in goal_items(goal):
        if it[0] == 'li':
            n += 1; tw = iw - 60 * PX - 14 * PX
            paras = [runs_of(it[1], pt)] + [[('└ ', {'color': MINT, 'b': True, 'pt': pt - 2})] + runs_of(s, pt - 2) for s in it[2]]
            th = text_h(paras, tw, pt); ch = max(th + 20 * PX * f, 44 * PX * f)
            parts.append(('li', cy + 9 * PX * f, ch, paras, n, tw)); cy += 9 * PX * f + ch
        else:
            paras = [[(t, dict(o, font=HEAD, b=False, pt=pt - 1)) for t, o in runs_of(it[1], pt, hl=False)]] if it[0] == 'h' else [runs_of(it[1], pt)]
            gap = 12 * PX if it[0] == 'h' and parts else (8 * PX if parts else 0)
            th = text_h(paras, iw, pt); parts.append(('p', cy + gap, th, paras)); cy += gap + th
    total = max(cy + py - y, h or 0)
    if sl is None: return total
    box(sl, x, y + 4 * PX, w, total, YSHADOW)                 # 아래로 깔린 진한 노랑(그림자 대신)
    box(sl, x, y, w, total, YTINT, YEL, 2.25)
    tag(sl, x + px, y + py - 0.02, iw, '목표')
    for p in parts:
        if p[0] == 'li':
            _, yy, ch, paras, num, tw = p
            box(sl, x + px, yy, iw, ch, '#ffffff', ITEM_LN, 1.5, r=14)
            d = 34 * PX * f; circle(sl, x + px + 14 * PX, yy + (ch - d) / 2 if ch < 60 * PX * f else yy + 10 * PX * f, d, str(num), 16 * f, MINT)
            text(sl, x + px + 60 * PX, yy + 10 * PX * f, tw, ch - 18 * PX * f, paras, pt=pt, anchor=MSO_ANCHOR.MIDDLE if ch < 60 * PX * f else MSO_ANCHOR.TOP)
        else:
            _, yy, th, paras = p
            text(sl, x + px, yy, iw, th, paras, pt=pt)
    return total

# ---------- 새 블록 칸 ----------
NBPT = 13
def nb_panel(sl, x, y, w, nb, h=None):
    pad = 16 * PX; iw = w - 2 * pad; cy = y + pad + 0.4; rows = []
    for i, it in enumerate(nb):
        if i: cy += 10 * PX
        cw, ch = img_css(it['img'], it['w']); s = min(NBMAX, iw / cw, 1.8 / ch); ih = ch * s
        paras = [runs_of(it['r'], NBPT, hl=False)]; th = text_h(paras, iw, NBPT)
        rows.append((cy, ih, th, paras, it, i)); cy += ih + 6 * PX + th + 10 * PX
    total = max(cy + pad - 10 * PX - y, h or 0)
    if sl is None: return total
    box(sl, x, y, w, total, CARD)
    tag(sl, x + pad, y + pad - 0.02, iw, '새 블록')
    for (ry, ih, th, paras, it, i) in rows:
        if i: ln = sl.shapes.add_connector(1, Inches(x + pad), Inches(ry - 5 * PX), Inches(x + w - pad), Inches(ry - 5 * PX)); ln.line.color.rgb = rgb('#d4d6de'); ln.line.width = Pt(1); ln.line.dash_style = MSO_LINE_DASH_STYLE.DASH
        pic(sl, it['img'], it['w'], x + pad, ry + 4 * PX, iw, 1.8, cap=NBMAX)
        text(sl, x + pad, ry + ih + 10 * PX, iw, th, paras, pt=NBPT, color='#33333d')
    return total

# ---------- 블록 만들기 / 정답 칸 ----------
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

def code_slides(r, im, label, sub, color, first_sl, cy, gif=None):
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
    if gif and first_sl is not None:   # 블록 오른쪽에 GIF: 첫 장 → 목표 아래 빈 곳 → 블록 장 순서로 자리를 찾는다
        gw = GIFW + 0.2; p = os.path.join(D, gif); w0, h0 = Image.open(p).size; gh = (GIFW - 0.2) * h0 / w0 + 0.5
        def beside(sl, top, s, pos):
            box(sl, M, top, W_, bottom - top, CODE); code_panel(sl, M, top, W_ - gw, bottom - top, im, label, sub, color, s, pos)
            ok_gif(sl, gif, M + W_ - GIFW - 0.15, top + min(0.15, max(0, (bottom - top - gh) / 2)))
        if not split and bottom - cy >= gh + 0.1:
            s, pos = best_scale(us, aw - gw, bottom - cy - CTOP - CPAD - nh, labs=labs)
            if s and s >= MINS: beside(first_sl, cy, s, pos); return
        if bottom - cy >= gh: ok_gif(first_sl, gif, M + (W_ - GIFW) / 2, cy); first_sl = None
        elif not split:
            s, pos = best_scale(us, aw - gw, ah, labs=labs)
            if s and s >= MINS * 0.8:
                sl = prs.slides.add_slide(BLANK); header(sl, r); beside(sl, y0, s, pos); return
            fw = min(GIFW, (bottom - cy - 0.5) * w0 / h0 + 0.2)
            if fw >= 1.5: ok_gif(first_sl, gif, M + (W_ - fw) / 2, cy, fw); first_sl = None
    if first_sl is not None and not split:
        s, pos = best_scale(us, aw, bottom - cy - CTOP - CPAD - nh, labs=labs)
        if s and s >= MINS: code_panel(first_sl, M, cy, W_, bottom - cy, im, label, sub, color, s, pos); return
    s, pos = best_scale(us, aw, ah, labs=labs)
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
    text(sl, x, 1.22, w, 0.85, [[(title, {})]], pt=tpt, font=HEAD)
    lp = [runs_of(r['lead'], 15, hl=False)]; lh = text_h(lp, w, 15)
    text(sl, x, 2.15, w, lh, lp, pt=15, color='#33333d')
    n = len(r['toc']); y = 2.15 + lh + 24 * PX; rh = min(52 * PX + 8 * PX, (SH - 0.4 - y) / max(n, 1))
    for it in r['toc']:
        box(sl, x, y, w, rh - 8 * PX, CARD, r=14)
        d = min(36 * PX, rh - 16 * PX); circle(sl, x + 14 * PX, y + (rh - 8 * PX - d) / 2, d, it['n'], 15)
        text(sl, x + 14 * PX + d + 14 * PX, y, w - d - 0.5, rh - 8 * PX, [[(it['t'], {})]], pt=13.5, anchor=MSO_ANCHOR.MIDDLE)
        y += rh

def step_student(r):
    sl = prs.slides.add_slide(BLANK); y0 = header(sl, r)
    has_nb, g = bool(r['nb']), bool(r['goal'])
    gap = 18 * PX; full = SW - 2 * M; half = (full - gap) / 2
    gw = half if has_nb else full
    pt, room = 15, SH - 0.3 - y0
    gh = goal_panel(None, M, y0, gw, r['goal'], pt) if g else 0
    while g and gh > room and pt > 12: pt -= 1; gh = goal_panel(None, M, y0, gw, r['goal'], pt)   # 목표가 길면 글을 줄여 한 장에
    nh = nb_panel(None, M + gw + gap, y0, full - gw - gap, r['nb']) if has_nb else 0
    up = max(gh, nh)
    if g: goal_panel(sl, M, y0, gw, r['goal'], pt, h=up)
    if has_nb: nb_panel(sl, (M + gw + gap) if g else M, y0, (full - gw - gap) if g else full, r['nb'], h=up)
    if r['cd'] and r['cd']['u']: code_slides(r, r['cd'], '블록 만들기', '물음표 칸은 직접 채워요', INK, sl, y0 + up + gap + 4 * PX, r.get('okg'))
    elif r.get('okg') and SH - 0.3 - (y0 + up + gap) > 1.6:
        p = Image.open(os.path.join(D, r['okg'])).size; cy = y0 + up + gap + 4 * PX; w = min(4.6, (SH - 0.3 - cy - 0.5) * p[0] / p[1] + 0.2); ok_gif(sl, r['okg'], M + (full - w) / 2, cy, w)
    for z in r.get('quiz') or []: quiz_slide(r, z['q'], z['c'], None); quiz_slide(r, z['q'], z['c'], z['a'])

def step_teacher(r):
    for z in r.get('quizT') or []: quiz_slide(r, z['q'], [{'t': z['t'], 'ok': True}], z['a'])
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
