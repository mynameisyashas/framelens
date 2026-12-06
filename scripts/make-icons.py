"""Builds every icon size from design/icon-source.png (512x512, black F on transparent).

Run from the repo root:  python3 scripts/make-icons.py   (needs Pillow)
"""
from PIL import Image, ImageDraw, ImageOps

src = Image.open("design/icon-source.png").convert("RGBA")
mark = src.crop(src.getchannel("A").getbbox())  # the F with no margin


def fit(img, box):
    """Scales img to fit inside a box x box square, centred, keeping its shape."""
    w, h = img.size
    s = box / max(w, h)
    return img.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)


def recolour(img, rgb):
    out = Image.new("RGBA", img.size, rgb + (0,))
    out.putalpha(img.getchannel("A"))
    return out


def toolbar(size, rgb):
    # The F alone, nearly filling the square (the toolbar adds its own padding).
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    f = recolour(fit(mark, round(size * 0.94)), rgb)
    canvas.alpha_composite(f, ((size - f.width) // 2, (size - f.height) // 2))
    return canvas


def tile(size):
    # The F on a white rounded square, so it shows on light and dark pages
    # (chrome://extensions, install dialog, Web Store).
    big = 512
    canvas = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    pad = round(big * 0.0625)  # Web Store: 16px margin at 128px
    d = ImageDraw.Draw(canvas)
    d.rounded_rectangle([pad, pad, big - pad - 1, big - pad - 1], radius=round(big * 0.2), fill=(255, 255, 255, 255),
                        outline=(214, 218, 224, 255), width=round(big * 0.012))
    f = fit(mark, round(big * 0.56))
    canvas.alpha_composite(f, ((big - f.width) // 2, (big - f.height) // 2))
    return canvas.resize((size, size), Image.LANCZOS)


for size in (16, 32, 48, 128):
    tile(size).save(f"static/icons/icon{size}.png")
for size in (16, 32):
    toolbar(size, (0, 0, 0)).save(f"static/icons/toolbar-black-{size}.png")
    toolbar(size, (255, 255, 255)).save(f"static/icons/toolbar-white-{size}.png")
print("icons written to static/icons/")
