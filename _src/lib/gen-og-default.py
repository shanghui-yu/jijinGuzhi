# /// script
# requires-python = ">=3.10"
# dependencies = ["Pillow==12.3.0", "fonttools[woff]==4.66.1", "Brotli==1.2.0"]
# ///
"""Rerun from any directory: uv run _src/lib/gen-og-default.py.

Alternatively run with Python containing Pillow and fonttools[woff].
The normal site build uses the checked-in PNG and needs neither dependency.
"""
from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SCALE = 2
BACKGROUND, GREEN, ACCENT = "#f6f7f2", "#183d30", "#d19a4f"
font = TTFont(ROOT / "assets/fonts/sora-latin-var.woff2")
font = instantiateVariableFont(font, {"wght": 600})
font.flavor = None
font_bytes = BytesIO()
font.save(font_bytes)


def sora(size):
    return ImageFont.truetype(BytesIO(font_bytes.getvalue()), size * SCALE)


image = Image.new("RGB", (1200 * SCALE, 630 * SCALE), BACKGROUND)
draw = ImageDraw.Draw(image)


def text(x, y, value, size, color=GREEN):
    draw.text((x * SCALE, y * SCALE), value, font=sora(size), fill=color, anchor="lt")


text(80, 78, "Holdings Vista —", 34)
draw.rectangle((80 * SCALE, 156 * SCALE, 168 * SCALE, 162 * SCALE), fill=ACCENT)
text(80, 207, "Free finance", 66)
text(80, 291, "calculators with", 66)
text(80, 375, "the math shown", 66)
draw.rectangle((80 * SCALE, 493 * SCALE, 1120 * SCALE, 496 * SCALE), fill=ACCENT)

output = ROOT / "assets/og-default.png"
image.resize((1200, 630), Image.Resampling.LANCZOS).save(output, optimize=True)
print("Generated assets/og-default.png (1200×630, Sora).")
