// Gold hour chapters, attic glazing and parapets from the corner photographed
// in https://www.jinshui.gov.cn/bmdt/9798476.jhtml (published 2025-12-19).
// Dimensions are fitted to the Blender construction in blender/bank_clock.py.
import { Vector2, LatheGeometry, RingGeometry, CircleGeometry, Matrix4 } from 'three';
import { builder, frame } from './facade-kit.mjs';

const group = '交通银行 · 钟楼窗格与石栏';
const front = frame(317.59, -724.891, -30.896, 25.903);
const span = Math.hypot(30.896, 25.903);
const mid = span / 2;
const off = (x, y, z) => new Matrix4().makeTranslation(x, y, z);

export function refineBank(doc) {
  const nodes = new Map(
    doc
      .getRoot()
      .listNodes()
      .map((n) => [n.getName(), n]),
  );
  if (!nodes.has('交行 · 方钟塔 · 第1钟面 / 冰蓝钟盘') || nodes.has(group)) return;
  const { material, box, add, finish } = builder(doc, group, '交行细部');
  const bronze = material('古铜分隔', 0x584733, 0.59, 0.32, 0xffbf79, 0.034);
  const gold = material('黄铜字钉', 0xc79e62, 0.48, 0.34, 0xffdd8a, 1.5);
  const rose = material('粉金漫射罩', 0xdeb3a6, 0.12, 0.32, 0xff775d, 0.78);
  const stone = material('花瓶石栏', 0xb3a693, 0.09, 0.54, 0xffae93, 0.13);
  const amber = material('琥珀夹胶玻璃', 0x7a8285, 0.27, 0.28, 0xffcc8d, 0.36);
  const cool = material('青蓝夹胶玻璃', 0x5698b3, 0.21, 0.22, 0x42bcf7, 0.33);
  const dial = material('珐琅时圈', 0x4c5263, 0.28, 0.33, 0x504c5f, 0.49);
  const bevel = material('香槟金壁灯', 0xe5b779, 0.26, 0.28, 0xffc478, 1.16);

  // Retain the split mullions from the original mesh. The front of each
  // original window is 1.65 m behind the wall datum, the bronzework 1.53 m.
  const edges = [
    [283.751, -669.176],
    [286.694, -698.988],
    [317.59, -724.891],
    [344.073, -722.448],
  ];
  const baluster = new LatheGeometry(
    [
      [0.11, 0],
      [0.11, 0.07],
      [0.064, 0.12],
      [0.103, 0.23],
      [0.051, 0.37],
      [0.066, 0.43],
      [0.099, 0.48],
      [0.099, 0.52],
    ].map(([x, y]) => new Vector2(x, y)),
    8,
  );
  for (let i = 0; i < 3; i++) {
    const [x, z] = edges[i],
      dx = edges[i + 1][0] - x,
      dz = edges[i + 1][1] - z;
    const wall = frame(x + dx, z + dz, -dx, -dz),
      width = Math.hypot(dx, dz);
    const bays = i === 1 ? 9 : Math.round(width / 4.05);
    const pitch = width / bays,
      r = Math.min(1.35, pitch * 0.31);
    for (let j = 0; j < bays; j++) {
      const u = (j + 0.5) * pitch;
      box(wall, amber, u - r + 0.08, u + r - 0.08, 34.44, 36.18, -1.68, -1.619);
      box(wall, bronze, u - r, u + r, 36.15, 36.27, -1.65, -1.49);
      // Stone cap and raised central tablet above the paired transoms.
      box(wall, stone, u - r + 0.06, u + r - 0.06, 36.27, 36.77, -1.61, -1.31);
      box(wall, bronze, u - r, u + r, 36.74, 36.83, -1.56, -1.27);
      box(wall, stone, u - 0.22, u + 0.22, 39.08 + r - 0.05, 39.08 + r + 0.39, -0.71, -0.435);
      if (j > 0) {
        const s = j * pitch;
        box(wall, stone, s - 0.34, s + 0.34, 34.47, 35.94, -0.63, -0.34);
        box(wall, bevel, s - 0.16, s + 0.16, 34.55, 35.86, -0.345, -0.314);
      }
    }
    // Three runs of turned stone balusters on the street-facing parapet.
    box(wall, stone, 0.43, width - 0.43, 42.1, 42.28, -0.96, -0.42);
    box(wall, stone, 0.43, width - 0.43, 42.79, 42.91, -0.94, -0.46);
    box(wall, rose, 0.44, width - 0.44, 42.28, 42.315, -0.58, -0.51);
    const posts = Math.ceil(width / 4.5),
      run = (width - 1.34) / posts;
    for (let j = 0; j <= posts; j++) {
      const u = 0.67 + j * run;
      box(wall, stone, u - 0.185, u + 0.185, 42.24, 42.94, -0.93, -0.48);
      box(wall, stone, u - 0.23, u + 0.23, 42.94, 43.025, -0.96, -0.42);
      if (j < posts)
        for (let k = 1; k < 10; k++) add(wall, stone, baluster, u + (run * k) / 10, 42.28, -0.69, 1, 1, 1);
    }
  }

  // The three blue slots are stepped to clear the two masonry terraces.
  for (const [bottom, top, d] of [
    [42.22, 45.54, -1.55],
    [45.78, 49.13, -2.95],
  ]) {
    for (let i = -1; i <= 1; i++) {
      const s = mid + 1.22 * i;
      box(front, cool, s - 0.326, s + 0.326, bottom, top, d - 0.07, d);
      for (let j = 1; j < 3; j++) {
        const y = bottom + ((top - bottom) * j) / 3;
        box(front, bronze, s - 0.36, s + 0.36, y - 0.025, y + 0.025, d, d + 0.06);
      }
    }
    box(front, rose, mid - 1.65, mid + 1.65, top - 0.068, top, d - 0.1, d + 0.065);
  }
  // Reuse the actual arched window geometry. Do not replace the glass
  // material shared by all the lower bays or the existing brass grille.
  for (const floor of [1, 2]) {
    nodes
      .get('交行 · 退台山花 · ' + floor + ' / 高区内凹拱窗')
      .getMesh()
      .listPrimitives()[0]
      .setMaterial(floor === 1 ? cool : amber);
  }

  // The Roman hour strokes stand between the chapter ring and the original
  // clock hands. All four hands and pivots keep their original orientation.
  const centre = front.clone().multiply(off(mid, 0, -8.35));
  const ring = new RingGeometry(1.415, 1.866, 96);
  const inner = new RingGeometry(1.25, 1.27, 96);
  const hours = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  for (let side = 0; side < 4; side++) {
    const f = centre
      .clone()
      .multiply(new Matrix4().makeRotationY((side * Math.PI) / 2))
      .multiply(off(0, 0, 4.31));
    add(f, dial, ring, 0, 51.99, 0.409, 1, 1, 1);
    add(f, bronze, inner, 0, 51.99, 0.337, 1, 1, 1);
    for (let j = 0; j < 12; j++) {
      const digit = hours[j],
        hour = f
          .clone()
          .multiply(off(0, 51.99, 0))
          .multiply(new Matrix4().makeRotationZ((-j * Math.PI) / 6))
          .multiply(off(0, 1.639, 0));
      let x = -[...digit].reduce((w, c) => w + (c === 'I' ? 0.105 : 0.235), 0) / 2;
      for (const c of digit) {
        const advance = c === 'I' ? 0.105 : 0.235;
        for (const t of c === 'I' ? [0] : [-1, 1]) {
          const stroke = hour
            .clone()
            .multiply(off(x + advance / 2 + (c === 'V' ? t * 0.045 : 0), 0, 0))
            .multiply(new Matrix4().makeRotationZ(-t * (c === 'X' ? 0.46 : 0.278)));
          box(stroke, gold, -0.026, 0.026, -0.167, 0.167, 0.409, 0.417);
        }
        x += advance;
      }
    }
    for (const u of [-3.94, 3.94]) {
      box(f, stone, u - 0.15, u + 0.15, 49.75, 54.36, 0.273, 0.324);
      box(f, rose, u - 0.048, u + 0.048, 49.81, 54.28, 0.318, 0.34);
    }
  }

  // Recessed lamps inside the eight original circular drum windows.
  const backlight = new CircleGeometry(0.303, 32);
  for (let i = 0; i < 8; i++) {
    const f = centre.clone().multiply(new Matrix4().makeRotationY((i * Math.PI) / 4));
    add(f, rose, backlight, 0, 55.68, 3.86 * Math.cos(Math.PI / 8) + 0.089, 1, 1, 1);
  }
  // Bronze sconces flank the public doors on the stone piers. All parts
  // remain outside the clear width of each entrance.
  for (let i = 0; i < 3; i++)
    for (const sign of [-1, 1]) {
      const u = ((i + 0.5) * span) / 3 + sign * 4.73;
      box(front, bronze, u - 0.18, u + 0.18, 2.65, 4.18, -0.48, -0.27);
      box(front, bevel, u - 0.118, u + 0.118, 2.79, 4.04, -0.27, -0.14);
      for (const y of [2.77, 3.11, 3.75, 4.06])
        box(front, bronze, u - 0.156, u + 0.156, y - 0.032, y + 0.032, -0.27, -0.11);
    }
  finish();
}
