# page.src.html → ① dist/(index.html + a/ 그림·글꼴 + iris-manual.pdf, Vercel 게시용) ② 바탕화면 IRIS-고도화판-업데이트-정리.html(그림까지 한 파일)
# 그림 = manual/img, 테마 색 = face/app/registry.js, 글꼴 = 쓰인 글자만 잘라 담는다(Gowun Batang·Cinzel·Pinyon·Pretendard, 모두 OFL).
import sys, os, re, io, json, base64, hashlib, shutil, subprocess
from PIL import Image
from fontTools import subset
from fontTools.ttLib import TTFont
try: import brotli; FLAVOR = 'woff2'
except ImportError: FLAVOR = 'woff'
HERE = os.path.dirname(os.path.abspath(__file__)); P = os.path.dirname(HERE); IMG = P + '/manual/img/'
b64 = lambda b, m: f'data:{m};base64,' + base64.b64encode(b).decode()
def webp(i, q=80):
    o = io.BytesIO(); i.save(o, 'WEBP', quality=q, method=6); return b64(o.getvalue(), 'image/webp')
def img(n, w, q=80):
    i = Image.open(IMG + n + '.webp').convert('RGB')
    if i.width > w: i = i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)
    return webp(i, q)
def star(cx, cy, r):  # 어두운 바탕을 비우고 별빛만 남긴다
    i = Image.open(IMG + 'ch2.webp').convert('RGB').crop((cx - r, cy - r, cx + r, cy + r)).resize((420, 420), Image.LANCZOS)
    px = i.load(); o = Image.new('RGBA', i.size); q = o.load()
    for y in range(420):
        for x in range(420):
            d = ((x - 210) ** 2 + (y - 210) ** 2) ** .5; f = max(0, min(1, (208 - d) / 46))
            q[x, y] = (*px[x, y], round(255 * f * max(0, min(1, (max(px[x, y]) - 96) / 90))))
    return webp(o, 86)
TABS = [('두 대화를 보면서 물을 때', 'shot-side', '다른 대화를 옆에 펴 두고 보면서 이어서 물어요.'),
    ('AI가 만든 문서를 바로 볼 때', 'shot-canvas', '문서가 대화 오른쪽에 바로 나타나요. 고칠 곳을 눌러서 말해요.'),
    ('답을 기다리다 질문이 떠오를 때', 'shot-queue', '적어 두면 줄을 서요. 답이 끝나면 차례로 보내요.'),
    ('답에서 한 부분만 궁금할 때', 'shot-ask', '끌어서 고르고 「이 부분 묻기」를 누르면 그 글을 붙여서 물어요.'),
    ('지난 이야기를 찾을 때', 'shot-find', 'Ctrl+F로 낱말을 찾고, 내가 한 질문으로 바로 가요.'),
    ('마음에 드는 답을 모을 때', 'shot-keeps', '별을 누르면 한곳에 모여요. 대화를 지워도 남아요.'),
    ('대화가 많아졌을 때', 'shot-tint', '여섯 가지 색을 붙이고 같은 색만 모아 봐요.')]
t = open(HERE + '/page.src.html', encoding='utf-8').read()
th = subprocess.run(['node', HERE + '/themes.cjs', P + '/face/app/registry.js'], capture_output=True, text=True, encoding='utf-8'); assert th.returncode == 0, th.stderr
td = [{'img': img(n, 1300, 78), 'alt': a + ' 쓰는 IRIS 화면', 'text': x} for a, n, x in TABS]
R = {'THEMES': th.stdout.strip(), 'TABDATA': json.dumps(td, ensure_ascii=False), 'TAB0': td[0]['img'], 'STAR:o': star(312, 606, 118), 'STAR:b': star(988, 576, 108), 'STAR:v': star(1264, 660, 100),
    'TABS': ''.join(f'<button type="button" role="tab" id="t{i}" aria-controls="tp">{a}</button>' for i, (a, _, _) in enumerate(TABS))}
for k, v in R.items(): t = t.replace('{{' + k + '}}', v)
t = re.sub(r'\{\{IMG:(\w+):(\d+)\}\}', lambda m: img(m[1], int(m[2])), t)
DATA = re.compile(r'data:([a-z]+)/([a-z0-9]+);base64,([A-Za-z0-9+/=]+)')
chars = ''.join(sorted(set(DATA.sub('', t)) | set(map(chr, range(32, 127)))))
def font(p, text=None):
    f = TTFont(p)
    if 'fvar' in f:
        from fontTools.varLib import instancer; f = instancer.instantiateVariableFont(f, {'wght': 700})
    o = subset.Options(); o.layout_features = ['kern', 'liga']; s = subset.Subsetter(o); s.populate(text=text or chars); s.subset(f)
    f.flavor = FLAVOR; b = io.BytesIO(); f.save(b); return b64(b.getvalue(), 'font/' + FLAVOR)
W = os.environ['LOCALAPPDATA'] + '/Microsoft/Windows/Fonts/'; W = W if os.path.exists(W + 'Pretendard-Bold.otf') else 'C:/Windows/Fonts/'
F = {'GB': font(HERE + '/fonts/GowunBatang-Bold-ks.ttf'), 'PT4': font(W + 'Pretendard-Regular.otf'), 'PT7': font(W + 'Pretendard-Bold.otf'),
    'CZ': font(P + '/manual/fonts/Cinzel-Variable.ttf', 'IRIS'), 'PS': font(P + '/manual/fonts/PinyonScript-Regular.ttf', 'First developed by HSJ, Edited by McKay')}
for k, v in F.items(): t = t.replace('{{FONT:' + k + '}}', v)
t = t.replace("format('woff2')", f"format('{FLAVOR}')")
left = set(re.findall(r'\{\{[^}]{1,30}\}\}', DATA.sub('', t))) - {'{{PDF}}'}; assert not left, left

dist = os.path.join(HERE, 'dist'); A = os.path.join(dist, 'a'); os.makedirs(A, exist_ok=True); used = set()
def out(m):
    raw = base64.b64decode(m[3]); n = hashlib.sha256(raw).hexdigest()[:12] + '.' + m[2]; used.add(n)
    with open(os.path.join(A, n), 'wb') as f: f.write(raw)
    return 'a/' + n
page = DATA.sub(out, t)
for n in os.listdir(A):
    if n not in used: os.remove(os.path.join(A, n))   # 지난번에 이 스크립트가 만든 것
open(os.path.join(dist, 'index.html'), 'w', encoding='utf-8').write(page.replace('{{PDF}}', 'iris-manual.pdf'))
shutil.copyfile(os.path.join(P, 'manual', 'IRIS-사용설명서.pdf'), os.path.join(dist, 'iris-manual.pdf'))
open(os.path.join(dist, '.vercelignore'), 'w', encoding='utf-8').write('.env*\n.gitignore\n.vercel\n')
desk = os.path.join(os.path.expanduser('~'), 'Desktop', 'IRIS-고도화판-업데이트-정리.html')
open(desk, 'w', encoding='utf-8').write(t.replace('{{PDF}}', 'IRIS-사용설명서.pdf'))  # 바탕화면의 설명서 PDF 를 가리킴
print('dist', sorted(os.listdir(dist)), len(used), '개 딸린 파일', FLAVOR)
print('desktop', desk)
