"""產生 LINE 官方帳號圖文選單圖片（2500 x 1686，大型 6 格）

用法：python make_richmenu.py
需要：Pillow（pip install pillow），以及 Windows 內建的微軟正黑體
輸出：同資料夾的 richmenu.png
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

W, H = 2500, 1686
COLS, ROWS = 3, 2
GAP = 14
BG = "#f6f3ec"
BRAND = "#0f5e5a"
ACCENT = "#d9682b"

TILES = [
    ("3 分鐘看懂", "防災型都更是什麼", BRAND),
    ("我們社區", "耐震評估與條件", BRAND),
    ("迷思破解", "10 題是非題", BRAND),
    ("說出想法", "2 分鐘問卷", ACCENT),
    ("說明會", "時間地點・報名", BRAND),
    ("匿名提問", "想問什麼都可以", BRAND),
]

FONT_DIR = Path("C:/Windows/Fonts")
bold = ImageFont.truetype(str(FONT_DIR / "msjhbd.ttc"), 150)
reg = ImageFont.truetype(str(FONT_DIR / "msjh.ttc"), 84)
num = ImageFont.truetype(str(FONT_DIR / "msjhbd.ttc"), 70)

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)
tw = (W - GAP * (COLS + 1)) / COLS
th = (H - GAP * (ROWS + 1)) / ROWS

for i, (title, sub, color) in enumerate(TILES):
    c, r = i % COLS, i // COLS
    x0 = GAP + c * (tw + GAP)
    y0 = GAP + r * (th + GAP)
    d.rounded_rectangle([x0, y0, x0 + tw, y0 + th], radius=48, fill=color)
    cx = x0 + tw / 2
    # 序號圓點
    d.ellipse([cx - 60, y0 + 120, cx + 60, y0 + 240], fill="#ffffff")
    d.text((cx, y0 + 180), str(i + 1), font=num, fill=color, anchor="mm")
    d.text((cx, y0 + th / 2 + 60), title, font=bold, fill="#ffffff", anchor="mm")
    d.text((cx, y0 + th / 2 + 210), sub, font=reg, fill="#ffffff", anchor="mm")

out = Path(__file__).with_name("richmenu.png")
img.save(out, optimize=True)
print(f"已產生 {out}（{out.stat().st_size // 1024} KB）")
