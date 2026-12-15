"""캠퍼스 3D 건물 이름판 그림(우정1관·우정2관·아름관·학습관)을 글꼴로 그린다(2026-12-15, 사용자 사진 p1·p5·q1·q4·36).

사진 속 글자가 수십 픽셀이라 잘라 쓰면 뭉개져서, 글자 내용·줄 배치·글자 크기 비율·색만 사진에서 재고 글자 모양은
WenQuanYi Zen Hei(고딕)로 그린다. 실제 간판 글꼴과는 다르다. 본관 문장·이름 글자(logo-main*.png)는 사진에서 갈라 낸 것이라 여기서 만들지 않는다.
    python3 scripts/rotate-art/campus_signs.py   → public/campus3d/sign-*.png
"""
import os
from PIL import Image, ImageDraw, ImageFont

FONT = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'campus3d')


def text_img(text, size, fill, track=0.0, bold=0.05):
    f = ImageFont.truetype(FONT, size)
    sw = max(1, round(size * bold))                        # 사진의 간판 글자는 굵어서 획을 둘러 굵게 한다
    ws = [f.getbbox(ch)[2] - f.getbbox(ch)[0] if ch != ' ' else size * 0.3 for ch in text]
    w = int(sum(ws) + track * size * (len(text) - 1)) + 8 + 2 * sw
    asc, desc = f.getmetrics()
    im = Image.new('RGBA', (w, asc + desc + 8 + 2 * sw), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    x = 4.0 + sw
    for ch, cw in zip(text, ws):
        if ch != ' ':
            d.text((x - f.getbbox(ch)[0], 4 + sw), ch, font=f, fill=fill, stroke_width=sw, stroke_fill=fill)
        x += cw + track * size
    return im.crop(im.getbbox())


def stack(lines, gap, align='left', pad=6, bg=None):
    W = max(im.width for im in lines) + 2 * pad
    H = sum(im.height for im in lines) + gap * (len(lines) - 1) + 2 * pad
    out = Image.new('RGBA', (W, H), bg or (0, 0, 0, 0))
    y = pad
    for im in lines:
        x = pad if align == 'left' else (W - im.width) // 2
        out.alpha_composite(im, (x, y))
        y += im.height + gap
    return out


def fit_width(im, w):
    return im.resize((w, max(1, round(im.height * w / im.width))), Image.LANCZOS)


def main():
    # 우정1관(사진 p1·q4): 짙은 청동색 한글 한 줄(글자 사이가 넓다) + 아래 흰빛 영문, 영문 폭은 한글 폭과 거의 같고 글자 키는 약 0.36배
    kr = text_img('우정1관', 400, (78, 64, 50, 255), track=0.55)
    en = fit_width(text_img('Ivan Dorm for Boys', 200, (196, 208, 216, 255)), int(kr.width * 0.97))
    stack([kr, en], gap=40).save(os.path.join(OUT, 'sign-dorm1.png'))
    # 우정2관(사진 p5): 금색 한글 + 흰 영문, 영문 폭은 한글의 0.86배
    kr = text_img('우정2관', 400, (176, 146, 82, 255), track=0.35)
    en = fit_width(text_img('Ivan Dorm for Boys', 200, (220, 224, 226, 255)), int(kr.width * 0.86))
    stack([kr, en], gap=30).save(os.path.join(OUT, 'sign-dorm2.png'))
    # 아름관(사진 q1): 금색 한글. 아래 작은 영문 줄은 사진 해상도로 읽히지 않아 넣지 않는다
    text_img('아름관', 400, (190, 156, 84, 255), track=0.3).save(os.path.join(OUT, 'sign-areum.png'))
    # 학습관 현관 판(사진 36): 연회보라 판(156,157,173)에 금색 한글 + 흰 영문, 판 가로:세로 = 262:123, 한글 키 = 판 높이의 약 0.5
    W, H = 1048, 492
    board = Image.new('RGBA', (W, H), (156, 157, 173, 255))
    d = ImageDraw.Draw(board)
    d.rectangle((0, 0, W - 1, H - 1), outline=(120, 120, 132, 255), width=10)
    kr = text_img('학습관', 230, (214, 182, 88, 255), track=0.35)
    en = text_img('Study Hall', 110, (236, 244, 246, 255))
    board.alpha_composite(kr, ((W - kr.width) // 2, 50))
    board.alpha_composite(en, ((W - en.width) // 2, 50 + kr.height + 60))
    board.save(os.path.join(OUT, 'sign-study.png'))
    for n in ('dorm1', 'dorm2', 'areum', 'study'):
        im = Image.open(os.path.join(OUT, f'sign-{n}.png'))
        print(n, im.size, round(im.height / im.width, 4))


if __name__ == '__main__':
    main()
