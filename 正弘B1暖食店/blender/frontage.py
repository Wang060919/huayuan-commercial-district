"""B1 concourse, shopfront, joinery, threshold and entry graphics."""

from studio import *


def floor():
    assembly("01 · 暖食 / 石材地面")
    box(0, 4.65, -0.071, 9.58, 9.5, 0.08, joint, show="Z", step=0.18)
    for row in range(10):
        for col in range(10):
            box(
                (col - 4.5) * 0.94,
                (row + 0.5) * 0.94,
                -0.026,
                0.937,
                0.937,
                0.052,
                terrazzo if (row + col) % 5 else terrazzo2,
                0.002,
                0.063,
                show="XxYyZ",
            )
    box(0, 0.026, 0.0015, 9.4, 0.054, 0.004, brass, step=0.11)
    for side in (-1, 1):
        box(side * 1.405, 3.76, 0.002, 0.018, 7.52, 0.004, bronze, step=0.1)
        box(side * 1.46, 3.76, 0.002, 0.077, 7.52, 0.004, grain, step=0.1)
        box(side * 1.513, 3.76, 0.002, 0.01, 7.52, 0.004, brass, step=0.1)

    # Inlaid stone rondel. Its three steam strokes echo the door's lightbox.
    with frame(0, 3.721, 0.0025):
        mat = material("嵌铜石面", "997c59", 0.38, 0.42)
        cylinder(0, 0, 0, 0.601, 0.004, terrazzo2, 80)
        torus(0, 0, 0.001, 0.605, 0.0065, brass, 80, 6)
        torus(0, 0, 0.001, 0.565, 0.004, mat, 80, 6)
        for j in range(4):
            with frame(a=pi * 0.5 * j + pi * 0.25):
                for k in [-1, 1]:
                    with frame(0.516, 0.007 * k, 0.002, pi * 0.25 * k):
                        box(0, 0.0, 0, 0.069, 0.011, 0.003, bronze)
        with frame(0, 0, 0.003, tilt=-pi / 2):
            icon(0, 0, 0.066, 0.591, mat)
            text("N U A N    S H I", 0, 0, -0.334, 0.06, mat, "sans", 0.558, 0.0014, 1.13)


def shoji(x, y, sz, z=1.7, h=1.9):
    box(x, y, z, sz, 0.085, h, grain, 0.01)
    box(x, y - 0.047, z, sz - 0.11, 0.035, h - 0.11, cloth, 0.004, 0.12)
    for i in range(8):
        box(x + (i - 3.5) * (sz - 0.1) / 8, y - 0.081, z, 0.022, 0.03, h - 0.08, walnut, step=0.19)
    for i in range(6):
        box(x, y - 0.083, z + (i - 2.5) * (h - 0.09) / 6, sz, 0.032, 0.027, walnut, step=0.21)


def concourse():
    assembly("02 · 正弘 B1 / 连廊地坪")
    box(0, -4.52, -0.068, 24, 9.17, 0.07, joint, step=0.23, show="Z")
    for row in range(8):
        for col in range(20):
            x = (col - 9.5) * 1.18
            y = -(row + 0.5) * 1.12
            mat = slate if row in [0, 5] else (terrazzo2 if (col + row * 3) % 4 == 0 else terrazzo)
            box(x, y, -0.025, 1.175, 1.115, 0.05, mat, 0.003, 0.12 if abs(x) < 5.2 else 0.25, show="Z")
    for y in [-1.12, -6.72]:
        for off in [-0.038, 0.038]:
            box(0, y + off, 0.001, 23.6, 0.013, 0.003, brass, step=0.22)
    assembly("03 · 正弘 B1 / 灯槽及连廊")
    box(0, -4.4, 3.94, 24, 9.1, 0.14, plaster, step=0.22, show="z")
    for side in (-1, 1):
        box(side * 8.28, 0, 1.975, 6.81, 0.4, 4.05, slate, 0.015, 0.25)
        for i in range(3):
            shoji(side * (6.0 + i * 2.08), -0.17, 2, 1.61, 2.99)
        for x in (5.22, 9.89):
            box(side * x, -0.31, 1.95, 0.57, 0.75, 3.91, stone, 0.012, 0.12)
            box(side * x, -0.33, 0.21, 0.6, 0.77, 0.42, grain, 0.014, 0.09)
            box(side * x, -0.34, 0.442, 0.61, 0.79, 0.022, brass)
        box(side * 11.65, -4.5, 1.89, 0.3, 9.5, 3.8, grain, step=0.32)
    box(0, -8.99, 1.94, 23.6, 0.2, 4, grain, step=0.29)
    for i in range(-5, 6):
        with frame(i * 2.08, -8.81, a=pi):
            shoji(0, 0, 2.01, 1.68, 2.94)
            box(0, -0.055, 3.42, 2.08, 0.21, 0.27, stone, 0.008, 0.15)
            box(0, -0.149, 3.29, 2.06, 0.013, 0.035, strip)
    for y in (-1.2, -4.02, -7.1):
        box(0, y, 3.79, 23.7, 0.47, 0.15, lightstone, step=0.21)
        for dy in (-0.24, 0.24):
            box(0, y + dy, 3.81, 23.7, 0.045, 0.04, strip)
        for i in range(-4, 5):
            down(2.55 * i, y, 3.715, 39, 68)
        light("连廊漫反射", (0, y, 3.62), (0, y, 0), 210, 11.0, "fff4e8", 1.7)
    for s in [-1, 1]:
        light("邻铺灯箱", (s * 7, -0.95, 2.3), (s * 7, -4, 1.1), 136, 4.8, "ffd392", 1.1)
        light("门廊侧光", (s * 5.8, -5.9, 2.9), (s * 3, -0.1, 1.6), 112, 3.5, "c4d9f9", 2.2)
    for i in range(-2, 3):
        light("廊对面", (i * 3.4, -8.31, 2.31), (i * 3.4, -6, 0), 64, 2.5, "ffdcad", 1.0)
    # Exit of the underground accessible link, with double lift doors and landing marker.
    assembly("04 · 下行直梯 / 到达层")
    with frame(-6.92, -8.09, 0, pi):
        box(0, 0.2, 1.86, 3.64, 0.68, 3.75, stone, 0.025, 0.16)
        box(0, -0.16, 1.23, 2.22, 0.12, 2.47, rail, 0.014, 0.1)
        for s in [-1, 1]:
            box(s * 0.485, -0.232, 1.17, 0.962, 0.036, 2.334, steel, 0.003, 0.1)
            box(s * 1.056, -0.29, 1.23, 0.086, 0.13, 2.46, gold, 0.004)
        box(0, -0.27, 2.455, 2.19, 0.15, 0.08, bronze, 0.004)
        text("B1", 0, -0.17, 2.83, 0.24, brass, "bold", 0.74, 0.021)
        box(1.375, -0.154, 1.267, 0.23, 0.072, 0.45, rail, 0.02)
        cylinder(0, 0, -0.04, 0.01, 0.01, rail)
        text("↑", 1.375, -0.2, 1.29, 0.112, sign, "bold")
        light("电梯照明", (0, -1.4, 3.37), (0, 0, 1.45), 103, 2.3, "ffe8bf")


def facade():
    assembly("05 · 店面 / 洞石门套")
    # Deep splayed portal, with a floating bronze return at the jambs.
    for s in [-1, 1]:
        x = s * 4.5
        box(x, 0, 1.91, 0.68, 0.71, 3.82, stone, 0.018, 0.077)
        box(x, -0.03, 0.153, 0.736, 0.735, 0.31, slate, 0.008, 0.09)
        box(x, -0.031, 0.319, 0.751, 0.744, 0.027, brass, 0.004)
        for z in (1.04, 1.89, 2.74, 3.55):
            box(x, -0.358, z, 0.68, 0.008, 0.008, bronze)
        box(s * 4.13, -0.127, 1.75, 0.067, 0.55, 3.5, brass, 0.004, 0.14)
        box(s * 4.068, -0.146, 1.71, 0.071, 0.39, 3.43, grain, 0.003, 0.12)
        box(s * 3.996, -0.14, 1.385, 0.022, 0.314, 2.758, strip)
        light("竖向洗墙", (s * 3.976, -0.31, 1.36), (s * 3.34, -0.86, 1.22), 22, 2.6, "ffcd83", 0.08)
    box(0, 0, 3.687, 9.79, 0.85, 0.26, stone, 0.018, 0.11)
    box(0, -0.398, 3.546, 9.46, 0.13, 0.048, brass, 0.006)
    box(0, -0.21, 3.117, 8.29, 0.32, 0.86, soot, 0.012, 0.093)
    for j in range(-81, 82):
        box(j * 0.05, -0.392, 3.116, 0.033, 0.046, 0.846, grain, 0.003, step=0.22)
    for z in [2.69, 3.53]:
        box(0, -0.401, z, 8.25, 0.128, 0.045, bronze, 0.005, 0.21)
        box(0, -0.464, z, 0.0 + 8.24, 0.01, 0.013, gold, step=0.14)
    box(0, -0.122, 2.637, 8.22, 0.661, 0.101, walnut, 0.008, 0.12)
    box(0, -0.447, 2.625, 8.32, 0.081, 0.048, gold, 0.004, 0.15)
    for i in (-3.38, -2.13, -0.96, 0.96, 2.13, 3.38):
        down(i, -0.24, 2.59, 17, 86)
    assembly("06 · 暖食 / 立体招牌")
    # Sand-blasted, backlit lettering. The line icon and seal are original shapes.
    box(0, -0.433, 3.131, 3.07, 0.11, 0.789, soot, 0.016, 0.083)
    for z in [2.764, 3.498]:
        box(0, -0.495, z, 2.958, 0.016, 0.012, brass)
    for x in [-1.474, 1.474]:
        box(x, -0.496, 3.13, 0.012, 0.015, 0.746, brass)
    icon(-0.995, -0.531, 3.127, 0.525, sign)
    text("暖  食", 0.022, -0.526, 3.166, 0.493, sign, "serif", 1.27, 0.064, resolution=5)
    text("N U A N   S H I", 0.010, -0.522, 2.837, 0.058, gold, "bold", 1.4, 0.019)
    box(0.958, -0.523, 3.154, 0.219, 0.064, 0.408, verm, 0.019)
    for j, label in enumerate("正弘"):
        text(label, 0.958, -0.563, 3.248 - 0.188 * j, 0.143, sign, "serif", 0.167, 0.012, resolution=3)
    for s, label in [(-1, "一 碗 焖 饭"), (1, "一 盅 鲜 汤")]:
        text(label, 2.77 * s, -0.451, 3.122, 0.148, sign, "book", 1.39, 0.026, tracking=1.22, resolution=3)
        for side in (-1, 1):
            box(2.77 * s + 0.777 * side, -0.441, 3.126, 0.213, 0.022, 0.012, gold)
        light("木楣洗亮", (2.53 * s, -1.12, 3.564), (2.43 * s, -0.35, 3.165), 26, 2.1, "ffdfab", 0.14)
    for s in [-1, 1]:
        box(s * 4.50, -0.386, 1.91, 0.388, 0.062, 0.684, bronze, 0.022, 0.07)
        box(s * 4.50, -0.424, 1.91, 0.358, 0.021, 0.639, grain, 0.012, 0.064)
        text("B1", s * 4.5, -0.439, 2.048, 0.117, sign, "bold", 0.29, 0.009)
        box(s * 4.5, -0.443, 1.911, 0.237, 0.014, 0.008, brass)
        text("03", s * 4.5, -0.44, 1.77, 0.12, gold, "book", 0.3, 0.009)
    assembly("07 · 入口 / 铜饰玻璃门与窗")
    for side in [-1, 1]:
        # Open leaves travel in front of the sidelight. No invisible wall across the opening.
        for xm, w in [(1.955, 1.331), (3.315, 1.336)]:
            x = side * xm
            for z, h in [(2.516, 0.135), (0.132, 0.264)]:
                box(x, -0.031, z, w, 0.178, h, grain, 0.005, 0.1)
            box(x, -0.066, 0.258, w, 0.158, 0.039, brass, 0.004, 0.15)
            box(x, -0.005, 1.34, w - 0.02, 0.017, 2.19, glass, show="y")
            for z in (0.86, 0.896):
                box(x, -0.025, z, w, 0.006, 0.006, bronze)
        for x in [1.266, 2.629, 3.979]:
            box(x * side, -0.039, 1.283, 0.081, 0.18, 2.573, grain, 0.007, 0.11)
            box(x * side, -0.133, 1.283, 0.014, 0.011, 2.575, gold)
        # Sliding door in open position
        x = side * 1.829
        box(x, -0.18, 1.314, 1.215, 0.012, 2.508, glass, show="y")
        for k in (-1, 1):
            box(x + k * 0.59, -0.182, 1.328, 0.038, 0.061, 2.53, bronze, 0.003, 0.13)
        for z in (0.104, 2.525):
            box(x, -0.181, z, 1.205, 0.061, 0.113, bronze, 0.003, 0.13)
        for z in (0.688, 1.389):
            rod((1.363 * side, -0.18, z), (1.363 * side, -0.282, z), 0.014, gold)
        cylinder(1.363 * side, -0.278, 1.04, 0.017, 0.829, brass, 12)
        for i in range(7):
            y = 0.165
            box(side * (3.447 + i * 0.085), y, 1.383, 0.034, 0.151, 2.56, walnut, 0.004, 0.15)
    rod((-1.29, -0.109, 2.512), (1.29, -0.109, 2.512), 0.017, brass)
    for i in range(5):
        cx = (i - 2) * 0.475

        def wave(p, u, v):
            return (
                p[0],
                p[1] - 0.038 * sin(pi * u) * (0.5 + 0.5 * v) - 0.015 * sin(5 * pi * u + 0.41 * i + 0.3 * v),
                p[2] + 0.019 * (1 - v) * sin(tau * u + i * 0.32),
            )

        panel(cx, -0.105, 2.343, 0.463, 0.322, darkcloth if i == 2 else cloth, step=0.024, curve=wave)
        if i == 2:
            icon(cx, -0.168, 2.339, 0.196, white)
        else:
            for j in (-1, 1):
                box(cx + j * 0.137, -0.12, 2.498, 0.058, 0.05, 0.055, cloth, 0.004)
    # Textural band on the entry side of the clerestory.
    with frame(0, 0.28, 0, a=pi):
        box(0, 0, 2.908, 9.32, 0.27, 0.594, grain, 0.017, 0.145)
        text("慢 慢 吃   ·   暖 暖 走", 0, -0.143, 2.875, 0.151, gold, "serif", 2.8, 0.013)
        box(0, -0.135, 2.626, 8.68, 0.056, 0.018, strip)
    assembly("08 · 店外 / 等候与灯箱")
    for s in [-1, 1]:
        tree(3.82 * s, -0.815, 0, 1.14 if s < 0 else 1.34, 92 + s, 0)
        lantern(3.278 * s, -0.717, 2.105, 0.222, 3.58, 1.39, 9.0)
        rod((3.28 * s, -0.29, 3.58), (3.28 * s, -0.73, 3.58), 0.019, bronze)
    # A bench in the queue bay with brass cushions and timber slats.
    for xx in [-3.08, -1.815]:
        for yy in [-0.593, -0.941]:
            cylinder(xx, yy, 0.20, 0.032, 0.397, bronze, 14)
        box(xx, -0.765, 0.374, 0.081, 0.476, 0.072, grain, 0.011)
    for i in range(6):
        box(-2.43, -0.951 + i * 0.075, 0.438, 1.764, 0.067, 0.083, elm, 0.009, 0.12)
    for xx in [-2.933, -1.965]:
        box(xx, -0.776, 0.497, 0.49, 0.352, 0.055, leather, 0.026, 0.081, 2)
    with frame(2.03, -1.04, 0, -0.22):
        box(0, 0, 0.037, 0.742, 0.448, 0.074, rail, 0.021, 0.084)
        for s in [-1, 1]:
            box(s * 0.262, 0, 0.433, 0.049, 0.056, 0.786, brass, 0.004)
        with frame(0, 0, 1.018, tilt=-0.109):
            box(0, 0, 0, 0.779, 0.108, 1.217, walnut, 0.014, 0.088)
            box(0, -0.059, 0, 0.74, 0.013, 1.184, gold, 0.004)
            box(0, -0.071, 0, 0.722, 0.023, 1.16, pearl, 0.003, 0.08)
            text("本 日 暖 食", 0, -0.092, 0.469, 0.076, ink, "serif", 0.619, 0.002)
            panel(0, -0.086, 0.112, 0.608, 0.511, menu, (0.337, 0.068, 0.663, 0.931))
            text("番茄牛腩煲", -0.086, -0.093, -0.233, 0.06, ink, "bold", 0.394, 0.002)
            text("¥ 38", 0.226, -0.093, -0.233, 0.054, red, "bold", 0.138)
            box(0, -0.092, -0.30, 0.6, 0.003, 0.004, brass)
            text("招牌焖饭", -0.12, -0.093, -0.359, 0.046, ink, "bold", 0.325, 0.002)
            text("¥ 26", 0.226, -0.093, -0.359, 0.043, ink, "sans", 0.138)
            text("菌菇例汤", -0.12, -0.093, -0.46, 0.046, ink, "bold", 0.325, 0.002)
            text("¥ 12", 0.226, -0.093, -0.46, 0.043, ink, "sans", 0.138)
    light("店招柔光", (0, -1.34, 3.56), (0, -0.41, 3.15), 21, 3.0, "ffda9a", 0.21)
    light("店面地灯", (0, -0.72, 2.546), (0, -1.35, 0), 44, 2.0, "ffdaa3", 0.37)
