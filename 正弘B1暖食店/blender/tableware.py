"""Turned crockery, woven mats, table numbers and actual plated food geometry."""

from studio import *

celadon = material("影青瓷", "b4cac2", 0.177)
chili = material("辣椒油", "bb290c", 0.12)
yolk = material("溏心蛋", "f3a211", 0.143)
sugar = material("蛋白", "fbedc9", 0.285)
chives = material("鲜葱", "5fa22f", 0.329)
greens = material("新鲜青菜", "38651c", 0.249)
gravy = material("红烧汁", "76250b", 0.14)
tofu = material("冻豆腐", "e0bb87", 0.48)
sesame = material("芝麻", "ffe0a0", 0.5)
tomato = material("番茄", "d6340d", 0.22)


def plate(x, y, z, r=0.119, mat=porcelain, n=28):
    with frame(x, y, z):
        lathe(
            0,
            0,
            0,
            [
                (0.52 * r, 0),
                (0.55 * r, 0.003),
                (0.587 * r, 0.007),
                (0.86 * r, 0.012),
                (0.967 * r, 0.022),
                (r, 0.023),
                (0.99 * r, 0.026),
                (0.914 * r, 0.024),
                (0.803 * r, 0.017),
                (0.63 * r, 0.014),
                (0.46 * r, 0.013),
            ],
            mat,
            n,
            cap=True,
        )
        torus(0, 0, 0.024, r * 0.96, 0.00145, bronze, n, 4)


def bowl(x, y, z, r=0.081, h=0.064, mat=celadon, n=28):
    prof = [
        (0.393, 0),
        (0.406, 0.101),
        (0.545, 0.182),
        (0.73, 0.38),
        (0.83, 0.56),
        (0.962, 0.881),
        (0.999, 0.963),
        (0.994, 1.0),
        (0.946, 0.99),
        (0.896, 0.843),
        (0.777, 0.526),
        (0.602, 0.315),
        (0.443, 0.226),
        (0.24, 0.205),
    ]
    lathe(x, y, z, [(r * rr, h * hh) for rr, hh in prof], mat, n, cap=True)
    torus(x, y, z + h * 0.943, r * 0.991, 0.0014, grain if mat != soya else gold, n, 5)
    torus(x, y, z + h * 0.094, r * 0.404, 0.0013, bronze, n, 4)


def tea(x, y, z, s=1.0, full=False):
    r = 0.037 * s
    lathe(
        x,
        y,
        z,
        [
            (0.56 * r, 0),
            (0.69 * r, 0.006 * s),
            (0.948 * r, 0.049 * s),
            (r, 0.064 * s),
            (0.985 * r, 0.067 * s),
            (0.895 * r, 0.067 * s),
            (0.868 * r, 0.058 * s),
            (0.721 * r, 0.014 * s),
            (0.613 * r, 0.01 * s),
        ],
        porcelain,
        20,
        cap=True,
    )
    torus(x, y, z + 0.055 * s, r * 0.980, 0.00175, greenware, 20, 5)
    if full:
        cylinder(x, y, z + 0.046 * s, r * 0.829, 0.003, water, 20)


def teapot(x, y, z, s=1.0):
    with frame(x, y, z, a=-0.54):
        lathe(
            0,
            0,
            0,
            [
                (r * s, h * s)
                for r, h in [
                    (0.041, 0),
                    (0.045, 0.009),
                    (0.071, 0.029),
                    (0.082, 0.069),
                    (0.078, 0.088),
                    (0.061, 0.115),
                    (0.051, 0.12),
                    (0.048, 0.126),
                    (0.041, 0.127),
                ]
            ],
            soya,
            24,
            cap=True,
        )
        cylinder(0, 0, 0.129 * s, 0.053 * s, 0.009 * s, brass, 24, 0.05 * s)
        pill(0, 0, 0.135 * s, 0.05 * s, 0.05 * s, 0.012 * s, soya, 24, 5)
        cylinder(0, 0, 0.155 * s, 0.01 * s, 0.021 * s, walnut, 12, 0.016 * s, 0.003 * s)
        pts = cubic(
            (0.05 * s, 0, 0.038 * s),
            (0.102 * s, 0, 0.055 * s),
            (0.09 * s, 0, 0.12 * s),
            (0.141 * s, 0, 0.122 * s),
            12,
        )
        path(pts, 0.012 * s, soya, 12, [s * (0.01 + 0.017 * (1 - i / 12) ** 2) for i in range(13)])
        pts = cubic(
            (-0.05 * s, 0, 0.102 * s),
            (-0.147 * s, 0, 0.157 * s),
            (-0.157 * s, 0, 0.039 * s),
            (-0.053 * s, 0, 0.026 * s),
            14,
        )
        path(pts, 0.0079 * s, walnut, 8)


def bottle(x, y, z, s=1.0, mat=amber):
    lathe(
        x,
        y,
        z,
        [
            (s * r, s * h)
            for r, h in [
                (0.026, 0),
                (0.032, 0.004),
                (0.033, 0.014),
                (0.033, 0.088),
                (0.031, 0.105),
                (0.013, 0.129),
                (0.012, 0.161),
            ]
        ],
        mat,
        14,
        cap=True,
    )
    cylinder(x, y, z + 0.158 * s, 0.014 * s, 0.025 * s, brass, 14, bevel=s * 0.003)
    cylinder(x, y, z + 0.177 * s, 0.011 * s, 0.014 * s, grain, 14)
    cylinder(x, y, z + 0.062 * s, 0.0336 * s, 0.041 * s, cloth, 16)
    cylinder(x, y, z + 0.062 * s, 0.0341 * s, 0.004 * s, red, 16)


def number(tag, x, y, z, a):
    with frame(x, y, z, a):
        box(0, 0, 0.009, 0.172, 0.081, 0.018, grain, 0.006)
        box(0, 0, 0.022, 0.137, 0.045, 0.014, brass, 0.004)
        box(0, 0, 0.093, 0.144, 0.023, 0.145, bronze, 0.009, 0.043, 2)
        for angle in [0, pi]:
            with frame(a=angle):
                box(0, -0.012, 0.094, 0.135, 0.006, 0.133, greenware if int(tag) < 4 else red, 0.002)
                text(tag, 0, -0.016, 0.103, 0.069, white, "serif", 0.109, 0.0022, 1.04, 3)
                box(0, -0.016, 0.049, 0.077, 0.002, 0.0023, gold)


def dumpling_rice(x, y, z, rng_food, k=0):
    """One simmered rice casserole. The egg and individual toppings sit on a rice bed."""
    rr = rng_food
    with frame(x, y, z, a=0.15 + k):
        lathe(
            0,
            0,
            0,
            [
                (0.063, 0),
                (0.071, 0.008),
                (0.099, 0.038),
                (0.103, 0.069),
                (0.107, 0.078),
                (0.106, 0.083),
                (0.099, 0.084),
                (0.096, 0.078),
                (0.092, 0.061),
                (0.08, 0.033),
            ],
            soya,
            36,
            cap=True,
        )
        torus(0, 0, 0.067, 0.104, 0.0029, bronze, 40, 6)
        for i in (-1, 1):
            torus(i * 0.102, 0, 0.065, 0.021, 0.006, soya, 18, 6, 1.26)
        pill(0, 0, 0.068, 0.097, 0.097, 0.02, rice, 28, 8)
        for j in range(193):
            a = rr.random() * tau
            r = 0.09 * sqrt(rr.random())
            if r < 0.055 and j % 2:
                continue
            with frame(cos(a) * r, sin(a) * r, 0.087 - 0.011 * (r / 0.09) ** 2, rr.random() * tau):
                pill(0, 0, 0, 0.0044, 0.0022, 0.0023, rr.choice([rice, sugar]), 7, 4)
        for j in range(22):
            a = rr.uniform(-3.12, 0.27)
            r = rr.uniform(0.011, 0.076)
            x = cos(a) * r
            y = sin(a) * r
            with frame(x, y, 0.091 + 0.008 * sin(j * 2.4), a=rr.random() * pi, tilt=rr.uniform(-0.19, 0.31)):
                box(0, 0, 0, 0.037, 0.024, 0.024, rr.choice([beef, gravy, beef2]), 0.009, seg=2)
                if j % 3 == 0:
                    box(0.001, 0, 0.009, 0.026, 0.017, 0.006, beef2, 0.002)
        for j in range(6):
            a = pi * (0.37 * j + 0.3) / 6
            with frame(0.051 * cos(a), 0.051 * sin(a), 0.099, a=a + 0.37, roll=-0.25):
                pill(0.015, 0, 0, 0.026, 0.013, 0.009, greens if j % 2 else green, 11, 6)
                rod((-0.012, 0, 0), (0.013, 0, 0.005), 0.003, chives, 6, 0.001)
        with frame(-0.037, 0.039, 0.096, a=0.26, tilt=0.32):
            pill(0, 0, 0, 0.033, 0.024, 0.022, sugar, 20, 9)
            pill(0.004, -0.002, 0.018, 0.017, 0.016, 0.009, yolk, 18, 7)
        for j in range(37):
            a = rr.uniform(-pi, pi)
            r = 0.062 * sqrt(rr.random())
            with frame(cos(a) * r, sin(a) * r - 0.012, 0.108 + rr.uniform(0, 0.008), a, tilt=rr.uniform(-0.4, 0.4)):
                if j % 3:
                    torus(0, 0, 0, 0.0034, 0.00128, chives if j % 2 else green, 8, 4, 0.73)
                else:
                    pill(0, 0, 0, 0.0028, 0.0011, 0.0011, sesame, 7, 4)


def stew(x, y, z, rr):
    with frame(x, y, z):
        bowl(0, 0, 0, 0.097, 0.078, glaze, 32)
        cylinder(0, 0, 0.065, 0.087, 0.009, soup, 32)
        for j in range(19):
            r = 0.072 * sqrt(rr.random())
            a = j * 2.4
            with frame(
                r * sin(a),
                r * cos(a),
                0.068 + rr.random() * 0.012,
                a=a,
                tilt=rr.uniform(-0.4, 0.4),
                roll=rr.uniform(-0.4, 0.4),
            ):
                box(
                    0,
                    0,
                    0,
                    rr.uniform(0.015, 0.034),
                    0.024,
                    0.03,
                    rr.choice([beef, beef2, tofu, tomato]),
                    0.007,
                    seg=2,
                )
        for j in range(22):
            with frame(rr.uniform(-0.04, 0.04), rr.uniform(-0.04, 0.04), 0.095, a=j * 2.4):
                if j % 4 == 1:
                    pill(0, 0, 0.001, 0.019, 0.009, 0.002, greens, 9, 4)
                else:
                    torus(0, 0, 0, 0.003, 0.0015, chives, 8, 5)


broth = material("菌菇清汤", "c88932", 0.115)
mushroom = material("香菇", "77402a", 0.36)
capFlesh = material("菌褶", "ffdc9f", 0.575)


def mushroom_soup(x, y, z, rr):
    with frame(x, y, z):
        bowl(0, 0, 0, 0.098, 0.082, porcelain, 36)
        cylinder(0, 0, 0.066, 0.087, 0.01, broth, 36)
        for j in range(4):
            a = 0.23 + j * 1.72
            with frame(0.049 * cos(a), 0.045 * sin(a), 0.073, a=a * 0.269, roll=rr.uniform(-0.239, 0.234)):
                pill(0, 0, 0, 0.024, 0.023, 0.015, mushroom, 18, 9)
                for k in range(3):
                    with frame(a=pi / 3 * k):
                        path(
                            [(0.016 * i / 3, 0, 0.0151 - 0.0046 * (i / 3) ** 2) for i in range(-3, 4)],
                            0.0011,
                            capFlesh,
                            5,
                        )
        with frame(0.015, -0.014, 0.071, a=1.016):
            for j in range(12):
                dy = (j - 5.5) * 0.0039
                endx = 0.034 + rr.uniform(0.0, 0.018)
                ez = 0.016 + rr.uniform(0.001, 0.012)
                rod((-0.028, dy * 0.79, 0), (endx, dy * 1.114, ez), 0.0018, capFlesh, 6, 0.0014)
                pill(endx, dy * 1.114, ez, 0.005, 0.0046, 0.0044, sugar, 9, 5)
        for j in range(19):
            a = rr.uniform(0, tau)
            r = rr.uniform(0.028, 0.078)
            with frame(r * sin(a), r * cos(a), 0.074, a=rr.uniform(0, pi)):
                if j % 4 == 0:
                    pill(0, 0, 0, 0.007, 0.0032, 0.0032, tomato, 10, 6)
                else:
                    torus(0, 0, 0, 0.0031, 0.0013, chives, 9, 4)
        for j in range(5):
            with frame(-0.016, 0.02, 0.086, a=j * 1.4):
                pill(0.014, 0, 0.002 * j, 0.022, 0.008, 0.0022, greens if j % 2 else chives, 11, 6)


def serving(slot, served, rr):
    if slot:
        import geometry

        prev = geometry.group
        tag, direction = slot
        dish = {0: "bowl", 1: "rice", 3: "broth"}[served]
        assembly(
            "5" + tag[-1] + " · " + tag + " 桌 / " + ("东" if direction > 0 else "西") + "席出品",
            tableNo=tag,
            dish=dish,
            side=direction,
        )
    if served == 1:
        dumpling_rice(-0.02, -0.014, 0.019, rr)
    elif served == 2:
        stew(-0.02, -0.014, 0.019, rr)
    elif served == 3:
        mushroom_soup(-0.02, -0.014, 0.019, rr)
    else:
        bowl(-0.02, -0.014, 0.019, 0.071, 0.063, celadon if rr.random() < 0.43 else porcelain)
    if served:
        cylinder(0.117, 0.095, 0.024, 0.035, 0.003, chili, 16)
        cylinder(-0.182, 0.075, 0.054, 0.0325, 0.003, water, 20)
    if slot:
        assembly(prev)


def mat_setting(served, rr, slot):
    # Each local setting is made to be viewed from -Y.
    box(0, 0, 0.003, 0.504, 0.317, 0.006, denim if served else linen, 0.002, 0.037)
    for s in [-1, 1]:
        box(0.239 * s, 0, 0.0062, 0.004, 0.315, 0.0009, brass, step=0.044)
        box(0.245 * s, 0, 0.0062, 0.002, 0.315, 0.0009, brass, step=0.044)
    plate(-0.02, -0.014, 0.006, 0.119, celadon if served else porcelain)
    serving(slot, served, rr)
    # Tea, sauce, chopstick rest, a small porcelain spoon, folded napkin.
    tea(-0.182, 0.075, 0.006, 1.06)
    bowl(0.117, 0.095, 0.006, 0.042, 0.024, soya, 18)
    box(0.183, 0.067, 0.014, 0.063, 0.022, 0.017, greenware, 0.006, seg=2)
    for j in [-1, 1]:
        with frame(0.18 + j * 0.009, -0.009, 0.021, a=0.024 * j, tilt=0.048):
            rod((0, -0.13, 0), (0, 0.123, 0), 0.0047, grain, 8, 0.0024)
            for t in [-0.119, -0.108]:
                rod((0, t, 0), (0, t + 0.0038, 0), 0.0049, gold, 8)
    box(-0.178, -0.065, 0.011, 0.078, 0.147, 0.01, cloth, 0.004, 0.049)
    box(-0.173, -0.065, 0.018, 0.069, 0.143, 0.006, cloth, 0.002)
    with frame(-0.174, -0.078, 0.026, a=0.111):
        pill(0, 0.024, 0, 0.017, 0.027, 0.006, porcelain, 14, 7)
        rod((0, 0.009, -0.001), (0, -0.07, 0.02), 0.006, porcelain, 8, 0.007, 0.002)
        pill(0, -0.068, 0.02, 0.007, 0.01, 0.005, porcelain, 10, 6)


def settings(i, w, d, h):
    rr = random.Random(601 + i)
    with frame(z=h):
        for side in [-1, 1]:
            for row in [-1, 1] if i >= 3 else [0]:
                with frame(side * (0.5 * w - 0.209), row * 0.367, 0, a=side * pi / 2):
                    served = (1 if side == 1 else 2) if (i == 2 or (i == 3 and row <= 0)) else 0
                    if i == 3 and served == 2:
                        served = 3
                    slot = (str(i + 1).zfill(2), side) if i != 2 and row <= 0 else None
                    mat_setting(served, rr, slot)
        a = (-pi / 2 + 0.235) if i < 3 else (pi / 2 - 0.28)
        number(str(i + 1).zfill(2), 0, -d * 0.5 + 0.129, 0, a)
        if i >= 3:
            with frame(0, 0, 0.001):
                box(0, 0, 0.005, 0.463, 0.117, 0.01, walnut, 0.004, 0.056)
                vase(0.146, 0, 0.01, 0.47, i % 2)
                with frame(-0.111, 0, 0.01, a=0.409):
                    teapot(0, 0, 0, 0.64)
                bottle(0.041, 0, 0.01, 0.89, amber)
                bottle(-0.018, 0, 0.01, 0.79, glassBottle)
        else:
            with frame(0, 0.19, 0.001, a=pi / 2):
                box(0, 0, 0.006, 0.285, 0.096, 0.012, walnut, 0.005, 0.047)
                bottle(-0.028, 0, 0.012, 0.88, amber)
                bottle(-0.094, 0, 0.012, 0.81, glassBottle)
                vase(0.078, 0, 0.012, 0.46, i % 2)
