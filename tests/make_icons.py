import sys
from PIL import Image, ImageDraw
out = sys.argv[1]
S = 512
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
# Shield shape
shield = [(256, 30), (450, 100), (450, 250), (420, 360), (256, 482), (92, 360), (62, 250), (62, 100)]
d.polygon(shield, fill=(31, 111, 235, 255))
inner = [(256, 78), (406, 132), (406, 250), (382, 340), (256, 434), (130, 340), (106, 250), (106, 132)]
d.polygon(inner, fill=(23, 88, 194, 255))
# Check mark
d.line([(170, 262), (232, 324), (350, 190)], fill=(255, 255, 255, 255), width=46, joint="curve")
for r in (16, 32, 48, 128):
    img.resize((r, r), Image.LANCZOS).save(f"{out}/icon{r}.png")
print("icons ok")
