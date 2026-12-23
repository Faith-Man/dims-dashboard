#!/usr/bin/env python3
"""Living Emblem share preview (1200x630), royal blue and gold, Dominion1st emblem + teaching title.
Usage: python3 scripts/make-emblem-og.py <TEACHING-ID> "<Title>" ["<Series>"]
       python3 scripts/make-emblem-og.py default "Living Emblem" "YARATHEKE"
Writes yaratheke/emblem/og/<id>.png. Test site only (Dominion1st approved 2026-12-23)."""
import sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 1200, 630
GOLD, GOLD2, INK = (231, 192, 104), (255, 241, 196), (250, 246, 236)
SERIF = '/usr/share/fonts/truetype/crosextra/Caladea-Bold.ttf'
SANS = '/usr/share/fonts/truetype/google-fonts/Poppins-Medium.ttf'

def wrap(draw, text, font, width):
    words, lines, cur = text.split(), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if draw.textlength(t, font=font) <= width: cur = t
        else:
            if cur: lines.append(cur)
            cur = w
    if cur: lines.append(cur)
    return lines

def main(tid, title, series=''):
    img = Image.new('RGB', (W, H), (7, 18, 38))
    # royal blue radial glow behind the emblem
    glow = Image.new('L', (W, H), 0); g = ImageDraw.Draw(glow)
    g.ellipse((30, -20, 640, 650), fill=255)
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    img = Image.composite(Image.new('RGB', (W, H), (29, 61, 140)), img, glow)
    d = ImageDraw.Draw(img)
    # gold frame
    d.rectangle((14, 14, W - 15, H - 15), outline=GOLD, width=3)
    d.rectangle((24, 24, W - 25, H - 25), outline=(120, 96, 44), width=1)
    # gold halo + emblem
    halo = Image.new('L', (W, H), 0); ImageDraw.Draw(halo).ellipse((95, 70, 545, 520), fill=170)
    halo = halo.filter(ImageFilter.GaussianBlur(40))
    img = Image.composite(Image.new('RGB', (W, H), (190, 150, 70)), img, halo)
    d = ImageDraw.Draw(img)
    d.ellipse((92, 67, 548, 523), outline=GOLD, width=2)
    logo = Image.open(os.path.join(ROOT, 'yaratheke/emblem/dominion1st-emblem-720.webp')).convert('RGBA').resize((420, 420), Image.LANCZOS)
    img.paste(logo, (110, 85), logo)
    # text column
    x, colw = 610, 540
    small = ImageFont.truetype(SANS, 24)
    d.text((x, 118), 'YARATHĒKĒ™ · LIVING EMBLEM', font=small, fill=GOLD)
    d.line((x, 158, x + 120, 158), fill=GOLD, width=2)
    size = 64
    while size > 36:
        tf = ImageFont.truetype(SERIF, size)
        lines = wrap(d, title, tf, colw)
        if len(lines) <= 3: break
        size -= 4
    y = 186
    for ln in lines[:3]:
        d.text((x + 2, y + 3), ln, font=tf, fill=(0, 0, 0))
        d.text((x, y), ln, font=tf, fill=GOLD2)
        y += int(size * 1.18)
    if series:
        d.text((x, y + 14), series.upper(), font=ImageFont.truetype(SANS, 26), fill=GOLD)
    d.text((x, H - 96), 'Dominion1st™ · Teaching by H. Michael Daniels', font=ImageFont.truetype(SANS, 22), fill=INK)
    out = os.path.join(ROOT, 'yaratheke/emblem/og', tid + '.png')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    img.save(out, 'PNG')
    print(out, img.size)

if __name__ == '__main__':
    main(*sys.argv[1:4])
