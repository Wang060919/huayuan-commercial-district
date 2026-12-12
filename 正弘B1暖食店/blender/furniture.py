"""Carpentry, banquette upholstery, table assemblies and seat placement."""

from dining import *
from tableware import settings


def piping(x, y, z, w, d, r, mat, g=0.0025):
    pts = []
    for j in range(4):
        a = j * pi / 2
        cx = (w * 0.5 - r) * [1, -1, -1, 1][j]
        cy = (d * 0.5 - r) * [1, 1, -1, -1][j]
        pts.extend((x + cx + r * cos(a + k * pi / 10), y + cy + r * sin(a + k * pi / 10), z) for k in range(6))
    path(pts + [pts[0]], g, mat, 5)


def chair(x, y, a, seatmat):
    """Bent ash crest, angled continuous stiles and an upholstered seat. Faces -Y."""
    with frame(x, y, 0, a):
        for s in [-1, 1]:
            rod((s * 0.219, -0.224, 0.021), (s * 0.17, -0.153, 0.408), 0.017, oak, 12, 0.025, 0.003)
            rod((s * 0.231, 0.236, 0.021), (s * 0.192, 0.164, 0.432), 0.017, walnut, 12, 0.025, 0.002)
            rod((s * 0.192, 0.163, 0.39), (s * 0.205, 0.136, 0.767), 0.022, walnut, 12, 0.018, 0.002)
            for dy in [-0.224, 0.236]:
                xx = (0.219 if dy < 0 else 0.231) * s
                cylinder(xx, dy, 0.016, 0.017, 0.032, bronze, 12)
                cylinder(xx, dy, 0.004, 0.015, 0.008, rubber, 12)
            rod((s * 0.202, 0.195, 0.161), (s * 0.2, -0.19, 0.161), 0.012, oak, 10)
            box(s * 0.175, 0, 0.368, 0.039, 0.341, 0.069, walnut, 0.009)
            box(0, s * 0.172, 0.375, 0.345, 0.03, 0.05, grain, 0.005)
            with frame(0.207 * s, 0.149, 0.725, tilt=pi / 2):
                cylinder(0, 0, 0, 0.007, 0.037, gold, 10)
        rod((-0.196, 0.027, 0.164), (0.196, 0.027, 0.164), 0.012, walnut, 10)
        box(0, -0.016, 0.404, 0.449, 0.407, 0.036, walnut, 0.017, 0.097, 2)
        box(0, -0.016, 0.441, 0.435, 0.395, 0.067, seatmat, 0.033, 0.073, 3)
        piping(0, -0.016, 0.45, 0.437, 0.397, 0.049, bronze, 0.0023)
        # Continuous crescent shaped back, solid veneer with a narrow top bead.
        n = 19

        def profile(t, h, dr=0):
            a = t * 1.036
            rad = 0.298 + dr
            return (sin(a) * rad, cos(a) * rad - 0.081 + h * 0.18, 0.741 + h - 0.033 * t * t + 0.012 * cos(2 * t))

        for i in [-1, 1]:
            vs = []
            uv = []
            for k in range(4):
                for j in range(n + 1):
                    t = j * 2 / n - 1
                    vs.append(profile(t, -0.063 + k * 0.043, 0.015 * i))
                    uv.append((j / n * 0.34, k * 0.059))
            add(oak, vs, grid(n, 3, i > 0), uv)
            vs = []
            for dr in [-0.015, 0.015]:
                for j in range(n + 1):
                    vs.append(profile(j * 2 / n - 1, 0.064 * i, dr))
            add(walnut, vs, grid(n, 1, i < 0))
            path([profile(j * 2 / n - 1, 0.064 * i, 0.014) for j in range(n + 1)], 0.003, walnut, 6)
            rod(profile(i, -0.062), profile(i, 0.064), 0.015, oak, 12, bevel=0.003)
        # Steam-bent padded panel in the backrest.
        verts = []
        uv = []
        for k in range(7):
            for j in range(17):
                t = (j - 8) * 0.095
                bulge = 0.019 + 0.016 * sin(k * pi / 6) * sin(pi * j / 16)
                verts.append(profile(t, (k - 3) * 0.015, -bulge))
                uv.append((0.42 * j / 16, 0.14 * k / 6))
        add(seatmat, verts, grid(16, 6), uv)


def bench():
    assembly("14 · 窗景 / 绗缝皮质卡座", seats=4)
    for y in [2.26, 4.97]:
        with frame(-4.13, y):
            box(-0.119, 0, 0.217, 0.821, 2.43, 0.322, walnut, 0.014, 0.099)
            box(-0.112, 0, 0.105, 0.732, 2.297, 0.193, soot, 0.009, 0.09)
            box(0.289, 0, 0.152, 0.029, 2.337, 0.017, brass)
            box(-0.079, 0, 0.37, 0.74, 2.415, 0.06, oak, 0.009, 0.116)
            box(-0.389, 0, 0.675, 0.168, 2.402, 0.872, grain, 0.015, 0.11)
            for s in [-1, 1]:
                box(0.021, s * 0.574, 0.441, 0.56, 1.14, 0.117, leather, 0.054, 0.075, 3)
                piping(0.021, s * 0.574, 0.438, 0.562, 1.142, 0.057, bronze, 0.0033)
                box(-0.069, s * 1.179, 0.485, 0.759, 0.078, 0.301, walnut, 0.025, 0.09, 2)
                box(-0.055, s * 1.179, 0.636, 0.731, 0.085, 0.022, brass, 0.007)
            with frame(-0.317, 0, 0.797, roll=-0.122):
                for j in range(13):
                    yy = (j - 6) * 0.174
                    box(0, yy, 0, 0.153, 0.173, 0.629, leather, 0.052, 0.078, 3)
                    if j % 2 == 0:
                        with frame(0.074, yy, -0.043, roll=pi / 2):
                            cylinder(0, 0, 0, 0.013, 0.008, bronze, 12, bevel=0.002)
            box(-0.354, 0, 1.114, 0.184, 2.301, 0.048, walnut, 0.017, 0.128, 2)


def pedestal(w, d, large):
    h = TOP
    for y in [-0.391, 0.391] if large else [0]:
        box(0, y, 0.027, 0.491, 0.402 if large else 0.474, 0.04, rail, 0.015, 0.089, 2)
        box(0, y, 0.049, 0.44, 0.353 if large else 0.438, 0.01, bronze, 0.004, 0.11)
        cylinder(0, y, 0.104, 0.083, 0.112, brass, 16, 0.069, 0.006)
        lathe(
            0,
            y,
            0.117,
            [(0.067, 0), (0.057, 0.091), (0.046, 0.396), (0.054, 0.521), (0.069, 0.559)],
            grain,
            32,
            fold=0.061,
            flutes=16,
        )
        cylinder(0, y, 0.672, 0.076, 0.059, brass, 20)
        box(0, y, 0.685, 0.36, 0.351, 0.048, rail, 0.009)
    box(0, 0, h - 0.071, w - 0.118, d - 0.114, 0.055, walnut, 0.009, 0.093)
    box(0, 0, h - 0.052, w - 0.037, d - 0.031, 0.019, brass, 0.006, 0.099)
    box(0, 0, h - 0.025, w, d, 0.05, elm, 0.014, 0.044, 2, grain=1)
    for s in [-1, 1]:
        box(0, s * (d * 0.5 - 0.044), h + 0.0007, w - 0.088, 0.004, 0.0017, brass, step=0.076)
        box(s * (w * 0.5 - 0.044), 0, h + 0.0007, 0.004, d - 0.091, 0.0017, brass, step=0.076)


def screen(x, y, w, h, greenery=True):
    """Freestanding low privacy screen at the end of a table bay."""
    with frame(x, y):
        box(0, 0, 0.076, w - 0.06, 0.23, 0.147, soot, 0.013, 0.13)
        box(0, 0, 0.31, w, 0.229, 0.422, grain, 0.016, 0.103)
        for i in range(2 * int(w / 0.144) + 1):
            xx = (i - int(w / 0.144)) * 0.071
            box(xx, 0, 0.335, 0.041, 0.259, 0.367, walnut, 0.005, 0.166)
        box(0, 0, 0.552, w + 0.023, 0.286, 0.073, oak, 0.009, 0.092)
        box(0, 0, 0.512, w, 0.271, 0.011, brass)
        for s in [-1, 1]:
            box(s * (w * 0.5 - 0.044), 0, (h + 0.6) * 0.5, 0.055, 0.07, h - 0.492, grain, 0.009, 0.126)
            box(s * (w * 0.5 - 0.044), 0, h + 0.039, 0.06, 0.08, 0.053, gold, 0.006)
        box(0, 0, h - 0.014, w, 0.08, 0.062, walnut, 0.012, 0.13)
        if greenery:
            box(0, 0, 0.652, w - 0.196, 0.22, 0.132, jade2, 0.017, 0.099)
            box(0, 0, 0.725, w - 0.24, 0.17, 0.026, sand)
            rr = random.Random(round(170 * y))
            for j in range(int(w * 5)):
                cx = (j - (int(w * 5) - 1) * 0.5) * 0.16
                for k in range(9):
                    a = 2.4 * k
                    with frame(cx, 0, 0.701, a):
                        r = rr.uniform(0.068, 0.231)
                        height = rr.uniform(0.181, 0.365)
                        pts = []
                        mid = []
                        for i in range(7):
                            t = i / 6
                            p = (r * t**1.52, 0.012 * sin(pi * t), height * (t + 0.21 * sin(pi * t)))
                            mid.append(p)
                            for sign in [-1, 0, 1]:
                                v = 0.039 * sign * sin(0.032 + t * 3.08)
                                pts.append((p[0], v + p[1], p[2] - 0.35 * abs(v)))
                        add(rr.choice([leaf, leaf2, leaf3]), pts, grid(2, 6))
                        if k % 3 == 1:
                            path(mid, 0.0016, leaf2, 4)
        else:
            box(0, 0, 0.837, w - 0.096, 0.035, 0.491, linen, 0.008, 0.13)
            for j in range(7):
                box((j - 3) * 0.188, 0, 0.854, 0.021, 0.052, 0.527, walnut, 0.003)
            box(0, 0, 1.063, w - 0.071, 0.057, 0.019, gold)


def dining():
    bench()
    assembly("15 · 卡座 / 半高隔扇与绿植")
    screen(-3.315, 0.938, 2.29, 1.174)
    screen(-3.423, 3.613, 2.055, 1.117, False)
    screen(-3.36, 6.256, 2.172, 1.154)
    screen(3.498, 6.454, 1.786, 1.112, False)
    tree(-1.828, 0.933, 0, 1.08, 193)
    for i, (x, y, num) in enumerate(TABLES):
        large = num == 4
        w, d = (0.93, 1.527) if large else (0.85, 0.852)
        tag = str(i + 1).zfill(2)
        assembly(
            "2" + str(i + 1) + " · " + tag + " 桌 / 桌椅",
            tableNo=tag,
            capacity=num,
            centerX=x,
            centerY=y,
            tableW=w,
            tableD=d,
        )
        with frame(x, y):
            pedestal(w, d, large)
            if large:
                for s in [-1, 1]:
                    chair(0.754, s * 0.361, -pi / 2 + 0.031 * s, leather)
            else:
                for s in [-1, 1]:
                    chair(s * 0.708, 0.019 * s, -pi / 2 * s + 0.021 * (i - 1), pinecloth)
            assembly("3" + str(i + 1) + " · " + tag + " 桌 / 餐具", tableNo=tag)
            settings(i, w, d, TOP)
