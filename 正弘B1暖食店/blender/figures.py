"""Articulated, fully modelled staff and guests. Local neutral stance faces -Y.
The section profiles use metres and the hip is the datum for the upper body.
"""

from tableware import *

auburn = material("栗棕发色", "43281e", 0.49)
hairshine = material("发丝暖光", "574035", 0.51)
skin2 = material("暖肤色", "e3ac84", 0.62)
eyes = material("瞳色", "241719", 0.43)
lip = material("唇色", "994f40", 0.61)
blush = material("暖颊", "d99173", 0.7)
shirt = swatch("白棉衬衣", "linen", (0.6, 0.6), 0.82, 0.0006, 1.0, "f3ece0")
wool = swatch("卡其针织", "linen", (0.26, 0.26), 0.9, 0.0007, 1.0, "d2a57f")
trousers = swatch("墨色长裤", "linen", (0.71, 0.71), 0.84, 0.0008, 1.0, "353036")
indigo = swatch("靛蓝衬衣", "linen", (0.6, 0.6), 0.86, 0.0006, 1.0, "415775")
apron = swatch("松石围裙", "linen", (0.5, 0.5), 0.78, 0.0005, 1.0, "235248")
cap = swatch("厨师服", "linen", (0.3, 0.3), 0.82, 0.0003, 1.0, "f9f8f2")


def tailored(mat, rows, n=24, theta=pi, front=0, fold=0.0, closed=True):
    # Tuple format (z, width radius, depth radius, front/back displacement, lateral displacement).
    coords = []
    uv = []
    for h, rx, ry, cy, *extra in rows:
        cx = extra[0] if extra else 0
        for j in range(n + 1):
            a = (2 * j / n - 1) * theta + front
            d = 1 + fold * sin(a * 9 + 0.34 * h)
            coords.append((cx + d * sin(a) * rx, cy - d * cos(a) * ry, h))
            uv.append(((j / n) * theta * 0.53, h * 1.56))
    faces = list(grid(n, len(rows) - 1))
    if closed and theta == pi:
        end = (n + 1) * (len(rows) - 1)
        faces.extend([tuple(range(n - 1, -1, -1)), tuple(range(end, end + n))])
    add(mat, coords, faces, uv)


def limb(p, q, r, rad, mat, fold=0.018, oval=0.93):
    v = Vector(q) - Vector(p)
    with frame(*p, rot=v.to_track_quat("Z", "Y").to_matrix()):
        rows = []
        for t, f in [
            (-0.087, 0.33),
            (-0.045, 0.79),
            (0.0, 0.951),
            (0.113, 1.034),
            (0.461, 1.02),
            (0.717, 1.02),
            (0.871, 0.98),
            (0.947, 1.039),
            (1, 0.995),
            (1.041, 0.69),
            (1.072, 0.28),
        ]:
            a = (r + (rad - r) * clamp(t)) * f
            rows.append((v.length * t, a, a * oval, 0.0))
        tailored(mat, rows, 14, fold=fold)


def hand(wrist, index, mat, sign):
    origin = Vector(wrist)
    d = Vector(index) - origin
    with frame(*wrist, rot=d.to_track_quat("Z", "Y").to_matrix()):
        length = d.length
        tailored(
            mat,
            [
                (0, 0.024, 0.022, 0),
                (0.24 * length, 0.031, 0.022, 0),
                (0.42 * length, 0.036, 0.021, 0),
                (0.64 * length, 0.035, 0.017, 0.0),
                (0.69 * length, 0.029, 0.013, 0),
            ],
            16,
        )
        for j in [-1.5, -0.5, 0.5, 1.5]:
            x = 0.0163 * j
            start = (x, 0, length * 0.561)
            m = (x * 1.028, -0.006, length * (0.828 - 0.016 * j * j))
            e = (x * 0.979, -0.014, length * (1 - 0.061 * j * j))
            rod(start, m, 0.009, mat, 8, 0.008)
            pill(*m, 0.008, 0.008, 0.009, mat, 8, 4)
            rod(m, e, 0.008, mat, 8, 0.007, 0.003)
        limb((0.018 * sign, 0.004, length * 0.241), (0.044 * sign, -0.012, length * 0.672), 0.0129, 0.009, mat, 0)


def shoe_pair(side, ankle, turn, mat=shoe):
    with frame(ankle[0], ankle[1], 0, turn):
        cylinder(0, -0.045, 0.027, 0.064, 0.039, rubber, 19, bevel=0.009, sy=2.12)
        tailored(
            mat,
            [
                (0.041, 0.064, 0.133, -0.041),
                (0.068, 0.065, 0.136, -0.042),
                (0.082, 0.058, 0.119, -0.034),
                (0.115, 0.048, 0.064, 0.004),
                (0.128, 0.047, 0.057, 0.008),
            ],
            18,
        )
        for i in range(3):
            box(0, -0.113 + 0.018 * i, 0.091 + 0.007 * i, 0.066, 0.006, 0.004, linen, 0.002)


def lower(sit, hip, style):
    for side in [-1, 1]:
        ankle = (side * 0.119, -0.333 + 0.054 * side, 0.097) if sit else (side * 0.146, 0.005 + 0.042 * side, 0.097)
        knee = (side * 0.122, -0.344, 0.515) if sit else (side * 0.114, -0.037 + 0.021 * side, 0.494)
        crotch = (side * 0.088, -0.007, hip)
        limb(crotch, knee, 0.094, 0.074, trousers)
        limb(knee, ankle, 0.074, 0.059, trousers)
        pill(*knee, 0.07, 0.071, 0.07, trousers, 14, 7)
        shoe_pair(side, ankle, 0.085 * side, shoe if style != 2 else walnut)


def haircap(mat, style):
    n = 36
    m = 10
    vs = []
    uv = []
    for j in range(m + 1):
        for i in range(n + 1):
            a = (2 * i / n - 1) * pi
            back = (1 - cos(a)) * 0.5
            fringe = 0.021 * sin(a * 3.4 + 0.51) + 0.004 * cos(a * 8.2)
            end = 1.127 + back * 1.183 + fringe * 5.54 + (0.213 if style == 2 else 0.134 if style == 3 else 0)
            t = 0.002 + (end - 0.002) * j / m
            r = 1 + 0.019 * cos(13 * a + 0.52 * t)
            vs.append((sin(a) * 0.099 * sin(t) * r, 0.014 - cos(a) * 0.11 * sin(t) * r, 0.149 * cos(t) + 0.009))
            uv.append((i / n, j / m))
    add(mat, vs, grid(n, m, True), uv)
    for side in [-1, 1]:
        pts = cubic(
            (side * 0.059, -0.044, 0.075),
            (side * 0.091, -0.038, 0.044),
            (side * 0.095, -0.04, 0.018),
            (side * 0.087, -0.032, -0.04),
            11,
        )
        path(pts, 0.014, mat, 9, [0.012 * (1 - j / 13) + 0.001 for j in range(12)])
    for j in range(0 if style == 0 else 4):
        pts = cubic(
            (-0.071 + j * 0.008, -0.033, 0.084 + j * 0.009),
            (-0.087 + j * 0.022, -0.118, 0.012 + j * 0.031),
            (0.043 + j * 0.021, -0.094, 0.098 + j * 0.019),
            (0.087, -0.024, 0.031 + 0.012 * j),
            16,
        )
        path(pts, 0.018, mat, 9, [0.001 + (0.018 - 0.002 * j) * sin(pi * k / 16) ** 0.65 for k in range(17)])
    if style == 1:
        pill(0, 0.131, 0.047, 0.073, 0.074, 0.081, mat, 24, 13)
        torus(0, 0.091, 0.079, 0.052, 0.008, brass, 24, 6)
        rod((-0.099, 0.129, -0.017), (0.112, 0.117, 0.14), 0.0037, brass)
        pill(0.116, 0.117, 0.144, 0.011, 0.01, 0.012, red, 10, 6)
    elif style == 2:
        tailored(
            mat,
            [
                (-0.221, 0.094, 0.081, 0.072),
                (-0.187, 0.102, 0.081, 0.061),
                (-0.079, 0.102, 0.099, 0.048),
                (0.055, 0.093, 0.09, 0.032),
                (0.107, 0.071, 0.071, 0.034),
            ],
            28,
            fold=0.031,
        )
        for s in [-1, 1]:
            pts = cubic(
                (s * 0.061, -0.053, 0.092),
                (s * 0.122, -0.041, 0.006),
                (s * 0.069, -0.04, -0.116),
                (s * 0.104, -0.063, -0.23),
                13,
            )
            path(pts, 0.022, mat, 10, [0.029 * (1 - 0.87 * (i / 13) ** 4) for i in range(14)])


def face(style, surface):
    # Rounded jaw and cheekbones; the eyes are kept simple to suit the miniature scale.
    male = style in [0, 3]
    hm = hair if style != 2 else auburn
    tailored(
        surface,
        [
            (-0.117, 0.018, 0.031, -0.037),
            (-0.107, 0.043, 0.054, -0.028),
            (-0.086, 0.065, 0.076, -0.015),
            (-0.05, 0.082, 0.091, -0.001),
            (-0.013, 0.088, 0.098, 0.003),
            (0.016, 0.087, 0.097, 0.004),
            (0.066, 0.083, 0.093, 0.006),
            (0.091, 0.074, 0.082, 0.01),
            (0.113, 0.05, 0.065, 0.012),
            (0.126, 0.018, 0.033, 0.012),
        ],
        32,
    )
    for side in [-1, 1]:
        with frame(0.085 * side, 0.003, -0.026, roll=0.146 * side):
            pill(0, 0, 0, 0.017, 0.019, 0.031, surface, 12, 8)
            pill(0.01 * side, -0.006, 0.001, 0.009, 0.013, 0.019, blush, 10, 6)
            if not male:
                pill(0.004 * side, -0.002, -0.028, 0.0061, 0.0061, 0.0061, gold, 10, 6)
        with frame(0.0365 * side, -0.0845, -0.009, a=0.46 * side):
            pill(0, -0.002, 0, 0.0068, 0.004, 0.0096, eyes, 12, 7)
            pill(-0.002, -0.0054, 0.004, 0.0023, 0.001, 0.0023, white, 8, 5)
            brow = cubic(
                (-0.015, -0.003, 0.018 - side * 0.001),
                (-0.007, -0.006, 0.022),
                (0.004, -0.006, 0.024),
                (0.017, -0.002, 0.018 + side * 0.001),
                8,
            )
            path(brow, 0.0027 if male else 0.0019, hm, 6)
            if not male:
                path([(-0.009, -0.001, 0.005), (0.004, -0.004, 0.008), (0.011, -0.002, 0.007)], 0.0013, hm, 5)
        if style == 3:
            with frame(side * 0.037, -0.092, -0.01, a=side * 0.314, tilt=pi / 2):
                torus(0, 0, 0, 0.028, 0.00185, rail, 30, 5, 0.821)
            rod((side * 0.065, -0.084, -0.009), (side * 0.092, 0.012, -0.004), 0.0019, rail, 6)
    if style == 3:
        rod((-0.012, -0.101, -0.009), (0.012, -0.101, -0.009), 0.0018, rail, 7)
    pill(0, -0.0934, -0.033, 0.0106, 0.009, 0.0131, surface, 12, 7)
    path(
        cubic(
            (-0.019, -0.0885, -0.059),
            (-0.012, -0.093, -0.069),
            (0.012, -0.093, -0.069),
            (0.019, -0.0885, -0.059),
            11,
        ),
        0.0018,
        lip,
    )
    haircap(hm, style)
    if style == 0:
        # Low pleated chef's hat with the restaurant's red piping.
        cylinder(0, 0.009, 0.104, 0.105, 0.069, cap, 32, 0.108, 0.004, 1.052)
        cylinder(0, 0.009, 0.083, 0.106, 0.009, darkcloth, 32, sy=1.05)
        lathe(
            0,
            0.009,
            0.119,
            [
                (0.103, 0),
                (0.113, 0.026),
                (0.131, 0.059),
                (0.129, 0.092),
                (0.111, 0.111),
                (0.077, 0.119),
                (0.032, 0.121),
            ],
            cap,
            64,
            0.041,
            32,
            sy=1.01,
            cap=True,
        )
        icon(0, -0.104, 0.115, 0.048, red)


def figure(style):
    """Chef (0), host (1), guest in knit (2), guest in blue (3)."""
    sit = style >= 2
    male = style in (0, 3)
    uniform = style <= 1
    width = 1.02 if male else 0.92
    surface = skin if male else skin2
    hip = [0.919, 0.864, 0.556, 0.562][style]
    top = [cap, shirt, wool, indigo][style]
    lower(sit, hip, style)
    with frame(z=hip):
        ry = -0.028 if sit else -0.009
        rows = [
            (-0.061, 0.178, 0.112, 0.005),
            (-0.031, 0.187, 0.123, 0.0),
            (0.069, 0.179, 0.124, 0.002),
            (0.154, 0.156, 0.115, 0.002),
            (0.227, 0.161, 0.111, ry * 0.51),
            (0.329, 0.184, 0.128, ry * 0.8),
            (0.401, 0.192, 0.123, ry),
            (0.45, 0.191, 0.104, ry),
            (0.481, 0.161, 0.084, ry),
            (0.501, 0.104, 0.066, ry),
            (0.51, 0.064, 0.054, ry),
        ]
        tailored(top, [(z, r * width, rad, y) for z, r, rad, y in rows], 28, fold=0.017)
        tailored(
            surface,
            [
                (0.47, 0.056, 0.049, ry),
                (0.52, 0.051, 0.052, ry - 0.002),
                (0.584, 0.05, 0.049, ry - 0.017),
                (0.61, 0.052, 0.052, ry - 0.026),
            ],
            16,
        )
        # Draped apron, reinforced straps, name pin, snaps and piping.
        if uniform:
            a = darkcloth if style == 0 else apron
            tailored(
                a,
                [
                    (-0.183, 0.213, 0.166, -0.006),
                    (-0.071, 0.211, 0.159, -0.004),
                    (0.042, 0.192, 0.144, -0.004),
                    (0.137, 0.173, 0.13, -0.001),
                    (0.19, 0.169, 0.125, 0),
                ],
                24,
                1.936,
                fold=0.025,
                closed=False,
            )
            tailored(
                a,
                [
                    (0.179, 0.176, 0.134, 0.0),
                    (0.242, 0.172, 0.132, ry),
                    (0.353, 0.201, 0.141, ry),
                    (0.402, 0.208, 0.14, ry),
                ],
                16,
                0.697,
                closed=False,
            )
            tailored(a, [(0.141, 0.184, 0.134, 0), (0.187, 0.181, 0.132, 0)], 26)
            for sign in [-1, 1]:
                pts = cubic(
                    (sign * 0.121, -0.115 + ry, 0.385),
                    (sign * 0.112, -0.096, 0.475),
                    (sign * 0.098, -0.067, 0.51),
                    (sign * 0.081, -0.018, 0.509),
                )
                path(pts, 0.014, a, 8)
                pill(sign * 0.103, -0.124 + ry, 0.376, 0.007, 0.003, 0.007, brass, 9, 6)
            icon(0, -0.145 + ry, 0.325, 0.086, white)
            box(0.01, -0.15 + ry, 0.24, 0.083, 0.006, 0.022, paper, 0.002)
            if style == 1:
                with frame(0, -0.103, 0.469, roll=0.31):
                    box(-0.032, 0, 0, 0.057, 0.025, 0.037, darkcloth, 0.009)
                    box(0.032, 0, 0, 0.057, 0.025, 0.037, darkcloth, 0.009)
                    box(0, -0.012, 0, 0.031, 0.025, 0.026, red, 0.009)
        else:
            for sign in [-1, 1]:
                # Individual lapels, each fitted to the chest.
                points = [
                    (sign * a, b + ry, z)
                    for a, b, z in [
                        (0.0, -0.132, 0.363),
                        (0.064, -0.128, 0.408),
                        (0.092, -0.066, 0.493),
                        (0.041, -0.064, 0.506),
                        (0.019, -0.109, 0.442),
                    ]
                ]
                add(shirt, points, [(0, 1, 4), (1, 2, 4), (2, 3, 4)])
            for z in [0.166, 0.231, 0.296, 0.361]:
                pill(0.0, -0.131 + ry, z, 0.006, 0.004, 0.006, brass, 10, 6)
        collar = shirt if style else cap
        tailored(
            collar, [(0.479, 0.089, 0.077, ry), (0.502, 0.081, 0.067, ry), (0.53, 0.063, 0.063, ry - 0.003)], 20
        )
        if not style:
            torus(0, ry - 0.002, 0.53, 0.063, 0.003, darkcloth, 21, 5)
        # Eyes and chins point at the patron, dish or companion.
        with frame(
            0.0,
            ry - 0.054,
            0.688 if male else 0.659,
            a=[-0.358, 0.199, -0.078, 0.111][style],
            tilt=[0.262, 0.023, 0.073, 0.166][style],
            roll=[0.028, 0.024, -0.066, 0.033][style],
        ):
            face(style, surface)
    # Shoulder and elbow positions, wrist and fingertips in the local pose.
    reach = [
        [
            ((-0.268, -0.141, 1.145), (-0.302, -0.389, 1.162), (-0.314, -0.532, 1.159)),
            ((0.242, -0.087, 1.134), (0.086, -0.348, 1.215), (-0.018, -0.447, 1.164)),
        ],
        [
            ((-0.245, -0.063, 1.037), (-0.252, -0.311, 1.07), (-0.186, -0.402, 1.069)),
            ((0.226, -0.099, 1.038), (0.306, -0.334, 1.092), (0.32, -0.469, 1.066)),
        ],
        [
            ((-0.238, -0.127, 0.769), (-0.144, -0.338, 0.826), (-0.077, -0.426, 0.814)),
            ((0.244, -0.171, 0.817), (0.139, -0.248, 1.015), (0.055, -0.245, 1.037)),
        ],
        [
            ((-0.212, -0.192, 0.818), (-0.116, -0.345, 0.939), (-0.071, -0.451, 0.952)),
            ((0.241, -0.129, 0.773), (0.189, -0.343, 0.824), (0.107, -0.458, 0.823)),
        ],
    ][style]
    for side, (elbow, wrist, index) in zip([-1, 1], reach):
        shoulder = (side * width * 0.174, -0.029 if sit else -0.015, hip + 0.406)
        limb(shoulder, elbow, 0.073 * width, 0.059 * width, top)
        pill(*shoulder, 0.068 * width, 0.082 * width, 0.071 * width, top, 14, 8)
        pill(*elbow, 0.059, 0.057, 0.056, top, 14, 8)
        cuff = Vector(wrist).lerp(Vector(elbow), 0.27 if uniform else 0.168)
        limb(elbow, cuff, 0.059 * width, 0.047 * width, top)
        limb(cuff, wrist, 0.038 * width, 0.026, surface, 0)
        limb(
            cuff.lerp(Vector(elbow), 0.053),
            cuff.lerp(Vector(wrist), 0.23),
            0.05 * width,
            0.047 * width,
            shirt if uniform else top,
        )
        hand(wrist, index, surface, side)
    if style == 2:
        tea(0.075, -0.275, 0.999, 1.201, True)
    if style == 3:
        for i in [-1, 1]:
            rod((-0.112 + i * 0.006, -0.319, 1.016), (-0.023 + i * 0.004, -0.553, 0.884), 0.004, grain, 8, 0.002)
    if style == 0:
        rod((0.079, -0.311, 1.204), (-0.124, -0.632, 1.169), 0.008, walnut)
        pill(-0.137, -0.652, 1.167, 0.032, 0.047, 0.015, steel, 12, 6)


def people():
    for i, (x, y, a, label, role) in enumerate(
        [
            (-0.16, 7.721, 0.113, "明档厨师", "chef"),
            (2.703, 1.148, -1.409, "迎宾员", "host"),
            (4.081, 5.699, -pi / 2, "窗边食客", "guest"),
            (2.681, 5.659, pi / 2, "过道食客", "guest"),
        ]
    ):
        assembly(str(41 + i) + " · " + label, actor=role)
        with frame(x, y, 0, a):
            figure(i)
