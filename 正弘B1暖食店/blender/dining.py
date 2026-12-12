"""Two wall elevations, backlit moon gate, real wood baffles and hanging fixtures."""

from studio import *

# Coordinates below are also the single source of truth for the place settings, light
# fittings and the web tour. x, y, capacity. Two larger tables share the mural bench.
TABLES = [(3.38, 2.48, 2), (3.38, 4.08, 2), (3.38, 5.68, 2), (-3.39, 2.26, 4), (-3.39, 4.97, 4)]
TOP = 0.762


def walls():
    assembly("09 · 堂食 / 墙体与护墙板")
    for s in (-1, 1):
        with frame(s * 4.7, 4.7, 0, -s * pi / 2):
            box(0, 0.092, 1.79, 9.48, 0.204, 3.63, plaster, step=0.113, show="y")
            box(0, -0.041, 0.582, 9.31, 0.076, 1.164, walnut, step=0.143)
            box(0, -0.087, 0.091, 9.32, 0.029, 0.182, soot, step=0.142)
            box(0, -0.091, 1.142, 9.35, 0.093, 0.065, oak, 0.006, 0.11)
            box(0, -0.101, 1.1, 9.34, 0.029, 0.019, gold)
            for i in range(17):
                box((i - 8) * 0.557, -0.084, 0.68, 0.022, 0.02, 0.915, brass, step=0.156)
            box(0, -0.047, 3.08, 9.4, 0.12, 0.31, grain, step=0.14)
            box(0, -0.128, 2.918, 9.44, 0.164, 0.045, brass, 0.004, 0.17)
            box(0, -0.128, 2.881, 9.44, 0.061, 0.029, strip)
            for y in [1.35, 4.56, 7.57]:
                light("高位洗墙", (y - 4.7, -0.338, 2.88), (y - 4.7, 0, 1.97), 24, 2.84, "ffe2b5", 0.1, spread=99)
    box(0, 9.5, 1.8, 9.7, 0.24, 3.66, plaster, step=0.18, show="y")
    # Offset stiles frame the seating, with individually lit soffits on the two sides.
    for s, ends in [(-1, [0.735, 6.465]), (1, [1.644, 6.49])]:
        for y in ends:
            box(s * 4.532, y, 1.574, 0.34, 0.206, 3.148, grain, 0.012, 0.108)
            box(s * 4.356, y, 1.59, 0.026, 0.082, 3.18, brass, 0.004, 0.16)
            for k in [-1, 1]:
                box(s * 4.431, y + k * 0.12, 1.612, 0.187, 0.054, 3.224, oak, 0.003, 0.17)
            box(s * 4.451, y, 0.179, 0.26, 0.26, 0.358, bronze, 0.004)


def painting():
    assembly("10 · 卡座 / 长河落日")
    with frame(-4.58, 3.604, 0, pi / 2):
        box(0, 0.012, 2.015, 5.42, 0.077, 1.789, grain, 0.008, 0.123)
        box(0, -0.038, 2.01, 5.298, 0.028, 1.703, brass, 0.006, 0.15)
        box(0, -0.062, 2.01, 5.247, 0.034, 1.677, cloth, 0.008, 0.11)
        panel(0, -0.08, 2.008, 5.17, 1.596, mural, step=0.089)
        for z in [1.208, 2.81]:
            box(0, -0.089, z, 5.211, 0.019, 0.014, bronze)
        for i in [-1, 1]:
            box(i * 2.605, -0.086, 2.002, 0.031, 0.038, 1.667, elm, 0.004)
            box(i * 2.721, -0.067, 2.01, 0.014, 0.014, 1.718, strip)
        # Thin picture lights, casting across the luminous silk panel.
        for x in [-1.73, 0, 1.73]:
            for dx in [-0.34, 0.34]:
                rod((x + dx, -0.093, 2.835), (x + dx, -0.291, 2.812), 0.011, bronze)
            rod((x - 0.542, -0.311, 2.81), (x + 0.542, -0.311, 2.81), 0.026, brass, 16)
            box(x, -0.303, 2.79, 1.027, 0.017, 0.017, lamp)
            light("画灯", (x, -0.321, 2.75), (x, -0.088, 1.78), 15, 1.027, "ffebca", 0.074, spread=109)


def bamboo(branches):
    rr = random.Random(511)
    for x0, h, lean, delta in branches:
        for j in range(5):
            base = j * h / 5
            p = (x0 + lean * base, -0.17 + delta, 1.32 + base)
            q = (x0 + lean * (base + h / 5), p[1], 1.32 + base + h / 5)
            rod(p, q, 0.009 - 0.00092 * j, leaf3, 7)
            rod(p, (p[0], p[1], p[2] + 0.018), 0.012 - 0.001 * j, leaf, 7)
            if j == 0:
                continue
            length = rr.uniform(0.14, 0.33)
            sgn = rr.choice([-1, 1])
            dx = length * sgn
            pts = cubic(
                q,
                (q[0] + dx * 0.26, q[1], q[2] + 0.068),
                (q[0] + dx * 0.7, q[1], q[2] + 0.117),
                (q[0] + dx, q[1], q[2] + 0.098),
                6,
            )
            path(pts, 0.0034, leaf3, 5)
            for k in [1, 3, 4, 5, 6]:
                p = pts[k]
                s = rr.choice([-0.87, 0.79, 1]) * sgn
                dy = rr.uniform(-0.04, 0.04)
                l = rr.uniform(0.091, 0.21)
                rise = rr.uniform(-0.12, 0.14)
                with frame(*p):
                    add(
                        rr.choice([leaf, leaf3, leaf2]),
                        [
                            (0, 0, 0),
                            (s * l * 0.38, dy * 0.43, rise * 0.38 + 0.034),
                            (s * l * 0.61, dy * 0.57 - 0.008, rise * 0.61 + 0.022),
                            (s * l, dy, rise - 0.022),
                            (s * l * 0.45, dy * 0.44, rise * 0.46 - 0.007),
                        ],
                        [(0, 1, 2), (0, 2, 4), (1, 3, 2), (2, 3, 4)],
                    )


def moon():
    assembly("11 · 双人席 / 月窗与竹影")
    with frame(4.58, 4.08, 0, -pi / 2):
        box(0, 0.022, 2.02, 4.58, 0.076, 1.805, grain, 0.009, 0.13)
        box(0, -0.023, 2.028, 4.46, 0.036, 1.702, cloth, 0.005, 0.113)
        for j in range(-20, 21):
            x = j * 0.106
            if abs(x) < 0.854:
                continue
            box(x, -0.07, 2.013, 0.029, 0.071, 1.674, walnut, 0.003, 0.143)
        for x in [-2.216, -0.894, 0.894, 2.216]:
            box(x, -0.086, 2.027, 0.058, 0.11, 1.75, grain, 0.007, 0.13)
            box(x, -0.142, 2.027, 0.018, 0.01, 1.69, gold)
        for side in (-1, 1):
            for z in [1.342, 1.53, 2.491, 2.684]:
                box(side * 1.554, -0.115, z, 1.318, 0.037, 0.027, elm, 0.005, 0.12)
            for i in [-1, 1]:
                box(side * 1.558 + i * 0.319, -0.131, 2.008, 0.019, 0.028, 1.31, oak, step=0.13)
            box(side * 1.554, -0.084, 2.854, 1.298, 0.061, 0.018, strip)
        with frame(0, -0.094, 2.053, tilt=pi / 2):
            cylinder(0, 0, 0, 0.812, 0.093, grain, 80, bevel=0.011)
            cylinder(0, 0, 0.049, 0.751, 0.018, pearl, 80)
            torus(0, 0, 0.067, 0.765, 0.024, brass, 88, 10)
            torus(0, 0, 0.044, 0.813, 0.008, strip, 88)
            cylinder(-0.288, 0.278, 0.067, 0.175, 0.014, verm, 44)
        # Fresh cut bamboo and river stones in a recess, in front of the paper moon.
        box(0, -0.215, 1.236, 1.695, 0.283, 0.147, soya, 0.027, 0.08, 2)
        box(0, -0.205, 1.32, 1.613, 0.235, 0.043, sand, 0.009, 0.11)
        bamboo(
            [
                (-0.545, 0.788, 0.13, -0.095),
                (-0.288, 0.525, 0.04, -0.048),
                (0.337, 1.245, -0.23, -0.024),
                (0.485, 0.933, -0.07, -0.073),
                (0.559, 0.796, 0.16, -0.035),
            ]
        )
        for i in range(18):
            pill(
                (i - 8.5) * 0.082,
                -0.263 + 0.04 * cos(i * 2),
                1.36,
                0.069,
                0.052,
                0.029 + 0.021 * sin(i) ** 2,
                [slate, stone, clay][i % 3],
                10,
                5,
            )
        light("月窗散光", (0, -0.321, 2.035), (0, -2, 1.73), 22, 1.38, "ffdea3")


def ceiling():
    assembly("12 · 天花 / 木格栅与灯带")
    box(0, 4.65, 3.569, 9.68, 9.52, 0.15, soot, step=0.23, show="z")
    # Copper lined perimeter shadow gap and paired service tracks.
    for side in (-1, 1):
        x = side * 3.12
        box(x, 3.63, 3.351, 2.775, 6.95, 0.174, grain, step=0.17, show="xXyYz")
        for k in range(19):
            box(x + side * (k - 9) * 0.14, 3.654, 3.222, 0.08, 6.835, 0.095, walnut, 0.004, 0.21)
        for xx in (1.65, 4.463):
            box(side * xx, 3.58, 3.214, 0.117, 7.15, 0.146, bronze, 0.005, 0.17)
            box(side * (xx + 0.063), 3.59, 3.237, 0.019, 7.17, 0.046, strip)
        box(side * 1.49, 3.687, 3.295, 0.146, 7.25, 0.068, rail, step=0.186)
        for y in [0.84, 2.43, 4.14, 5.878]:
            down(side * 1.49, y, 3.266, 41, 59)
        for j in range(4):
            box(side * 3.086, 1.19 + 1.793 * j, 3.104, 2.921, 0.096, 0.146, grain, 0.006, 0.19)
            box(side * 3.086, 1.19 + 1.793 * j, 3.026, 2.867, 0.023, 0.016, brass)
        for y in [2.24, 5.674]:
            light("吊顶回光", (side * 2.8, y, 3.008), (side * 2.79, y, 0.07), 39, 2.29, "ffe9cb", 3.0)
    box(0, 3.545, 3.404, 2.854, 7.31, 0.15, plaster, 0.008, 0.158, show="xXyYz")
    for x in (-1.358, 1.358):
        box(x, 3.466, 3.312, 0.049, 6.97, 0.055, brass)
        box(x, 3.466, 3.281, 0.029, 6.97, 0.017, strip)
    for i in range(6):
        y = 0.608 + i * 1.189
        box(0, y, 3.257, 2.773, 0.092, 0.148, walnut, 0.007, 0.19)
        if i in (1, 3, 5):
            box(0, y, 3.171, 1.53, 0.08, 0.03, bronze, 0.004, 0.16)
            box(0, y, 3.15, 1.44, 0.057, 0.013, lamp)
            light("中轴顶光", (0, y, 3.119), (0, y, 0.1), 40, 1.32, "fff0dc", 0.19)
    # The service ceiling returns to the tiled back wall.
    box(0, 8.307, 3.347, 9.4, 2.92, 0.18, stone, step=0.21, show="zxyX")
    box(0, 6.941, 3.137, 9.2, 0.195, 0.22, grain, 0.009, 0.15)
    for x in (-3.9, -1.9, 0, 1.9, 3.9):
        down(x, 6.787, 3.22, 34, 68)
    assembly("13 · 堂食 / 纸灯")
    for i, (x, y, num) in enumerate(TABLES):
        lantern(
            x,
            y,
            2.118 if num == 4 else 2.042,
            0.435 if num == 4 else 0.328,
            3.195,
            0.678 if num == 4 else 0.78,
            21 if num == 4 else 17,
        )
    for x in (-0.713, 0.713):
        down(x, 0.583, 3.184, 23, 77)


def interior():
    walls()
    ceiling()
    painting()
    moon()
    plinth()


def plinth():
    """Exposed edges for the cutaway, outside all standing eye lines."""
    assembly("59 · 总览 / 剖面包边", cutaway=1)
    box(0, 4.698, -0.184, 9.932, 9.842, 0.291, grain, 0.034, 0.213, seg=2)
    box(0, 4.698, -0.071, 9.967, 9.874, 0.024, brass, 0.007, 0.221)
    box(0, 4.698, -0.036, 9.892, 9.742, 0.05, slate, 0.009, 0.136)
    for s in [-1, 1]:
        box(s * 4.827, 4.708, 1.762, 0.153, 9.49, 3.594, grain, 0.012, 0.182)
        box(s * 4.754, 4.689, 3.56, 0.341, 9.537, 0.086, oak, 0.012, 0.188)
        box(s * 4.732, -0.054, 1.746, 0.358, 0.138, 3.564, walnut, 0.011, 0.139)
        box(s * 4.732, -0.133, 1.746, 0.167, 0.025, 3.533, brass, 0.004, 0.117)
    box(0, 9.473, 3.56, 9.844, 0.314, 0.086, oak, 0.012, 0.188)
    box(0, 9.599, 1.747, 9.807, 0.1, 3.588, grain, 0.006, 0.256)
