// Street side of Xintian 360. Dimensions are fitted to the east aerial view
// (Winshang news733242), plus the Zhaoguang 778/779/780 media schedules.
// The sign artwork is typeset here; none of the photographs are distributed.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  PlaneGeometry,
  Shape,
  ExtrudeGeometry,
  IcosahedronGeometry,
} from 'three';
import { frame, lightMap } from './facade-kit.mjs';

export function eastStreet(doc, kit) {
  const { box, face, material, add, wall, metal, light, charcoal, booth } = kit;
  const world = frame(0, 0, 1, 0);
  const mass = (m, x, r, z, q, b, t) => box(world, m, x, r, b, t, z, q);
  const graphite = material('北塔 · 细灰钢板', 0x435059, 0.52, 0.33);
  const bronze = material('底商 · 烟铜边框', 0x55433a, 0.45, 0.31);
  const limestone = material('屋顶 · 包边铝板', 0xdbd7cd, 0.18, 0.49);
  const sill = material('北塔 · 铂色肋', 0x899596, 0.46, 0.36);
  const stone = material('招银大厦 · 灰麻石', 0x424347, 0.08, 0.57);
  const red = material('旗帜与标识', 0xd62525, 0.07, 0.62, 0xff3527, 0.22);
  const roof = material('屋面 · 水泥砂浆', 0x9f9483, 0.05, 0.75);
  const hvac = material('屋面 · 风机百叶', 0x949796, 0.41, 0.53);
  const gold = material('商场入口 · 香槟金', 0xbd9969, 0.58, 0.32, 0xffc577, 0.18);

  const font =
    [
      process.env.GUOMAO_FONT,
      '/usr/share/fonts/adobe-source-han-sans/SourceHanSansCN-Bold.otf',
      '/usr/share/fonts/noto-cjk/NotoSansCJK-Bold.ttc',
      'C:/Windows/Fonts/msyhbd.ttc',
      '/System/Library/Fonts/PingFang.ttc',
    ].find((p) => p && existsSync(p)) || 'Noto-Sans-CJK-SC-Bold';
  function board(label, w, h, color, words, size, intensity, ink = '#ffffff') {
    const rows = Array.isArray(words) ? words : [words];
    const strip = label === '店招 · 背光字';
    const args = [
      '-size',
      w + 'x' + h,
      'xc:' + color,
      '-font',
      font,
      '-gravity',
      'center',
      '-pointsize',
      String(size),
      '-fill',
      ink,
    ];
    for (let i = 0; i < rows.length; i++) {
      const y = Math.round((i - (rows.length - 1) * 0.5) * ((h * 0.86) / rows.length));
      if (rows[i] === '♥') {
        // A vector heart keeps the campaign motif independent of font coverage.
        args.push('-draw', "fill '#d2ffff' path 'M 127,449 C 10,363 75,303 127,354 C 193,301 233,373 127,449 Z'");
      } else if (strip) {
        const x = Math.round(w * ((i + 0.5) / rows.length - 0.5));
        args.push('-annotate', (x < 0 ? '' : '+') + x + '+0', rows[i]);
      } else args.push('-annotate', '+0' + (y < 0 ? '' : '+') + y, rows[i]);
    }
    const png = execFileSync(process.env.MAGICK_BIN || 'magick', [...args, '-strip', 'png24:-'], {
      maxBuffer: 4e6,
    });
    const tex = doc
      .createTexture('国贸 · ' + label)
      .setImage(png)
      .setMimeType('image/png');
    return material(label, 0xe6ebed, 0.03, 0.39, 0xffffff, intensity).setBaseColorTexture(tex).setEmissiveTexture(tex);
  }
  const pink = board('北区 · 城市竖屏', 256, 990, '#fc3fa9', ['我', '♥', '郑', '州'], 112, 0.96, '#d6ffff');
  const love = board('南区 · 城市弧屏', 1152, 500, '#f42087', ['想见你的风', '吹到了郑州'], 145, 0.69);
  const sign = board('街口 · 商场标牌', 960, 125, '#23232a', '新 田 3 6 0 广 场', 86, 0.83);
  const branch = board('北塔 · 招银楼铭', 768, 173, '#424347', '招 银 大 厦', 108, 0.21, '#efd09e');
  const banner = board('北塔 · 商业横屏', 896, 228, '#ec1840', '我 在 郑 州', 154, 1.32);
  const bank = board('首层银行铭牌', 960, 100, '#164783', '兴 业 银 行     INDUSTRIAL BANK', 57, 0.75);
  const towerSign = board(
    'A 座 · 晨曦竖屏',
    192,
    1280,
    '#3a6bb9',
    ['郑', '州', '花', '园', '路', '欢', '迎', '你'],
    106,
    1.2,
  );
  const logos = board(
    '店招 · 背光字',
    1664,
    112,
    '#201d1b',
    ['C A F É', 'A T E L I E R', 'B O O K S', 'G A L L E R Y'],
    48,
    1.0,
  );
  const lobbySign = board('北区 · 商业入口', 896, 112, '#272627', '新 田 3 6 0 广 场   |   国 贸 店', 62, 0.94);
  const shop = (f, w, y, roofY, n, front = 0, plain = false) => {
    for (let i = 0; i < n; i++) {
      const a = (w * i) / n,
        b = (w * (i + 1)) / n;
      box(f, charcoal, a, b, y, roofY, -1.25 + front, -1.12 + front);
      face(f, booth, a, b, y, roofY - 0.62, front - 1.1, (i + 3) % 4, 4);
      box(f, bronze, a, b, roofY - 0.71, roofY, front - 1.09, front + 0.17);
      if (!plain) face(f, logos, a + 0.15, b - 0.15, roofY - 0.66, roofY - 0.05, front + 0.18, i % 4, 4);
      box(f, light, a, b, roofY - 0.81, roofY - 0.74, front - 1.1, front + 0.14);
      face(f, wall, a, b, y, roofY - 0.84, front);
      for (let j = 0; j < 4; j++) {
        const c = a + ((b - a) * j) / 4;
        box(f, graphite, c, c + 0.065, y, roofY - 0.72, front - 0.13, front + 0.076);
      }
      box(f, metal, a, b, y + 0.06, y + 0.19, front - 0.24, front + 0.1);
      box(f, bronze, a - 0.08, a + 0.08, y, roofY, front - 1.12, front + 0.15);
    }
  };

  // The photographed roof runs right up to the parapet, with a membrane,
  // access routes, service sheds and aligned rows of axial fans.
  mass(roof, 77, 199.23, 475.9, 550.73, 25.1, 44.02);
  mass(roof, 199.1, 203.93, 485.5, 550.72, 43.87, 44.18);
  mass(limestone, 77, 199.26, 475.9, 476.32, 43.98, 44.92);
  mass(limestone, 77, 203.94, 550.3, 550.75, 43.96, 44.92);
  mass(limestone, 77, 77.5, 476.25, 550.3, 43.98, 44.9);
  mass(limestone, 198.97, 204.1, 485.5, 550.82, 44.78, 44.95);
  mass(limestone, 198.9, 199.32, 476.05, 485.49, 44.0, 44.79);
  // Close the triangular corner between the vertical LED and roof slab.
  const wedge = new Shape();
  wedge.moveTo(199.1, -475.93);
  wedge.lineTo(199.1, -485.56);
  wedge.lineTo(203.97, -485.56);
  wedge.closePath();
  add(
    world,
    roof,
    new ExtrudeGeometry(wedge, { depth: 35.48, bevelEnabled: false }).rotateX(-Math.PI / 2),
    0,
    9,
    0,
    1,
    1,
    1,
  );
  for (let i = 0; i < 47; i++) {
    const z = 476.8 + i * 1.56;
    mass(hvac, 77.4, 199.14, z, z + 0.036, 44.022, 44.045);
  }
  for (const x of [92, 124, 139, 173, 188, 196]) mass(limestone, x, x + 1.04, 476.3, 550.34, 44.05, 44.13);
  for (const z of [479, 493, 524, 541, 546]) mass(limestone, 77.43, 199.07, z, z + 0.97, 44.058, 44.136);
  const fan = new CylinderGeometry(1, 1, 1, 20);
  function fans(x, z, rows, cols, base = 44.13) {
    mass(hvac, x, x + 3.4 * cols, z, z + 3.4 * rows, base, base + 1.34);
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const a = x + 1.7 + 3.4 * i,
          b = z + 1.7 + 3.4 * j;
        add(world, limestone, fan, a, base + 1.36, b, 1.44, 0.24, 1.44);
        add(world, graphite, fan, a, base + 1.53, b, 1.27, 0.12, 1.27);
        add(world, hvac, fan, a, base + 1.66, b, 0.36, 0.11, 0.36);
        for (let k = 0; k < 4; k++)
          add(
            world,
            metal,
            new PlaneGeometry(2.51, 0.06).rotateX(-Math.PI / 2).rotateY(k * Math.PI * 0.25),
            a,
            base + 1.63,
            b,
            1,
            1,
            1,
          );
      }
  }
  fans(158, 481, 2, 4);
  fans(153, 543, 2, 5);
  fans(93, 480, 2, 7);
  fans(180, 535, 1, 4);
  // Plant curb, intake grilles and the raised access hatch by the front parapet.
  mass(graphite, 159, 171.4, 505, 517, 44, 44.46);
  mass(limestone, 159.1, 171.3, 505.1, 516.9, 44.46, 46.45);
  mass(hvac, 158.88, 171.5, 504.87, 517.12, 46.45, 46.63);
  for (let k = 0; k < 5; k++) {
    const z = 505.6 + k * 2.19;
    mass(graphite, 171.28, 171.39, z, z + 1.92, 44.83, 46.18);
    for (let j = 0; j < 7; j++) mass(hvac, 171.38, 171.48, z, z + 1.92, 44.9 + j * 0.19, 44.95 + j * 0.19);
  }
  for (let k = 0; k < 6; k++) mass(limestone, 159.35 + k * 2.1, 159.42 + k * 2.1, 505, 517, 46.63, 46.68);
  mass(graphite, 126, 152, 496, 521, 44, 45.92);
  mass(limestone, 126.22, 152.1, 496.08, 520.92, 44.73, 47.33);
  mass(roof, 125.95, 152.34, 495.87, 521.12, 47.33, 47.55);
  for (let k = 0; k < 11; k++) mass(hvac, 152.1, 152.23, 496.3 + k * 2.4, 496.4 + k * 2.4, 44.7, 47.3);
  for (const f of [frame(77, 550.75, 1, 0), frame(199.2, 475.85, -1, 0)]) {
    for (let i = 0; i < 31; i++) {
      const a = i * 3.94,
        b = a + 3.94;
      face(f, i % 4 ? graphite : stone, a, b, 25.2, 44, 0.04);
      box(f, metal, a, a + 0.102, 25.2, 44, -0.1, 0.26);
      for (const y of [25.4, 31.4, 37.4, 43.5]) box(f, metal, a, b, y, y + 0.16, 0.03, 0.25);
    }
  }
  // A vertically continuous tower screen wall on the east, folded into
  // horizontal rainscreen courses on the north elevation.
  const blue = [0x465c60, 0x42565a, 0x526465, 0x536869, 0x2f4143, 0x445657].map((v, i) =>
    material('北塔 · 镀膜玻璃 ' + i, v, 0.55, 0.16, 0x4d6a72, 0.075),
  );
  const lit = [0xffd39b, 0xffefcf, 0xbcddf4].map((v, i) =>
    material('北塔 · 深窗办公层 ' + i, v, 0.27, 0.31, v, 0.53 + 0.23 * i),
  );
  const rnd = (i) => {
    const n = Math.sin(i * 52.128 + 53.01) * 99345.36;
    return n - Math.floor(n);
  };
  const front = frame(199.3, 475.68, 0, -1);
  const strata = frame(193.55, 437.55, -1, 0);
  const crystal = (f, width, cols, y0, levels, top, screen) => {
    const floor = (top - y0) / levels;
    for (let i = 0; i < cols; i++) {
      const a = (i * width) / cols,
        b = ((i + 1) * width) / cols;
      box(f, screen ? sill : graphite, a - 0.038, a + 0.038, y0, top, -0.22, screen ? 0.18 : 0.09);
      for (let j = 0; j < levels; j++) {
        const y = y0 + j * floor;
        const seed = Math.floor(i / 3) * 43 + j * 421;
        const wmat = blue[Math.floor(rnd(j * 737 + i) * blue.length)];
        face(f, wmat, a, b, y, y + floor, -0.14);
        if (screen && rnd(j * 317 + i * 473) < 0.62) {
          // Half-lowered blinds break up the uninterrupted office reflection.
          face(
            f,
            blue[(i + j) % 6],
            a + 0.02,
            b - 0.02,
            y + floor * (0.58 + 0.26 * rnd(seed)),
            y + floor - 0.12,
            -0.128,
          );
        }
        if (rnd(seed) < 0.19 && j !== levels - 1) {
          const y2 = y + floor - 0.55;
          face(f, lit[seed % 3], a + 0.08, b - 0.062, y2 - (0.39 + 0.59 * rnd(i * 131 + j)), y2, -0.11);
          if ((i + j) % 2) face(f, sill, a + 0.04, b - 0.06, y2 - 0.24, y2 - 0.2, -0.091);
        }
        if (screen) face(f, graphite, a, b, y + 0.22, y + 0.83, -0.1);
      }
    }
    for (let j = 0; j < levels; j++) {
      const y = y0 + j * floor;
      box(f, screen ? graphite : sill, 0, width, y, y + (screen ? 0.105 : 0.39), -0.21, screen ? 0.026 : 0.22);
      if (!screen) {
        box(f, metal, 0, width, y + 1.24, y + 1.31, -0.11, 0.14);
        box(f, graphite, 0, width, y + 2.87, y + 3.04, -0.11, 0.17);
      }
    }
    box(f, metal, -0.1, width + 0.1, top - 0.16, top + 0.13, -0.36, 0.38);
  };
  mass(charcoal, 143.38, 193.17, 437.84, 475.39, 0.25, 105.7);
  mass(charcoal, 192.95, 199.04, 445.01, 475.47, 7.18, 105.8);
  mass(charcoal, 193.08, 199.0, 445.01, 452.2, 0.25, 7.2);
  crystal(front, 30.96, 29, 7.4, 27, 106, true);
  crystal(strata, 50.5, 32, 8.4, 27, 106, false);
  crystal(frame(143, 437.55, 0, 1), 38.13, 20, 8.4, 27, 106, false);
  crystal(frame(199.3, 444.72, -1, 0), 5.93, 5, 7.4, 27, 106, true);
  crystal(frame(193.55, 444.72, 0, -1), 7.17, 6, 8.4, 27, 106, true);
  crystal(frame(143.04, 475.68, 1, 0), 56.26, 32, 25.9, 22, 106, false);
  mass(graphite, 143, 193.5, 437.55, 475.68, 105.69, 106.1);
  mass(graphite, 193.5, 199.3, 444.72, 475.68, 105.68, 106.1);
  mass(metal, 145.2, 154.5, 440.1, 473.2, 106.09, 115.06);
  for (let i = 0; i < 16; i++) mass(graphite, 154.5, 154.67, 440.1, 473.2, 106.3 + i * 0.54, 106.44 + i * 0.54);
  // Access paths, service riser and paired ventilation banks on the upper deck.
  mass(roof, 154.8, 192.8, 438.1, 475.11, 106.1, 106.16);
  for (const z of [438.31, 454.8, 458.4, 473.4]) mass(hvac, 154.71, 192.8, z, z + 0.72, 106.16, 106.21);
  for (const x of [155.47, 176.32, 190.51]) mass(hvac, x, x + 0.84, 438.2, 475, 106.17, 106.24);
  for (const z of [443.4, 462.8]) {
    fans(160, z, 2, 4, 106.16);
    mass(graphite, 154.59, 159.97, z + 2, z + 4.41, 106.19, 107.13);
    for (let i = 0; i < 5; i++) mass(hvac, 155 + i, 155.09 + i, z + 1.97, z + 4.44, 106.65, 107.21);
  }
  // Glazed bank hall, red advertising banner and blue fascia below.
  shop(front, 23.68, 0.43, 6.21, 4, -0.13, true);
  for (let i = 0; i < 4; i++) {
    const a = i * 5.92;
    box(front, metal, a + 0.09, a + 5.87, 3.33, 3.43, -0.64, 0.48);
    for (let j = 0; j < 3; j++) {
      const x = a + 0.45 + 1.79 * j;
      box(front, graphite, x, x + 1.38, 0.42, 1.34, -0.46, -0.19);
      box(front, sill, x - 0.03, x + 1.41, 1.34, 1.43, -0.52, -0.1);
    }
  }
  box(front, graphite, 23.66, 30.95, 0.31, 7.5, -0.53, 0.08);
  for (let i = 0; i < 8; i++) box(front, sill, 23.7 + i * 0.938, 23.78 + i * 0.938, 0.38, 7.49, 0.08, 0.29);
  box(front, graphite, 0, 23.65, 6, 7.42, -1.12, 0.29);
  face(front, bank, 0.03, 23.6, 6.02, 7.36, 0.3);
  box(front, charcoal, 0.3, 21.92, 7.97, 15.21, 0.31, 0.9);
  face(front, banner, 0.47, 21.75, 8.14, 15.03, 0.92);
  const chamfer = frame(199.53, 437.12, -7.43, -7.32);
  mass(stone, 142.84, 192.1, 429.8, 438, 3.96, 10.78);
  mass(stone, 192, 199.53, 437.12, 445.2, 3.96, 10.78);
  // Leave a recessed ground floor behind the shopfronts and close its back.
  mass(stone, 142.84, 192.1, 431.14, 438, 0.28, 3.96);
  mass(stone, 192, 198.17, 437.12, 445.2, 0.28, 3.96);
  const tie = new BoxGeometry(0.041, 0.041, Math.hypot(1.63, 1.79)).rotateX(Math.atan2(1.79, 1.63));
  const bevel = new Shape();
  bevel.moveTo(192, -429.8);
  bevel.lineTo(192, -437.3);
  bevel.lineTo(199.53, -437.3);
  bevel.closePath();
  add(
    world,
    stone,
    new ExtrudeGeometry(bevel, { depth: 6.82, bevelEnabled: false }).rotateX(-Math.PI / 2),
    0,
    3.96,
    0,
    1,
    1,
    1,
  );
  for (const [f, w] of [
    [chamfer, 10.43],
    [frame(192.1, 429.8, -1, 0), 49.26],
    [frame(199.53, 445.2, 0, -1), 8.08],
  ]) {
    shop(f, w, 0.35, 4.04, Math.max(1, Math.round(w / 5)), 0.09);
    for (let i = 0; i < 7; i++) box(f, graphite, 0, w, 4.19 + 0.94 * i, 4.223 + 0.94 * i, 0.004, 0.044);
    box(f, wall, 0, w, 3.98, 4.06, -0.15, 1.72);
    box(f, metal, 0, w, 3.92, 4.1, 1.7, 1.81);
    const bays = Math.ceil(w / 2.4);
    for (let j = 0; j <= bays; j++) {
      const u = (w * j) / bays;
      box(f, metal, u - 0.036, u + 0.036, 3.92, 4.11, 0.03, 1.78);
      if (j && j < bays) add(f, sill, tie, u, 4.99, 0.86, 1, 1, 1);
    }
    box(f, light, 0, w, 3.88, 3.92, 1.6, 1.76);
    box(f, sill, 0, w, 10.78, 10.96, -0.47, 0.11);
  }
  // The projecting glass canopy continues around both 45-degree turns.
  const bevelLength = Math.hypot(7.43, 7.32);
  const dx = (1.81 * 7.32) / bevelLength,
    turnZ = (1.81 * 7.43) / bevelLength;
  for (const [x, z, ax, az] of [
    [199.53, 437.12, 1.81, 0],
    [192.1, 429.8, 0, -1.81],
  ]) {
    const corner = new Shape();
    corner.moveTo(0, 0);
    corner.lineTo(ax, -az);
    corner.lineTo(dx, turnZ);
    corner.closePath();
    const glass = new ExtrudeGeometry(corner, { depth: 0.08, bevelEnabled: false }).rotateX(-Math.PI / 2);
    add(world, wall, glass, x, 3.98, z, 1, 1, 1);
    const rim = frame(x + ax, z + az, dx - ax, -turnZ - az);
    box(rim, metal, 0, Math.hypot(dx - ax, turnZ + az), 3.92, 4.1, -0.055, 0.055);
  }
  face(chamfer, branch, 0.46, 9.99, 6.01, 8.47, 0.12);
  for (let i = 0; i < 2; i++) {
    const x = 194.36 - i * 2.0;
    mass(sill, x, x + 0.083, 436.2, 436.29, 10.72, 17.25);
    mass(i ? blue[3] : red, x - 1.41, x, 436.23, 436.25, 16.1, 17.15);
  }

  mass(roof, 143.16, 191.94, 430.05, 437.32, 10.78, 10.84);
  for (let i = 0; i < 23; i++) mass(hvac, 144.1 + i * 2.11, 144.14 + i * 2.11, 430.11, 437.26, 10.84, 10.86);
  mass(hvac, 146.2, 187.6, 435.47, 435.94, 10.84, 11.18);
  for (const x of [147.8, 151.6, 155.4, 169.9, 173.7, 183.8]) {
    mass(hvac, x, x + 3.21, 433.43, 435.18, 10.84, 11.43);
    mass(graphite, x + 1.31, x + 1.94, 435, 435.57, 10.84, 11.22);
    for (const dx of [0.81, 2.41]) {
      add(world, graphite, fan, x + dx, 11.47, 434.29, 0.63, 0.11, 0.63);
      add(world, metal, fan, x + dx, 11.55, 434.29, 0.19, 0.09, 0.19);
    }
  }
  // The south entry recess bridges the square gift wall and the projecting
  // A-tower. Each panel gets a continuous range of the panorama texture.
  const delta = 12.85,
    dz = 18.15,
    width = Math.hypot(delta, dz);
  const arc = (t) => [
    216.85 - delta * t - (2.5 * 4 * t * (1 - t) * dz) / width,
    568.9 - dz * t + (2.5 * 4 * t * (1 - t) * delta) / width,
  ];
  const display = (f, m, w, b, t, d, i, count) => {
    const plane = new PlaneGeometry(w, t - b);
    const uv = plane.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / count);
    add(f, m, plane, w / 2, (b + t) / 2, d, 1, 1, 1);
  };
  const diamond = new ConeGeometry(0.35, 0.28, 4, 1, true).rotateX(Math.PI / 2);
  const n = 32;
  // Dark trimmed returns and a solid rim carry the curved sign to the tower.
  for (const [f, side] of [
    [frame(216.85, 568.9, -delta, -dz), 0],
    [frame(204, 550.75, -delta, -dz), -1],
  ]) {
    const l = side * 0.44;
    box(f, graphite, l, l + 0.44, 0.37, 19.95, -3.54, -0.13);
    box(f, metal, l, l + 0.26, 7.63, 19.95, -0.13, 0.08);
  }
  for (let i = 0; i < n; i++) {
    const [x, z] = arc(i / n),
      [a, b] = arc((i + 1) / n),
      f = frame(x, z, a - x, b - z),
      w = Math.hypot(a - x, b - z);
    box(f, graphite, -0.023, w + 0.024, 7.64, 20.14, -1.74, 0.04);
    display(f, love, w + 0.012, 9.6, 19.6, 0.06, i, n);
    box(f, metal, -0.012, w + 0.012, 9.3, 9.53, -0.15, 0.18);
    box(f, metal, -0.012, w + 0.012, 19.6, 19.96, -0.15, 0.18);
    if (i >= 6 && i < 26) display(f, sign, w + 0.02, 19.96, 21.79, 0.02, i - 6, 20);
    if (i % 2 === 0) box(f, light, 0, w, 7.53, 7.64, -1.54, -0.18);
    for (let j = 0; j < 2; j++) {
      add(f, i % 2 ? metal : blue[2], diamond, w / 2, 8.1 + j * 0.71, 0.18, w / 0.7, 1, 1);
    }
    box(f, graphite, -0.4, w + 0.4, 7.37, 7.62, -6.85, -0.31);
    if (i % 2 === 0) box(f, light, 0.06, 0.27, 7.11, 7.47, -1.85, -1.64);
    if (i % 4 === 0) box(f, gold, 0.14, 0.29, 6.94, 7.41, -2.89, -2.74);
  }
  // A recessed inner shopping arcade, with a glazed transom, door pulls,
  // two rows of downlights and shop windows at the back of the vestibule.
  const vestibule = frame(216.85, 568.9, -delta, -dz);
  box(vestibule, charcoal, -0.36, width + 0.3, 0.36, 7.6, -7.4, -6.9);
  for (let j = 0; j < 5; j++) {
    const l = (width * j) / 5,
      r = (width * (j + 1)) / 5;
    face(vestibule, booth, l, r, 0.43, 4.51, -6.87, [3, 1, 2, 0, 3][j], 4);
    box(vestibule, bronze, l, l + 0.17, 0.38, 7.32, -6.86, -4.04);
    box(vestibule, light, l, r, 4.3, 4.38, -6.88, -4.41);
    box(vestibule, charcoal, l, r, 4.4, 4.59, -6.88, -4.27);
    face(vestibule, blue[j], l, r, 4.58, 7.38, -5.02);
    for (let k = 0; k < 3; k++) {
      const a = l + (k * (r - l)) / 3;
      box(vestibule, graphite, a, a + 0.073, 0.36, 7.4, -4.13, -3.98);
      box(vestibule, metal, a + 0.13, a + 0.176, 1.38, 2.47, -3.95, -3.87);
      box(vestibule, light, a + 0.11, a + 0.82, 6.67, 6.78, -4.86, -4.35);
    }
    face(vestibule, wall, l, r, 0.39, 7.41, -4.05);
    box(vestibule, metal, l, r, 0.4, 0.55, -4.25, -3.98);
  }
  box(vestibule, bronze, -0.18, width + 0.18, 3.33, 4.36, -4.35, -3.68);
  face(vestibule, lobbySign, 5.34, width - 5.34, 3.35, 4.31, -3.658);
  for (const a of [1.1, 4.11, width - 4.45, width - 1.39]) {
    box(vestibule, graphite, a, a + 0.28, 0.37, 7.54, -4.04, -3.63);
    box(vestibule, gold, a + 0.04, a + 0.1, 0.54, 7.46, -3.63, -3.58);
  }
  // Keep the left end of the pink display clear of the adjacent lift core.
  const cafe = frame(218.3, 579.52, -1.45, -10.62);
  box(cafe, charcoal, 0, 10.72, 0.3, 27.27, -7.22, -0.52);
  shop(cafe, 10.72, 0.38, 4.55, 2, 1.07);
  shop(cafe, 10.72, 4.53, 8.55, 2, 1.07);
  for (let j = 0; j < 6; j++) box(cafe, bronze, -0.37, 11, 4.06 + j * 0.8, 4.31 + j * 0.8, 0.88, 1.64);
  for (let i = 0; i < 6; i++) box(cafe, metal, i * 1.81, i * 1.81 + 0.28, 8.52, 27.4, -0.5, 0.31);
  box(cafe, graphite, 0, 10.7, 8.55, 27.2, -0.61, -0.22);
  // Tall A-block sign, read from the north approach to the mall.
  const tower = frame(216.85, 568.9, -1, 0);
  box(tower, stone, 0, 9.12, 0.44, 101.5, -6.1, -0.84);
  box(tower, graphite, 0.2, 8.86, 28.7, 86.3, -0.87, 0.62);
  face(tower, towerSign, 0.43, 8.63, 29, 86, 0.635);
  for (let i = 0; i < 3; i++) {
    const y = 20.75 + i * 2.34;
    box(tower, bronze, 1.42, 8.27, y, y + 1.92, -0.89, 0.52);
    face(tower, logos, 1.73, 8.07, y + 0.24, y + 1.62, 0.53, i, 4);
  }
  // A north-facing glass return above the arcade, behind its projected rim.
  const upper = frame(207.67, 568.7, -1, 0);
  box(upper, graphite, 0, 29.6, 0.36, 26.4, -3.51, -0.23);
  crystal(upper, 29.5, 19, 20.4, 23, 102.62, true);
  mass(graphite, 178.23, 207.74, 568.97, 581.22, 25.7, 102.52);
  mass(metal, 178.18, 207.83, 568.65, 580.66, 102.52, 102.86);

  // Granites, drainage channels and barriers follow the street, independent of
  // the south forecourt's thicker, raised paving.
  const grit = lightMap(doc, '国贸 · 石粒', 1, (s, v) => {
    const k = 0.74 + 0.26 * rnd(s * 2123 + v * 733);
    return [k, k, k];
  });
  const pavers = [0x8c8580, 0x828082, 0x6c6b6c, 0x8e8280].map((v, i) =>
    material('北区广场 · 花岗岩 ' + i, v, 0.08, 0.53).setBaseColorTexture(grit),
  );
  const plaza = frame(194, 575, 0, -1);
  const slab = new PlaneGeometry(1.973, 1.974).rotateX(-Math.PI / 2);
  // Wrap paving around the angled northern entrance up to the side street.
  mass(stone, 142, 194, 409, 431, 0.06, 0.331);
  mass(stone, 194, 226, 409, 421, 0.06, 0.331);
  for (let x = 143; x < 226; x += 2)
    for (let z = 410; z < (x < 194 ? 431 : 421); z += 2) {
      const m = z === 418 || x % 16 === 7 ? 2 : Math.floor(rnd(x * 37 + z) * 4);
      add(world, pavers[m], slab, x, 0.36, z, 1, 1, 1);
    }
  box(plaza, stone, 0, 154, 0.06, 0.331, 0, 32);
  for (let i = 0; i < 77; i++)
    for (let j = 0; j < 16; j++) {
      const m = i % 8 === 0 || j === 11 || j === 5 ? 2 : Math.floor(rnd(i * 37 + j) * 4);
      add(plaza, pavers[m], slab, 2 * i + 1, 0.36, 2 * j + 1, 1, 1, 1);
      if (j === 11 && i % 3 === 1) {
        box(plaza, graphite, 2 * i + 0.97, 2 * i + 1.1, 0.36, 0.393, 22.63, 23.37);
        box(plaza, light, 2 * i + 0.99, 2 * i + 1.07, 0.393, 0.414, 22.68, 23.32);
      }
    }
  for (let i = 0; i < 19; i++) {
    const z = 439 + i * 6.9;
    add(world, metal, fan, 221, 0.776, z, 0.123, 0.847, 0.123);
    add(world, light, fan, 221, 1.167, z, 0.126, 0.06, 0.126);
  }
  for (let i = 0; i < 3; i++) {
    const z = 446 + i * 5;
    mass(stone, 217.9, 218.6, z - 0.36, z + 0.36, 0.34, 0.66);
    add(world, sill, fan, 218.25, 5.9, z, 0.069, 10.66, 0.069);
    add(world, gold, fan, 218.25, 11.28, z, 0.11, 0.135, 0.11);
  }
  // Short stone planters edge the forecourt but leave the doors unobstructed.
  const leaves = [0x2d4926, 0x426233, 0x3a5d38].map((c, i) => material('北区 · 植池 ' + i, c, 0, 0.78));
  const shrub = new IcosahedronGeometry(1, 1);
  for (const z of [428.4, 460.4, 488.2, 514.4, 540.4, 562.4]) {
    mass(stone, 217.15, 219.15, z - 2.91, z + 2.91, 0.32, 0.77);
    mass(limestone, 217.09, 219.22, z - 2.94, z + 2.94, 0.76, 0.85);
    for (let i = 0; i < 10; i++) {
      const h = 0.26 + 0.35 * rnd(i * 17 + z);
      for (const side of [-1, 1]) {
        add(
          world,
          leaves[(i + side + 1) % 3],
          shrub,
          218.16 + side * 0.38 + 0.13 * Math.sin(i * 2.2),
          0.89 + h * 0.27,
          z - 2.34 + i * 0.51,
          0.49,
          0.23 + h * 0.24,
          0.55,
        );
      }
    }
    for (let j = 0; j < 4; j++) mass(bronze, 216.41 + 0.18 * j, 216.56 + 0.18 * j, z - 1.96, z + 1.96, 0.72, 0.82);
    for (const k of [-1.4, 1.4]) mass(stone, 216.44, 217.23, z + k - 0.12, z + k + 0.12, 0.34, 0.71);
  }
  return { pink, logos };
}
