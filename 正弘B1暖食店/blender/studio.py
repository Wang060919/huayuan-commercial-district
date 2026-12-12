"""Materials and custom fixtures for 正弘 B1 · 暖食, a fictional shop."""

from geometry import *


def swatch(name, tex, span=(1.0, 1.0), rough=0.52, bump=0.002, tint=1.0, col="ffffff", glow=0):
    return material(name, col, rough, tex=tex, span=span, bump=bump, tint=tint, glow=glow)


elm = swatch("白蜡木 · 蜜色", "elm", (2.14, 0.86), 0.37, 0.0018)
oak = swatch("白蜡木 · 本色", "elm", (1.8, 0.69), 0.48, 0.002, 0.88, "ffe8d5")
walnut = swatch("胡桃木", "walnut", (2.0, 0.93), 0.38, 0.002)
grain = swatch("烟熏木", "smoke", (1.9, 0.76), 0.46, 0.002)
soot = swatch("乌木", "smoke", (1.7, 0.73), 0.41, 0.0018, 0.5)
slate = swatch("磨砂岩板", "slate", (1.3, 1.3), 0.39, 0.002)
terrazzo = swatch("水磨石", "sandstone", (1.42, 1.42), 0.34, 0.0016)
terrazzo2 = swatch("水磨石 · 深", "sandstone", (1.42, 1.42), 0.32, 0.0018, 0.91)
plaster = swatch("米色肌理涂料", "plaster", (2.4, 2.4), 0.84, 0.006)
stone = swatch("温润洞石", "travertine", (2.3, 1.6), 0.54, 0.003)
lightstone = swatch("米色人造石", "plaster", (1.15, 1.15), 0.28, 0.001)
leather = swatch("枣红皮革", "leather", (0.74, 0.74), 0.38, 0.001)
jade = swatch("青釉", "jade", (0.4, 0.4), 0.19, 0.001)
jade2 = swatch("青釉 · 暗", "jade", (0.45, 0.45), 0.21, 0.001, 0.75)
glaze = swatch("陶红釉面", "glaze", (0.51, 0.51), 0.21, 0.0008)
glaze2 = swatch("栗褐陶砖", "glaze", (0.56, 0.47), 0.25, 0.0008, 0.71)
cloth = swatch("原麻", "linen", (0.56, 0.56), 0.79, 0.001)
darkcloth = swatch("红褐染布", "linen", (0.56, 0.56), 0.82, 0.001, 1, "a53623")
denim = swatch("靛蓝布面", "linen", (0.67, 0.67), 0.85, 0.001, 1, "304146")
pinecloth = swatch("松石绿布面", "linen", (0.45, 0.45), 0.81, 0.0014, 1, "435f50")
linen = swatch("染织棉麻", "linen", (0.53, 0.53), 0.82, 0.001, 1, "d9b481")
lightshade = swatch("手工纸吊灯", "linen", (0.5, 0.5), 0.65, 0.002, 1, "ffda97", 3.6)
mural = swatch("长河落日 · 壁画", "mural", (4.53, 1.51), 0.77, 0.0, 1.0, glow=0.11)
menu = swatch("菜单餐品实图", "menu", (1.5, 0.5), 0.42, 0.0, 1.0, glow=0.77)
brass = material("哑光铜", "c8934d", 0.27, 0.79)
bronze = material("深古铜", "715238", 0.29, 0.71)
gold = material("香槟拉丝金", "f3c783", 0.26, 0.76)
rail = material("烤漆金属", "282321", 0.32, 0.62)
steel = material("发丝不锈钢", "a59e96", 0.31, 0.76)
chrome = material("抛光铬", "d9d7ce", 0.155, 0.9)
black = material("深咖啡亚光漆", "292120", 0.56)
joint = material("黑灰填缝", "514741", 0.67)
rubber = material("炭黑橡胶", "171514", 0.59)
soya = material("黑陶釉", "28211d", 0.18)
greenware = material("松石青瓷", "638881", 0.2)
porcelain = material("汝白瓷", "f3e9cc", 0.18)
rice = material("米粒", "f4dbb0", 0.56)
red = material("朱砂", "b6381b", 0.31)
ochre = material("赭黄", "ba6e2e", 0.48)
water = material("乌龙茶", "ad5820", 0.1)
soup = material("浓汤", "95260c", 0.11)
beef = material("红烧牛肉", "74260d", 0.27)
beef2 = material("焦糖色", "ab4e1c", 0.24)
leaf = material("琴叶榕", "356738", 0.42)
leaf2 = material("叶芽", "668e3c", 0.5)
leaf3 = material("叶背", "1c452b", 0.58)
sand = material("种植土", "2b1912", 0.8)
glass = material("超白建筑玻璃", "b5cecc", 0.094, 0.16, alpha=0.049)
glassBottle = material("青瓷瓶", "294639", 0.13, 0.21)
amber = material("琥珀色茶罐", "734022", 0.165, 0.18)
silver = material("屏幕玻璃", "10191b", 0.19, 0.37)
lamp = material("暖白软膜", "ffdaa1", 0.4, glow=4.1)
strip = material("无主灯线光", "ffcc82", 0.36, glow=7.2)
pearl = material("灯箱底", "ffedcb", 0.53, glow=1.5)
sign = material("米白发光字", "ffe4af", 0.34, glow=2.4)
verm = material("朱印红", "d73e19", 0.35, glow=0.43)
mint = material("桌牌小灯", "b9f4e3", 0.3, glow=1.27)
ink = material("炭墨", "321f19", 0.69)
milk = material("暖白漆", "f8edd1", 0.52)
flower = material("南天竹红果", "bd330f", 0.34)
clay = material("砂岩陶", "ae8d6e", 0.68)
paper = material("牛皮纸", "c49c68", 0.63)
white = material("白卡纸", "fff2dc", 0.72)
skin = material("肤色", "d79b74", 0.7)
hair = material("发色", "241812", 0.59)
shoe = material("鞋面", "473326", 0.51)
green = material("葱花", "7f9f33", 0.5)


def icon(x, y, z, sz, mat):
    """Three strokes of steam, bowl and foot. A dimensional warm-food logo."""
    with frame(x, y, z):
        h = sz

        def pt(a, b):
            return Vector((h * a, 0, h * b))

        p, q, r, s = pt(-0.444, -0.053), pt(-0.322, -0.485), pt(0.322, -0.485), pt(0.444, -0.053)
        path(cubic(p, q, r, s, 26), 0.035 * h, mat)
        rod(pt(-0.46, -0.045), pt(0.46, -0.045), 0.032 * h, mat)
        rod(pt(-0.174, -0.433), pt(0.174, -0.433), 0.03 * h, mat)
        for i in (-1, 0, 1):
            dx = i * 0.176
            pts = cubic(
                pt(dx, 0.059),
                pt(dx + 0.14, 0.232),
                pt(dx - 0.125, 0.242),
                pt(dx + 0.025, 0.47 - 0.074 * abs(i)),
                14,
            )
            path(pts, 0.025 * h, mat, 8, [h * (0.012 + 0.022 * sin(pi * j / 14)) for j in range(15)])


def down(x, y, height, flux=42, spot=65):
    cylinder(x, y, height - 0.054, 0.073, 0.113, rail, 20)
    cylinder(x, y, height - 0.11, 0.058, 0.012, brass, 20)
    cylinder(x, y, height - 0.117, 0.045, 0.006, lamp, 20)
    light("筒灯", (x, y, height - 0.145), (x, y, 0.5), flux, 0.045, "ffe7c1", kind="SPOT", spread=spot)


def lantern(x, y, z, rad, top=3.18, flat=0.76, flux=25):
    """Pleated paper lantern with turned hardwood collars, fine ribs and radial diffuser."""
    h = rad * flat
    cylinder(x, y, top - 0.035, 0.079, 0.07, rail, 24)
    cylinder(x, y, (top + z + h) * 0.5, 0.007, top - z - h, black, 9)
    profile = []
    for j in range(15):
        a = math.radians(-68 + 136 * j / 14)
        profile.append((rad * cos(a) ** 0.76, h * sin(a)))
    lathe(x, y, z, profile, lightshade, 80, fold=0.021, flutes=40)
    for j in (1, 3, 5, 7, 9, 11, 13):
        r, d = profile[j]
        torus(x, y, z + d, r * 1.021, 0.00235, linen, 72, 4)
    for side in [-1, 1]:
        cylinder(x, y, z + side * 0.937 * h, rad * 0.498, 0.026, grain, 32, bevel=0.004)
        cylinder(x, y, z + side * 0.937 * h + side * 0.019, rad * 0.39, 0.014, brass, 28)
    cylinder(x, y, z - 0.937 * h - 0.028, rad * 0.32, 0.012, lamp, 28)
    light("纸灯下照", (x, y, z - h - 0.026), (x, y, 0.73), flux, rad * 0.81, "ffdd9d", spread=106)


def tree(x, y, z, s, seed=10, kind=0):
    """Individually arched leaves, visible midribs and branch forks."""
    rr = random.Random(seed)
    with frame(x, y, z):
        lathe(
            0,
            0,
            0,
            [
                (0.11 * s, 0),
                (0.13 * s, 0.016 * s),
                (0.16 * s, 0.06 * s),
                (0.193 * s, 0.29 * s),
                (0.19 * s, 0.345 * s),
                (0.171 * s, 0.358 * s),
                (0.166 * s, 0.33 * s),
                (0.156 * s, 0.28 * s),
            ],
            clay if kind == 0 else jade,
            32,
            fold=0.012,
            flutes=16,
        )
        torus(0, 0, 0.35 * s, 0.18 * s, 0.008 * s, brass)
        cylinder(0, 0, 0.308 * s, 0.162 * s, 0.012 * s, sand, 24)
        for j in range(18 if kind == 0 else 11):
            a = tau * j * 0.38197
            ht = s * (0.42 + rr.random() * 0.86)
            radius = s * (0.15 + rr.random() * 0.31)
            with frame(a=a):
                base = Vector((s * rr.uniform(-0.07, 0.07), 0, 0.305 * s))
                pivot = Vector((radius * 0.37, 0, 0.28 * s + ht * 0.6))
                path(cubic(base, base + Vector((0, 0, 0.14 * s)), pivot * 0.89, pivot, 5), s * 0.005, leaf3, 5)
                lng = rr.uniform(0.18, 0.43) * s
                wide = rr.uniform(0.045, 0.10) * s
                dip = rr.uniform(0.075, 0.32) * s
                vs = []
                mid = []
                mat = rr.choice([leaf, leaf, leaf2, leaf3])
                for k in range(10):
                    u = k / 9
                    point = pivot + Vector((lng * u, wide * 0.4 * sin(u * pi), lng * u * 1.25 - dip * u * u))
                    v = wide * (sin(0.005 + u * (pi - 0.01)) ** 0.78)
                    mid.append(point)
                    for i in (-1, 0, 1):
                        vs.append(
                            point
                            + Vector((0.07 * v * i, v * i, (-0.33 * abs(i) + 0.28 * i + 0.08 * sin(4 * k)) * v))
                        )
                add(mat, vs, grid(2, 9))
                path(mid, s * 0.0018, leaf2, 4)
                if j % 3 == 0:
                    with frame(*mid[0], a=0.8, tilt=0.5):
                        add(
                            leaf3,
                            [
                                (0, 0, 0),
                                (0.17 * s, 0.068 * s, 0.06 * s),
                                (0.32 * s, 0, 0.04 * s),
                                (0.18 * s, -0.067 * s, 0.055 * s),
                            ],
                            [(0, 1, 2, 3)],
                        )


def vase(x, y, z, s=1.0, style=0):
    with frame(x, y, z):
        prof = [
            (0.052, 0),
            (0.071, 0.023),
            (0.079, 0.111),
            (0.07, 0.152),
            (0.034, 0.202),
            (0.03, 0.249),
            (0.029, 0.256),
            (0.024, 0.256),
            (0.024, 0.239),
        ]
        lathe(0, 0, 0, [(r * s, h * s) for r, h in prof], greenware if style == 0 else porcelain, 24)
        for i in range(6):
            with frame(a=i * 2.36):
                a = (0.09 + 0.019 * i) * s
                h = 0.41 * s + 0.029 * i * s
                pts = cubic((0, 0, 0.214 * s), (0, 0, 0.34 * s), (a * 0.55, 0, h * 0.95), (a, 0, h))
                path(pts, 0.0022 * s, leaf3, 4)
                for k in range(5):
                    p = pts[4 + 2 * k]
                    with frame(*p, a=0.96 * (-1) ** k, roll=-0.4):
                        add(
                            leaf if k % 2 else leaf2,
                            [
                                (0, 0, 0),
                                (0.048 * s, 0.017 * s, 0.02 * s),
                                (0.083 * s, 0, 0),
                                (0.048 * s, -0.017 * s, 0.02 * s),
                            ],
                            [(0, 1, 2, 3)],
                        )
                for k in range(6):
                    p = pts[10 + k % 3] + Vector(
                        (0.012 * cos(k * 2.4) * s, 0.013 * sin(k * 2.4) * s, k * 0.006 * s)
                    )
                    pill(*p, 0.009 * s, 0.01 * s, 0.011 * s, flower, 8, 4)
