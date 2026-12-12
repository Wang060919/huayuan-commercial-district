"""Service desk, open kitchen, pass, lit menu rail and shelves."""

from tableware import *

milkglass = material("玉色小砖", "adc1ac", 0.27)
eggshell = material("乳色小砖", "e6dbc5", 0.29)
teal = material("墨绿色漆", "193d38", 0.32, 0.16)
counter = swatch("象牙白台面", "sandstone", (0.84, 0.84), 0.245, 0.0008, 1.03)
screenlit = material("核销屏背景", "133331", 0.42, glow=0.32)
digital = material("核销屏字", "c5fff3", 0.41, glow=1.25)
poppy = material("茱萸红", "a9281d", 0.53)
iron = material("发黑金属", "403b35", 0.23, 0.58)
cupboard = material("不锈钢柜", "949a97", 0.37, 0.63)
chalice = material("桃色釉", "bb6f4d", 0.26)
bambooMat = swatch("蒸笼竹篾", "elm", (0.65, 0.32), 0.56, 0.001, 1.0, "fbca85")


def rounded(x, y, z, w, d, h, r, mat, n=7):
    """A true radius around the four corners of a vertical extrusion."""
    with frame(x, y, z):
        box(0, 0, 0, w - 2 * r, d, h, mat, step=0.075, show="yYzZ")
        box(0, 0, 0, w, d - 2 * r, h, mat, step=0.075, show="xX")
        for sign in (-1, 1):
            box(sign * (w - r) * 0.5, 0, 0, r, d - 2 * r, h, mat, step=0.075, show="zZ")
        for j in range(4):
            with frame((w * 0.5 - r) * [1, -1, -1, 1][j], (d * 0.5 - r) * [1, 1, -1, -1][j], a=j * pi / 2):
                lathe(0, 0, 0, [(r, (k / 4 - 0.5) * h) for k in range(5)], mat, n, arc=pi / 2)
                for sign in (-1, 1):
                    verts = [(0, 0, h * sign * 0.5)] + [
                        (r * cos(pi * k * 0.5 / n), r * sin(pi * k * 0.5 / n), h * sign * 0.5) for k in range(n + 1)
                    ]
                    add(mat, verts, [tuple(range(n + 2))[::sign]], [(v[0], v[1]) for v in verts])


def till(x, y, z):
    with frame(x, y, z):
        box(0, 0, 0.019, 0.275, 0.22, 0.038, rail, 0.014)
        box(0, 0, 0.038, 0.181, 0.184, 0.023, steel, 0.008)
        with frame(0, 0.025, 0.136, tilt=-0.213):
            box(0, 0, 0, 0.096, 0.055, 0.194, rail, 0.011)
            box(0, -0.031, 0.004, 0.055, 0.011, 0.153, bronze, 0.005)
        with frame(0, 0.015, 0.272, tilt=-0.19):
            box(0, 0, 0, 0.424, 0.062, 0.285, rail, 0.021, 0.057, 3)
            box(0, -0.032, 0, 0.4, 0.014, 0.259, silver, 0.006, 0.063)
            box(0, -0.041, 0, 0.377, 0.006, 0.233, screenlit, 0.002, 0.052)
            box(-0.168, -0.046, 0, 0.005, 0.003, 0.181, mint)
            icon(-0.092, -0.049, 0.012, 0.083, mint)
            text("到店核销", 0.061, -0.047, 0.033, 0.034, digital, "sans", 0.175, 0.0008)
            text("CHECK IN", 0.061, -0.047, -0.013, 0.014, white, "latin", 0.156)
            box(0.055, -0.046, -0.059, 0.159, 0.002, 0.004, brass)
            # Reverse side faces staff, with rows of ticket buttons.
            box(0, 0.036, 0, 0.39, 0.012, 0.25, silver, 0.004)
            box(0, 0.043, 0, 0.376, 0.003, 0.232, screenlit)
            for i in range(3):
                for j in range(5):
                    box(0.067 * (j - 2), 0.046, 0.06 * (i - 1), 0.061, 0.002, 0.046, [white, mint, brass][i])
        with frame(0.363, 0.016, 0, a=-0.169):
            rounded(0, 0, 0.068, 0.164, 0.201, 0.136, 0.022, rubber)
            box(0, -0.006, 0.138, 0.15, 0.176, 0.012, silver, 0.005)
            box(0, 0.018, 0.146, 0.114, 0.018, 0.006, black)
            with frame(0, 0.015, 0.182, tilt=0.3):
                box(0, 0, 0, 0.074, 0.002, 0.081, white)
                for j in range(6):
                    box(0, -0.0016, 0.01 * j - 0.021, 0.055, 0.001, 0.002, ink)
            box(0.036, -0.107, 0.09, 0.02, 0.016, 0.009, mint, 0.002)


def reception():
    """Warm timber check-in counter to the right of the arrival route."""
    assembly("16 · 迎宾 / 核销台", service="checkin")
    with frame(2.065, 1.043, 0, a=-1.29):
        rounded(0, 0, 0.084, 1.38, 0.588, 0.164, 0.155, soot)
        rounded(0, 0, 0.157, 1.41, 0.624, 0.033, 0.154, brass)
        rounded(0, 0, 0.546, 1.462, 0.669, 0.751, 0.148, walnut)
        for i in range(-12, 13):
            cylinder(i * 0.047, -0.33, 0.543, 0.019, 0.736, elm, 9)
        for side in [-1, 1]:
            for j in range(5):
                a = -pi * 0.5 + (j + 1) * 0.285
                cylinder(side * (0.583 + 0.145 * cos(a)), -0.187 + 0.145 * sin(a), 0.542, 0.019, 0.735, elm, 10)
            for j in range(8):
                cylinder(side * 0.726, -0.165 + j * 0.047, 0.542, 0.019, 0.735, elm, 9)
        rounded(0, 0, 0.903, 1.532, 0.742, 0.039, 0.169, brass)
        rounded(0, 0, 0.945, 1.565, 0.773, 0.063, 0.169, counter)
        box(0, -0.358, 0.535, 0.688, 0.052, 0.364, grain, 0.021, 0.073, 2)
        box(0, -0.392, 0.535, 0.653, 0.024, 0.333, teal, 0.011, 0.07)
        text("取 号  ·  核 销", 0, -0.412, 0.574, 0.09, sign, "serif", 0.512, 0.009)
        text("WELCOME", 0, -0.41, 0.448, 0.027, gold, "latin", 0.301, 0.005, 1.27)
        box(0, -0.31, 0.865, 1.154, 0.044, 0.027, strip)
        light("台面照明", (0, -0.441, 0.881), (0, -0.38, 0.28), 3.5, 1.2, "ffdb9c", 0.064)
        till(0.049, 0.017, 0.979)
        vase(-0.503, -0.043, 0.977, 0.971, 0)
        with frame(0.608, -0.071, 0.977, a=-0.1):
            cylinder(0, 0, 0.009, 0.069, 0.018, rail, 20, bevel=0.005)
            lathe(
                0,
                0,
                0,
                [(0.061, 0.016), (0.059, 0.041), (0.051, 0.058), (0.044, 0.069), (0.019, 0.082), (0.008, 0.084)],
                brass,
                24,
            )
            cylinder(0, 0, 0.091, 0.006, 0.018, bronze)
            cylinder(0, 0, 0.101, 0.017, 0.007, chrome, 18, bevel=0.002)
        light("迎宾前光", (-0.35, -1.66, 2.68), (0, -0.1, 0.9), 21, 1.4, "fff1d6", 0.68)
    # Tall bonsai and the hanging guide sign repeat the warm food icon.
    tree(4.035, 1.005, 0, 1.384, 917)
    assembly("20 · 迎宾 / 吊牌")
    for s in [-1, 1]:
        cylinder(2.321 + s * 0.349, 1.308, 2.815, 0.009, 0.817, bronze)
    for direction in [0, pi]:
        with frame(2.321, 1.308, 2.388, direction):
            if not direction:
                box(0, 0, 0, 1.041, 0.071, 0.324, grain, 0.022, 0.115)
            box(0, -0.04, 0, 0.996, 0.022, 0.282, brass, 0.007)
            box(0, -0.054, 0, 0.967, 0.008, 0.257, teal, 0.004, 0.101)
            text("到 店 核 销", 0, -0.068, 0, 0.127, sign, "book", 0.831, 0.009)


def tile_wall(x, y, z, w, h, nx, nz, materials, seed=10):
    rr = random.Random(seed)
    box(x, y + 0.018, z, w, 0.061, h, joint, step=0.216, show="y")
    for j in range(nz):
        for i in range(nx):
            xx = x + w * ((i + 0.5) / nx - 0.5)
            zz = z + h * ((j + 0.5) / nz - 0.5)
            box(
                xx,
                y - 0.014,
                zz,
                w / nx - 0.0045,
                0.025,
                h / nz - 0.0045,
                rr.choice(materials),
                0.004,
                0.139,
                show="yxXzZ",
            )


def steamer(x, y, z, n=3, r=0.157):
    with frame(x, y, z):
        for j in range(n):
            h = 0.09 * j
            cylinder(0, 0, h + 0.048, r, 0.089, bambooMat, 28, bevel=0.005)
            for dz in [0.013, 0.083]:
                cylinder(0, 0, h + dz, r + 0.002, 0.01, oak, 28)
            for k in [-1, 1]:
                box(k * 0.04, -r + 0.003, h + 0.047, 0.012, 0.009, 0.036, bronze, 0.003)
        cylinder(0, 0, 0.09 * n + 0.018, r + 0.005, 0.037, elm, 32, bevel=0.004)
        cylinder(0, 0, 0.09 * n + 0.039, r - 0.015, 0.006, bambooMat, 28)
        with frame(0, 0, 0.09 * n + 0.039, tilt=pi / 2):
            lathe(0, 0, 0, [(0.034, -0.009), (0.034, 0.009)], walnut, 16, arc=pi)


def claypot(x, y, z, r=0.154, mat=glaze):
    h = r * 0.97
    with frame(x, y, z):
        lathe(
            0,
            0,
            0,
            [
                (a * r, b * h)
                for a, b in [(0.61, 0), (0.74, 0.061), (0.984, 0.42), (1, 0.827), (0.908, 0.924), (0.94, 1)]
            ],
            mat,
            26,
            cap=True,
        )
        cylinder(0, 0, h, r, 0.018, soya, 28, bevel=0.005)
        pill(0, 0, h + 0.007, r * 0.919, r * 0.919, h * 0.338, mat, 26, 9)
        cylinder(0, 0, h * 1.413, 0.025, 0.04, soya, 16, bevel=0.007)
        for side in [-1, 1]:
            torus(r * side, 0, h * 0.794, 0.041, 0.01, soya, 16, 6, 1.26)


def kettle(x, y, z):
    with frame(x, y, z):
        cylinder(0, 0, 0.196, 0.157, 0.392, cupboard, 32, bevel=0.016)
        cylinder(0, 0, 0.022, 0.167, 0.044, rail, 32, bevel=0.009)
        cylinder(0, 0, 0.402, 0.17, 0.063, rail, 28, bevel=0.015)
        box(0, 0, 0.448, 0.112, 0.039, 0.05, rail, 0.018, seg=2)
        for i in [-1, 1]:
            box(i * 0.16, 0, 0.313, 0.081, 0.128, 0.044, rubber, 0.014)
        rod((0, -0.138, 0.114), (0, -0.217, 0.114), 0.019, chrome)
        cylinder(0, -0.215, 0.114, 0.018, 0.075, chrome)
        box(0, -0.22, 0.168, 0.048, 0.041, 0.044, red, 0.009)
        box(0, -0.163, 0.242, 0.091, 0.016, 0.061, ink, 0.004)
        text("热 茶", 0, -0.176, 0.242, 0.032, white, "bold", 0.078)


def shelf(x, y):
    with frame(x, y, 0):
        box(0, 0.233, 1.562, 1.317, 0.578, 3.116, grain, 0.011, 0.144)
        box(0, -0.062, 1.667, 1.148, 0.038, 2.867, jade2, 0.011, 0.13)
        box(0, -0.293, 0.517, 1.317, 0.463, 1.023, walnut, 0.017, 0.132)
        for side in [-1, 1]:
            box(side * 0.608, -0.177, 1.552, 0.108, 0.799, 3.099, grain, 0.012, 0.127)
            box(side * 0.608, -0.576, 1.547, 0.032, 0.031, 3.082, brass)
            box(side * 0.29, -0.538, 0.54, 0.562, 0.045, 0.884, grain, 0.007, 0.114)
            box(side * 0.082, -0.578, 0.611, 0.02, 0.031, 0.221, brass, 0.004)
        for i, z in enumerate([1.047, 1.675, 2.302, 2.952]):
            box(0, -0.297, z, 1.157, 0.495, 0.063, oak, 0.009, 0.105)
            box(0, -0.548, z, 1.16, 0.014, 0.012, brass)
            if i > 0:
                box(0, -0.464, z - 0.034, 0.995, 0.047, 0.017, strip)
                light("层板灯", (0, -0.486, z - 0.054), (0, -0.268, z - 0.57), 6, 0.94, "ffdfad", 0.064)
        for xx in [-0.345, -0.18, 0.013, 0.186, 0.357]:
            bottle(xx, -0.33, 1.707, 1.934, amber if (xx > 0) == (x < 0) else glassBottle)
        for i in range(3):
            xx = (i - 1) * 0.312
            if x > 0:
                claypot(xx, -0.302, 2.334, 0.107, [glaze, soya, porcelain][i])
            else:
                cylinder(xx, -0.261, 2.476, 0.107, 0.283, [greenware, porcelain, celadon][i], 24, bevel=0.022)
                cylinder(xx, -0.261, 2.619, 0.102, 0.028, grain, 24, bevel=0.009)
                cylinder(xx, -0.261, 2.644, 0.027, 0.031, brass, 14)
        if x > 0:
            kettle(0.269, -0.291, 1.079)
            for dx in [-0.377, -0.221, -0.061]:
                for j in range(3):
                    tea(dx, -0.326, 1.079 + 0.042 * j, 1.383)
        else:
            steamer(-0.307, -0.325, 1.079, 4)
            vase(0.18, -0.341, 1.079, 0.793, 1)


def prep():
    assembly("18 · 后厨 / 备餐与排烟")
    tile_wall(0, 9.311, 1.616, 6.961, 2.221, 26, 11, [eggshell, eggshell, milkglass], 3)
    box(0, 8.893, 0.447, 7.274, 0.821, 0.895, cupboard, 0.009, 0.148)
    box(0, 8.841, 0.92, 7.377, 0.856, 0.067, steel, 0.016, 0.114)
    for j in range(9):
        x = (j - 4) * 0.805
        box(x, 8.482, 0.473, 0.78, 0.041, 0.734, cupboard, 0.009, 0.113)
        box(x, 8.423, 0.751, 0.29, 0.033, 0.033, chrome, 0.011)
    # Vent canopy and baffle filters.
    box(0, 8.708, 2.558, 5.31, 1.205, 0.605, steel, 0.018, 0.128)
    box(0, 8.068, 2.263, 5.431, 0.176, 0.184, iron, 0.018, 0.127)
    box(0, 7.981, 2.239, 5.307, 0.01, 0.031, gold)
    for j in range(-8, 9):
        with frame(j * 0.297, 8.708, 2.139, tilt=-0.144):
            box(0, 0, 0, 0.268, 0.983, 0.043, rail, 0.005)
            for k in range(5):
                box((k - 2) * 0.05, 0, -0.024, 0.024, 0.939, 0.016, steel)
    for x in [-2.087, 0, 2.087]:
        box(x, 8.331, 1.966, 1.253, 0.108, 0.064, lamp, 0.011)
        light("明档补光", (x, 8.301, 1.88), (x, 8.973, 0.89), 24, 1.134, "fff7ed", 0.373)
    for x in [-3.03, -2.61, 1.822, 2.372]:
        cylinder(x, 8.839, 0.974, 0.212, 0.044, rail, 24)
        cylinder(x, 8.839, 1.154, 0.181, 0.333, steel, 28, bevel=0.013)
        cylinder(x, 8.839, 1.327, 0.192, 0.028, chrome, 28, bevel=0.009)
        box(x, 8.839, 1.361, 0.132, 0.039, 0.046, iron, 0.01)
        for s in [-1, 1]:
            box(x + 0.192 * s, 8.839, 1.231, 0.091, 0.073, 0.035, iron, 0.007)
    for x in [-1.922, -1.428, -0.945]:
        claypot(x, 8.84, 0.953, 0.168, soya)
    for x in [0.124, 0.494, 0.872]:
        steamer(x, 8.855, 0.964, 2 + int(x * 3))
    # A long rack with unequal hanging ladles and strainers.
    rod((-2.214, 9.025, 1.826), (2.228, 9.025, 1.826), 0.016, chrome)
    for j in [-9, -8, -7, -6, -5, -4, 0, 1, 2, 3, 4, 6, 7]:
        x = 0.213 * j
        z = 1.48 + 0.072 * sin(j * 11)
        with frame(x, 9.012, 1.809, roll=pi / 2):
            torus(0, 0, 0, 0.031, 0.005, chrome, 12, 4)
        rod((x, 9.012, 1.778), (x, 9.012, z), 0.01, steel)
        if j % 3 == 0:
            box(x, 9.012, z, 0.109, 0.018, 0.129, steel, 0.008)
        else:
            pill(x, 8.999, z, 0.064, 0.042, 0.073, chrome, 16, 8)


def menu_lightboxes():
    assembly("19 · 明档 / 灯箱与招贴")
    box(0, 7.273, 2.67, 6.358, 1.179, 1.023, grain, 0.017, 0.091)
    for j in range(-44, 45):
        box(0.07 * j, 6.651, 2.676, 0.052, 0.073, 0.931, walnut, 0.005, 0.182)
    for z in [2.172, 3.099]:
        box(0, 6.603, z, 6.293, 0.138, 0.072, brass, 0.004, 0.145)
        box(0, 6.541, z - 0.047, 6.301, 0.056, 0.024, strip)
    for j, (name, price, en) in enumerate(
        [
            ("招牌焖饭", "26", "BRAISED CHICKEN"),
            ("番茄牛腩煲", "38", "TOMATO BEEF"),
            ("菌菇例汤", "12", "MUSHROOM SOUP"),
        ]
    ):
        with frame((j - 1) * 1.83, 6.536, 2.636):
            box(0, 0, 0, 1.724, 0.146, 0.807, soot, 0.025, 0.075, 2)
            box(0, -0.082, 0, 1.68, 0.022, 0.762, brass, 0.008, 0.092)
            box(0, -0.098, 0, 1.647, 0.014, 0.728, pearl, 0.006, 0.074)
            panel(-0.472, -0.107, 0, 0.696, 0.712, menu, ((j + 0.013) / 3, 0.009, (j + 0.987) / 3, 0.989), 0.065)
            box(-0.113, -0.109, 0, 0.013, 0.003, 0.721, gold)
            text(name, 0.35, -0.114, 0.123, 0.143, ink, "serif", 0.789, 0.005, 1.0, 3)
            text(en, 0.35, -0.114, -0.005, 0.033, ink, "latin", 0.696, 0.001, 1.07)
            box(0.345, -0.109, -0.082, 0.655, 0.003, 0.004, bronze)
            text("¥ " + price, 0.348, -0.115, -0.207, 0.117, verm, "bold", 0.495, 0.003)
    for x in [-2.916, 2.916]:
        for j, ch in enumerate("现焖" if x < 0 else "慢炖"):
            text(ch, x, 6.561, 2.811 - j * 0.31, 0.2, sign, "serif", 0.231, 0.027)
    for x in [-2.329, 0, 2.329]:
        light("灯箱补光", (x, 6.391, 2.641), (x, 4.252, 1.042), 13, 1.61, "ffe0b3", 0.61)
        box(x, 7.153, 2.117, 1.571, 0.116, 0.033, lamp, 0.007)
        light("出品照明", (x, 7.146, 2.074), (x, 7.306, 0.91), 27, 1.569, "fff4de", 0.207)


def pass_counter():
    assembly("17 · 明档 / 釉砖取餐台", service="pickup")
    for s in [-1, 1]:
        box(s * 3.106, 7.399, 1.56, 0.209, 1.522, 3.174, grain, 0.016, 0.13)
        box(s * 3.106, 6.631, 1.529, 0.065, 0.021, 3.079, brass, 0.007)
        box(s * 2.981, 7.15, 1.598, 0.066, 1.024, 1.124, oak, 0.006, 0.143)
    box(0, 7.27, 0.47, 6.193, 0.834, 0.94, grain, 0.016, 0.12)
    box(0, 6.838, 0.113, 6.14, 0.18, 0.226, soot, 0.009, 0.124)
    tile_wall(0, 6.762, 0.535, 6.039, 0.741, 41, 3, [jade, jade, jade2], 35)
    box(0, 6.758, 0.155, 6.104, 0.117, 0.034, gold, 0.005)
    box(0, 6.776, 0.863, 6.169, 0.134, 0.044, brass, 0.006, 0.119)
    box(0, 7.168, 0.945, 6.184, 1.106, 0.143, grain, 0.018, 0.074, 2)
    box(0, 7.169, 1.049, 6.226, 1.13, 0.077, counter, 0.014, 0.073, 2)
    box(0, 6.609, 0.98, 6.124, 0.032, 0.023, gold)
    box(0, 6.667, 0.869, 6.152, 0.055, 0.023, strip)
    for x in [-2, 0, 2]:
        light("釉砖下光", (x, 6.632, 0.852), (x, 6.736, 0.23), 4, 1.981, "ffe1ad", 0.062, spread=92)
    box(0, 6.686, 0.534, 1.586, 0.123, 0.481, brass, 0.024, 0.084, 2)
    box(0, 6.616, 0.534, 1.543, 0.043, 0.44, grain, 0.014, 0.062, 2)
    icon(-0.501, 6.562, 0.537, 0.277, sign)
    text("取 餐 口", 0.182, 6.559, 0.589, 0.17, sign, "serif", 0.872, 0.022)
    text("PICK UP", 0.18, 6.565, 0.415, 0.049, gold, "latin", 0.582, 0.007, 1.38)
    # Hot serving ledge. Slightly offset stacks leave space for passing dishes.
    for x in [-2.754, -1.887, 1.611, 2.742]:
        cylinder(x, 7.461, 1.633, 0.021, 1.108, brass, 12)
        cylinder(x, 7.461, 1.119, 0.044, 0.056, bronze, 14)
    for x in [-2.323, 2.177]:
        box(x, 7.385, 1.678, 1.281, 0.483, 0.068, walnut, 0.014, 0.086)
        box(x, 7.181, 1.642, 1.178, 0.054, 0.013, lamp)
        for i in range(4):
            xx = x + (i - 1.5) * 0.279
            for k in range(3 + i % 2):
                bowl(xx, 7.363, 1.713 + k * 0.035, 0.103, 0.083, porcelain if i % 2 else celadon, 20)
    steamer(-2.44, 7.08, 1.089, 4, 0.173)
    steamer(-2.052, 7.13, 1.089, 2, 0.156)
    steamer(-1.681, 7.09, 1.089, 3, 0.162)
    for j in [0, 1, 2]:
        claypot(1.679 + 0.434 * j, 7.059, 1.088, 0.151, [soya, glaze, soya][j])
    for x, n in [(-1.244, 6), (-0.934, 4), (1.228, 5)]:
        for j in range(n):
            plate(x, 7.178, 1.088 + j * 0.019, 0.135, porcelain, 22)
    for j, x in enumerate([-0.471, 0.335]):
        box(x, 7.005, 1.108, 0.721, 0.471, 0.041, walnut, 0.013, 0.084)
        box(x, 7.005, 1.135, 0.688, 0.437, 0.021, grain, 0.009, 0.091)
        for i in [-1, 1]:
            b = x + i * 0.155
            if i < 0:
                stew(b, 7.004, 1.146, random.Random(j + 64))
            elif j == 1:
                dumpling_rice(b, 7.003, 1.146, random.Random(13), 1)
            else:
                claypot(b, 7.002, 1.147, 0.123, celadon)
    for s in [-1, 1]:
        shelf(s * 3.842, 7.434)
        lamp_x = 2.704 * s
        lantern(lamp_x, 6.426, 1.854, 0.139, 2.113, 1.29, 6)


def kitchen():
    reception()
    prep()
    pass_counter()
    menu_lightboxes()
