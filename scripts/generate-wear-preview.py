"""Generate chooser previews from the tile's native layout, its pictures and bundled fonts."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent.parent
res = root / "wear/src/main/res"
mochi = Image.open(res / "drawable-nodpi/watch_mochi_hello_day.webp").convert("RGBA")
for rounded in (False, True):
    # Drawn at twice the size for smooth curves.
    image = Image.new("RGBA", (768, 768), (0, 0, 0, 0) if rounded else "black")
    draw = ImageDraw.Draw(image)
    if rounded:
        draw.ellipse((0, 0, 767, 767), fill="black")
    draw.arc((12, 12, 755, 755), 0, 360, fill="#2C3C32", width=24)
    draw.arc((12, 12, 755, 755), -90, -90 + 360 * 0.45, fill="#6DB6C6", width=24)

    def text(value, y, size, color, weight="Regular"):
        face = ImageFont.truetype(str(root / f"assets/fonts/WR-Sans-{weight}.ttf"), size)
        draw.text((384, y), value, font=face, fill=color, anchor="mm")

    portrait = mochi.resize((264, 264), Image.LANCZOS)
    image.paste(portrait, (252, 44), portrait)
    text("900 mL", 350, 96, "#FFF0CD", "Bold")
    text("45% of 2,000 mL", 426, 48, "#DFCFAE")
    draw.rounded_rectangle((120, 480, 648, 672), radius=96, fill="#C1DC9A")
    text("Log water", 576, 58, "#1F3322", "Bold")
    output = res / ("drawable-round-nodpi" if rounded else "drawable-nodpi")
    output.mkdir(parents=True, exist_ok=True)
    image.resize((384, 384), Image.LANCZOS).save(output / "tile_preview.png")
