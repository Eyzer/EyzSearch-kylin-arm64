#!/usr/bin/env python3
"""生成系统托盘专用图标。

托盘区（麒麟任务栏）实际显示尺寸只有 22~24px。原先把应用图标 32x32.png
直接塞进去有三个毛病：内容贴满画布、边缘没有呼吸空间，缩到 24px 后
紫色块和外框糊成一片；渐变加像素字在这个尺寸全是噪点；圆角直接被切。

本脚本产出两张无字、留边、纯色渐变的托盘图标：
  tray.png      64x64  给 GTK 高质量缩放（首选）
  tray-32.png   32x32  备用 / 老版本 GTK
内容区占画布 84%，四周留透明边，这样在任何托盘高度下都不会顶到边缘。
"""
import os
import sys

from PIL import Image, ImageDraw

OUT = sys.argv[1] if len(sys.argv) > 1 else "."
SS = 8  # 超采样倍数


def draw(size: int) -> Image.Image:
    W = size * SS
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))

    # 内容区：留 8% 边距
    pad = int(W * 0.08)
    box = (pad, pad, W - pad, W - pad)
    r = int((W - 2 * pad) * 0.22)

    # 纵向渐变紫底
    grad = Image.new("RGBA", (1, W), (0, 0, 0, 0))
    top = (139, 92, 246)
    bot = (109, 40, 217)
    for y in range(W):
        t = y / max(1, W - 1)
        grad.putpixel(
            (0, y),
            (
                int(top[0] + (bot[0] - top[0]) * t),
                int(top[1] + (bot[1] - top[1]) * t),
                int(top[2] + (bot[2] - top[2]) * t),
                255,
            ),
        )
    grad = grad.resize((W, W))

    mask = Image.new("L", (W, W), 0)
    ImageDraw.Draw(mask).rounded_rectangle(box, radius=r, fill=255)
    img.paste(grad, (0, 0), mask)

    d = ImageDraw.Draw(img)
    # 放大镜：等高线宽，保证缩到 24px 后仍有 2px 以上实心
    cx = cy = W * 0.455
    rad = W * 0.185
    lw = max(2, int(W * 0.075))
    d.ellipse(
        [cx - rad, cy - rad, cx + rad, cy + rad],
        outline=(255, 255, 255, 255),
        width=lw,
    )
    a = rad * 0.72
    d.line(
        [cx + a, cy + a, W * 0.775, W * 0.775],
        fill=(255, 255, 255, 255),
        width=int(lw * 1.15),
    )
    # 手柄末端补圆，避免斜线截断成方头
    hr = int(lw * 1.15 / 2)
    d.ellipse(
        [W * 0.775 - hr, W * 0.775 - hr, W * 0.775 + hr, W * 0.775 + hr],
        fill=(255, 255, 255, 255),
    )

    return img.resize((size, size), Image.LANCZOS)


for size, name in ((64, "tray.png"), (32, "tray-32.png")):
    p = os.path.join(OUT, name)
    draw(size).save(p, "PNG", optimize=True)
    print(p, os.path.getsize(p), "bytes")
