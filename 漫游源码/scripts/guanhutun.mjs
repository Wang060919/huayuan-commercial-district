// Portals anchored at the walking network's thresholds. The cladding and
// wayfinding follow the February 2026 Entrance G photograph. H/J/A dimensions
// are fitted to the available sidewalk, not a survey of those three portals.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { CylinderGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { builder, frame } from './facade-kit.mjs';
import { roadLayout } from '../src/road-layout.js';

export function buildGuanhutun(doc) {
  const { material, add, box, face, finish } = builder(doc, '关虎屯站 · 街面出入口', '关虎屯');
  const panel = material('象牙白搪瓷钢板', 0xd3cfc1, 0.24, 0.48, 0xb5c9d7, 0.063);
  const inside = material('门洞灰铝板', 0x8f9690, 0.19, 0.63, 0xc7d4bf, 0.146);
  const base = material('深灰麻石勒脚', 0x666564, 0.09, 0.73, 0x91a8bd, 0.065);
  const tread = material('火烧面台阶', 0xb2ada0, 0.06, 0.71, 0xf7deb6, 0.078);
  const metal = material('拉丝钢扶手', 0xaab1ac, 0.72, 0.22, 0xcfe0e1, 0.073);
  const seal = material('分格胶缝', 0x474948, 0.27, 0.56);
  const shade = material('通道深处', 0x152128, 0.04, 0.84);
  const light = material('线性灯', 0xfff9e7, 0.1, 0.33, 0xffedc7, 2.7);
  const glass = material('扶梯夹胶玻璃', 0x527977, 0.3, 0.16, 0, 0, 0.48);
  const yellow = material('防滑警示线', 0xe8b949, 0.1, 0.59);
  const font =
    [
      process.env.GUOMAO_FONT,
      '/usr/share/fonts/adobe-source-han-sans/SourceHanSansCN-Bold.otf',
      '/usr/share/fonts/noto-cjk/NotoSansCJK-Bold.ttc',
      'C:/Windows/Fonts/msyhbd.ttc',
      '/System/Library/Fonts/PingFang.ttc',
    ].find((p) => p && existsSync(p)) || 'Noto-Sans-CJK-SC-Bold';
  const portals = roadLayout.subway.filter((p) => p[3] === '关虎屯');
  function atlas(label, w, h, color, draw) {
    const args = ['-size', w * portals.length + 'x' + h, 'xc:' + color, '-font', font, '-gravity', 'NorthWest'];
    for (const [k, p] of portals.entries()) {
      const cx = w * (k + 0.5);
      const text = (words, x, y, size, ink) =>
        args.push('-fill', ink, '-pointsize', String(size), '-annotate', '+' + (cx + x) + '+' + y, words);
      draw(p[4], cx, text, args);
    }
    const png = execFileSync(process.env.MAGICK_BIN || 'magick', [...args, '-strip', 'png24:-']);
    return doc
      .createTexture('关虎屯 · ' + label)
      .setImage(png)
      .setMimeType('image/png');
  }
  const signMap = atlas('中英文站名', 1280, 126, '#101c30', (letter, x, write, args) => {
    args.push('-fill', '#e4b751', '-draw', `roundrectangle ${x - 506},24 ${x - 429},102 5,5`);
    write('2', -485, 28, 63, '#172533');
    write('号线', -410, 15, 35, '#f9e9b6');
    write('Line 2', -409, 63, 23, '#f9e9b6');
    write('关 虎 屯', -109, 3, 56, '#fff4dc');
    write('GUANHUTUN', -98, 76, 28, '#fff4dc');
    write(letter, 386, 16, 81, '#efd18b');
    write('口', 458, 39, 41, '#efd18b');
  });
  const letters = atlas('门柱编号', 256, 242, '#d3cfc1', (letter, _, write) => {
    write(letter, -95, 31, 148, '#111f32');
    write('口', 23, 95, 66, '#111f32');
  });
  const header = material('站名灯箱', 0xf9fafc, 0.14, 0.55, 0xfff6e0, 0.77)
    .setBaseColorTexture(signMap)
    .setEmissiveTexture(signMap);
  const badge = material('出入口字牌', 0xffffff, 0.24, 0.48, 0xb5c9d7, 0.089)
    .setBaseColorTexture(letters)
    .setEmissiveTexture(letters);
  const teal = material('站内护墙压条', 0x157b79, 0.32, 0.3, 0x76cec7, 0.21);
  const steel = material('内侧钢挂板', 0x506360, 0.12, 0.45, 0x719d98, 0.11);
  const tube = new CylinderGeometry(0.5, 0.5, 1, 10);
  for (const [k, [x, z, angle, , ref]] of portals.entries()) {
    const y = ref === 'J' ? 0.351 : ref === 'H' ? 0.356 : 0.342;
    const f = frame(x, z, -Math.cos(angle), Math.sin(angle));
    f.elements[13] = y;
    const width = ref === 'A' ? 1.76 : 2.68,
      door = width - 0.62;
    // d measures distance inward from the first riser, +u toward the viewer's right.
    const block = (m, l, r, b, t, start, end) => box(f, m, l, r, b, t, -end, -start);
    const rail = (u, d, h, v, e, g, w = 0.05) => {
      const a = new Vector3(u, h, -d),
        b = new Vector3(v, g, -e),
        mid = a.clone().lerp(b, 0.5);
      const rotation = new Matrix4().makeRotationFromQuaternion(
        new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), b.clone().sub(a).normalize()),
      );
      add(f.clone().multiply(rotation.setPosition(mid)), metal, tube, 0, 0, 0, w, a.distanceTo(b), w);
    };
    for (let i = 0; i < 4; i++) {
      const h = (i + 1) * 0.145,
        d = i * 0.33;
      block(tread, -width, width, -0.12, h, d, d + 0.33);
      block(base, -width, width, h - 0.04, h, d - 0.014, d);
      for (const offset of [0.033, 0.063])
        block(seal, -width, width, h, h + 0.005, d + offset, d + offset + 0.014);
    }
    block(tread, -width, width, -0.08, 0.58, 1.32, 3.14);
    for (let j = -2; j <= 2; j++) block(base, j * 0.82 - 0.005, j * 0.82 + 0.005, 0.58, 0.584, 1.32, 3.14);
    block(yellow, -door, door, 0.58, 0.594, 3.045, 3.103);
    // Stepped return ends in an enclosed shadow box above the district base mesh.
    for (let i = 0; i < 4; i++) {
      const h = 0.53 - 0.122 * i,
        d = 3.14 + i * 0.32;
      block(i < 2 ? base : seal, -door, door, -0.04, h, d, d + 0.32);
      block(metal, -door, door, h, h + 0.009, d, d + 0.026);
    }
    block(shade, -door, door, -0.05, 0.08, 4.42, 8.48);
    // Recessed lining and a glazed landing screen break up the dark end wall.
    for (let j = 0; j < 5; j++) {
      const u = -door + (2 * door * j) / 5;
      block(steel, u, u + (2 * door) / 5 - 0.014, 0.12, 3.41, 8.36, 8.44);
      block(inside, u, u + (2 * door) / 5 - 0.014, 1.47, 3.406, 8.335, 8.36);
    }
    block(teal, -door, door, 1.36, 1.45, 8.31, 8.36);
    block(light, -door + 0.17, door - 0.17, 3.24, 3.282, 8.2, 8.31);
    block(metal, -door, door, 2.92, 2.97, 8.26, 8.34);
    block(shade, -door * 0.58, door * 0.58, 1.86, 2.66, 8.24, 8.33);
    block(steel, -door * 0.56, door * 0.56, 1.89, 2.63, 8.22, 8.24);
    for (let j = -1; j <= 1; j++) {
      block(j === 0 ? teal : yellow, -door * 0.47, door * 0.47, 2.25 + j * 0.18, 2.282 + j * 0.18, 8.202, 8.22);
      for (let u = -3; u <= 3; u++)
        block(
          panel,
          u * door * 0.14 - 0.032,
          u * door * 0.14 + 0.032,
          2.22 + j * 0.18,
          2.31 + j * 0.18,
          8.184,
          8.202,
        );
    }
    if (ref !== 'A') {
      rail(0, 2.67, 0.62, 0, 2.67, 1.52, 0.072);
      rail(0, 2.67, 1.52, 0, 3.11, 1.52, 0.072);
      rail(0, 3.11, 1.52, 0, 5.84, 0.44, 0.072);
      block(steel, -0.09, 0.09, 0.53, 0.66, 2.58, 3.14);
      block(glass, -0.026, 0.026, 0.47, 1.45, 2.71, 3.16);
      for (let j = 0; j < 7; j++) {
        const d = 3.16 + j * 0.36;
        block(glass, -0.026, 0.026, 0.13, 1.34 - j * 0.14, d, d + 0.353);
        block(metal, -0.038, 0.038, 0.118, 1.38 - j * 0.14, d, d + 0.032);
      }
    }
    block(shade, -width, width, 0, 3.52, 8.44, 8.61);
    block(inside, -width, width, 3.43, 3.55, 1.52, 8.57);
    for (let i = 0; i < 11; i++) {
      const d = 1.8 + i * 0.58;
      block(seal, -door, door, 3.42, 3.43, d, d + 0.018);
      if (i % 3 === 0) block(light, -door * 0.56, door * 0.56, 3.39, 3.425, d + 0.14, d + 0.204);
    }
    for (const side of [-1, 1]) {
      const sideBlock = (m, l, r, ...args) => block(m, side > 0 ? l : -r, side > 0 ? r : -l, ...args);
      sideBlock(base, door, width, -0.07, 0.79, 1.87, 8.62);
      sideBlock(inside, door, width - 0.046, 0.79, 3.59, 1.91, 8.6);
      sideBlock(panel, door, width, 0.79, 3.59, 1.855, 1.91);
      for (let i = 0; i < 6; i++) {
        const d = 1.91 + i * 1.12;
        sideBlock(panel, width - 0.046, width, 0.79, 3.58, d, d + 1.107);
        sideBlock(seal, door - 0.012, door, 1.23, 1.29, d, d + 1.113);
      }
      // Recessed jamb lighting and the two stainless rails beside the street steps.
      const edge = side * (width - 0.122);
      rail(edge, 0.235, 0.139, edge, 0.235, 1.031);
      rail(edge, 1.402, 0.569, edge, 1.402, 1.515);
      rail(edge, 0.235, 1.031, edge, 1.402, 1.515);
      rail(edge, 1.402, 1.515, edge, 1.879, 1.515);
      sideBlock(light, door - 0.014, door + 0.021, 0.81, 2.925, 1.97, 2.02);
      for (let i = 0; i < 3; i++) sideBlock(teal, door - 0.015, door, 1.23, 1.315, 2 + i * 2.12, 4.11 + i * 2.12);
      for (let i = 0; i < 3; i++)
        sideBlock(metal, width, width + 0.016, 0.795, 3.52, 2.3 + i * 2.24, 2.323 + i * 2.24);
      const u = side * (door - 0.16);
      rail(u, 1.98, 1.51, u, 3.12, 1.51);
      rail(u, 3.12, 1.51, u, 5.81, 0.45);
      for (const d of [2.08, 2.73, 3.08]) rail(u, d, 1.51, side * door, d, 1.395, 0.039);
      sideBlock(glass, door - 0.19, door - 0.13, 0.29, 1.33, 3.23, 3.56);
      sideBlock(metal, door - 0.23, door - 0.09, 0.23, 0.81, 3.22, 3.56);
      for (let i = 0; i < 6; i++)
        sideBlock(seal, door + 0.18, width - 0.18, 1.05 + i * 0.042, 1.07 + i * 0.042, 1.831, 1.855);
      sideBlock(metal, door + 0.112, width - 0.112, 1.76, 2.27, 1.825, 1.855);
      sideBlock(panel, door + 0.13, width - 0.13, 1.79, 2.19, 1.817, 1.825);
      for (let i = 0; i < 7; i++)
        sideBlock(inside, door + 0.162, width - 0.162, 1.86 + i * 0.042, 1.87 + i * 0.042, 1.81, 1.817);
      for (let i = 0; i < 6; i++)
        sideBlock(panel, width - 0.043, width + 0.04, 3.53, 4.11, 1.22 + i * 1.24, 2.45 + i * 1.24);
    }
    block(panel, -width, width, 0.1, 3.56, 8.61, 8.66);
    block(seal, -width, width, 3.55, 4.05, 1.21, 8.66);
    block(inside, -width, width, 4.05, 4.08, 1.21, 8.66);
    for (let i = 0; i < 5; i++) {
      const a = -width + i * 0.4 * width;
      block(panel, a, a + 0.4 * width - 0.012, 3.52, 4.11, 1.15, 1.21);
    }
    block(light, -door + 0.05, door - 0.05, 3.506, 3.533, 1.38, 1.44);
    block(shade, -door, door, 3.02, 3.55, 1.757, 1.94);
    face(f, header, -door + 0.028, door - 0.028, 3.058, 3.49, -1.749, k, portals.length);
    face(f, badge, -width + 0.035, -door - 0.035, 2.75, 3.27, -1.849, k, portals.length);
  }
  finish();
}
