"""Draws the Android launcher icons and splash screens from the app's pulse mark (ui/Icon.tsx Spike).

Run from the project root after `npx cap add android`:  python scripts/make_app_icons.py
Navy background (#123b68, --primary) with the white pulse line.
"""
from pathlib import Path
from PIL import Image, ImageDraw

RES = Path('android/app/src/main/res')
NAVY = (18, 59, 104, 255)
WHITE = (255, 255, 255, 255)
# Spike path "M1 10h7l2.5-8 4 15 2.6-7H29" in a 30x18 box.
PULSE = [(1, 10), (8, 10), (10.5, 2), (14.5, 17), (17.1, 10), (29, 10)]
SS = 4  # draw 4x larger, then shrink: smooth edges


def mark(img: Image.Image, cx: float, cy: float, width: float, stroke: float) -> None:
    """Pulse line centred at (cx, cy), `width` px wide."""
    k = width / 28
    pts = [(cx + (x - 15) * k, cy + (y - 9.5) * k) for x, y in PULSE]
    ImageDraw.Draw(img).line(pts, fill=WHITE, width=round(stroke), joint='curve')
    r = stroke / 2
    d = ImageDraw.Draw(img)
    for x, y in (pts[0], pts[-1]):
        d.ellipse((x - r, y - r, x + r, y + r), fill=WHITE)


def icon(size: int, round_: bool = False, fg_only: bool = False, safe: float = 1.0) -> Image.Image:
    big = size * SS
    img = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    if not fg_only:
        d = ImageDraw.Draw(img)
        if round_:
            d.ellipse((0, 0, big - 1, big - 1), fill=NAVY)
        else:
            d.rounded_rectangle((0, 0, big - 1, big - 1), radius=big * 0.22, fill=NAVY)
    w = big * 0.58 * safe
    mark(img, big / 2, big / 2, w, stroke=w * 0.085)
    return img.resize((size, size), Image.LANCZOS)


def splash(w: int, h: int) -> Image.Image:
    s = 2
    img = Image.new('RGBA', (w * s, h * s), NAVY)
    mw = min(w, h) * s * 0.30
    mark(img, w * s / 2, h * s / 2, mw, stroke=mw * 0.085)
    return img.resize((w, h), Image.LANCZOS).convert('RGB')


LEGACY = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
for dpi, px in LEGACY.items():
    folder = RES / f'mipmap-{dpi}'
    icon(px).save(folder / 'ic_launcher.png')
    icon(px, round_=True).save(folder / 'ic_launcher_round.png')
    # Adaptive foreground: 108dp canvas, the mark kept inside the 66dp safe zone.
    fg = round(px * 108 / 48)
    icon(fg, fg_only=True, safe=66 / 108).save(folder / 'ic_launcher_foreground.png')

# Splash images: keep each file's size.
for p in RES.glob('drawable*/splash.png'):
    w, h = Image.open(p).size
    splash(w, h).save(p)

(RES / 'values/ic_launcher_background.xml').write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#123B68</color>\n</resources>\n',
    encoding='utf-8')
print('icons and splash written')
