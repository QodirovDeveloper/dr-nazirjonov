"""Android launcher icons and splash screens from the logo files in assets/app-icon/.

Run from the project root after `npx cap add android` (or after changing the logo):
    python scripts/make_app_icons.py

Sources (assets/app-icon/):
- android-mipmap-<dpi>-<px>.png  ready-made square icons, used as they are (ic_launcher.png)
- app-icon-1024.png               the master: round icons, adaptive foreground, splash
- play-store-512.png              for the Play Store listing only (not used here)
"""
from pathlib import Path
from PIL import Image, ImageDraw

SRC = Path('assets/app-icon')
RES = Path('android/app/src/main/res')
SPLASH_BG = (18, 59, 104)      # #123b68, the app's --primary
ADAPTIVE_BG = '#01528C'        # the logo's own edge colour, seen only around the adaptive mask
DPI = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}

master = Image.open(SRC / 'app-icon-1024.png').convert('RGBA')


def fit(img: Image.Image, px: int) -> Image.Image:
    return img if img.size == (px, px) else img.resize((px, px), Image.LANCZOS)


def round_icon(img: Image.Image) -> Image.Image:
    """Circle crop with a smooth edge (mask drawn 4x larger, then shrunk)."""
    s = img.width
    mask = Image.new('L', (s * 4, s * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, s * 4 - 1, s * 4 - 1), fill=255)
    out = img.copy()
    out.putalpha(mask.resize((s, s), Image.LANCZOS))
    return out


for dpi, px in DPI.items():
    folder = RES / f'mipmap-{dpi}'
    ready = SRC / f'android-mipmap-{dpi}-{px}.png'
    square = Image.open(ready).convert('RGBA') if ready.exists() else fit(master, px)
    fit(square, px).save(folder / 'ic_launcher.png')
    round_icon(fit(master, px * 4).resize((px, px), Image.LANCZOS)).save(folder / 'ic_launcher_round.png')
    # Adaptive icon (Android 8+): 108dp layer, only the inner 72dp shows through the launcher's mask.
    # The whole logo fills that 72dp window; the cross and the N stay inside the 66dp safe circle.
    canvas = round(px * 108 / 48)
    window = round(px * 72 / 48)
    fg = Image.new('RGBA', (canvas, canvas), (0, 0, 0, 0))
    off = (canvas - window) // 2
    fg.paste(fit(master, window), (off, off))
    fg.save(folder / 'ic_launcher_foreground.png')

(RES / 'values/ic_launcher_background.xml').write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
    f'    <color name="ic_launcher_background">{ADAPTIVE_BG}</color>\n</resources>\n',
    encoding='utf-8')

# Splash images: navy screen with the logo in the middle; each file keeps its size.
for p in RES.glob('drawable*/splash.png'):
    w, h = Image.open(p).size
    img = Image.new('RGB', (w, h), SPLASH_BG)
    s = round(min(w, h) * 0.42)
    logo = fit(master, s)
    corners = Image.new('L', (s * 4, s * 4), 0)
    ImageDraw.Draw(corners).rounded_rectangle((0, 0, s * 4 - 1, s * 4 - 1), radius=s * 4 * 0.22, fill=255)
    logo.putalpha(corners.resize((s, s), Image.LANCZOS))
    img.paste(logo, ((w - s) // 2, (h - s) // 2), logo)
    img.save(p)

print('launcher icons, adaptive icon and splash written')
