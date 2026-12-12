// 正弘城东北角，GLB 世界坐标，米制。尺寸按现有广场、门厅和广告屏对齐，
// 外轮廓和分格取自现场及公开照片，不作为建筑测量数据。
import { CylinderGeometry, Matrix4, SphereGeometry, Vector3 } from 'three';
import { builder, frame, lightMap } from './facade-kit.mjs';
import { monogram } from './zh-monogram.mjs';

const name = '正弘城 · 东北角幕墙';
const globe = new SphereGeometry(0.5, 10, 6);
const north = frame(220.6, -728.65, -0.97065, -0.24035);
const east = frame(220.6, -728.65, 0, -1);
// Project the actual outlines into panel UV space, so each letter shades its
// own backing even in the low-resolution district shadow pass.
function signShadow(logo) {
  const scale = 48,
    w = 26 * scale,
    h = 10 * scale,
    pixels = new Uint8Array(w * h);
  function project(points, ids, matrix) {
    const vertex = (i) => {
      const p = new Vector3().fromArray(points, (ids ? ids[i] : i) * 3).applyMatrix4(matrix);
      return [p.x * scale, (44.5 - p.y) * scale];
    };
    for (let i = 0; i < (ids?.length ?? points.length / 3); i += 3) {
      const [ax, ay] = vertex(i),
        [bx, by] = vertex(i + 1),
        [cx, cy] = vertex(i + 2);
      if ((bx - ax) * (cy - ay) >= (by - ay) * (cx - ax)) continue;
      const right = Math.max(ax, bx, cx),
        bottom = Math.max(ay, by, cy);
      for (let y = Math.ceil(Math.min(ay, by, cy)); y <= bottom; y++)
        for (let x = Math.ceil(Math.min(ax, bx, cx)); x <= right; x++)
          if (
            (x - ax) * (by - ay) >= (y - ay) * (bx - ax) &&
            (x - bx) * (cy - by) >= (y - by) * (cx - bx) &&
            (x - cx) * (ay - cy) >= (y - cy) * (ax - cx)
          )
            pixels[y * w + x] = 1;
    }
  }
  project(
    logo.attributes.position.array,
    null,
    new Matrix4().makeScale(10.02, 10.02, 10.02).setPosition(7.72, 40.11, 0.443),
  );
  function sample(u, y) {
    const index = Math.round((44.5 - y - 0.13) * scale) * w + Math.round((u - 0.085) * scale);
    let value = 0;
    for (let row = -5; row <= 5; row += 2)
      for (let col = -5; col <= 5; col += 2) {
        value += pixels[index + row * w + col] || 0;
      }
    return Math.min(1, value / 20);
  }
  return { project, sample };
}

export function rebuildZhenghong(doc) {
  const nodes = new Map(
    doc
      .getRoot()
      .listNodes()
      .map((n) => [n.getName(), n]),
  );
  if (!nodes.has('Colab_GI_Carrier') || nodes.has(name)) return;
  const get = (label) => {
    const n = nodes.get('正弘城 · ' + label);
    if (!n) throw Error('找不到正弘城构件 ' + label);
    return n;
  };
  // Only these fins belong exclusively to the outdated north wall. The other
  // meshes also carry the west wing, the ad cabinet and the lower storefronts.
  for (const [id, node] of nodes) if (id.startsWith('裙房北面竖向板缝灯 /')) node.dispose();
  const { material, box, face, add, finish } = builder(doc, name, '正弘光庭');
  const shell = material('深灰铝背衬', 0x344050, 0.48, 0.46);
  const joint = material('氟碳压条', 0x1c2636, 0.58, 0.38);
  const steel = material('钛银收边', 0xa9b8c9, 0.76, 0.32);
  const blade = material('冰蓝玻璃肋', 0xa3c7d9, 0.28, 0.25, 0x66bbea, 0.49);
  const edge = material('透光肋边', 0xadc9d7, 0.41, 0.23, 0x90ceff, 0.72);
  const bronze = material('拉丝古铜', 0xad8454, 0.72, 0.33, 0xffbd7c, 0.044);
  const amber = material('暖白漫射片', 0xf7d292, 0.18, 0.38, 0xffc77b, 2.4);
  const coffer = material('雨棚柔光玻璃', 0xffda9a, 0.13, 0.42, 0xffc675, 1.46);
  const pin = material('琥珀吊球', 0xffe4b9, 0.1, 0.29, 0xffcd8c, 4.5);
  const lamp = material('檐下金属反光槽', 0xc69b62, 0.56, 0.37, 0xffb25c, 0.58);
  const glass = material('茶色中空玻璃', 0x95a5c1, 0.46, 0.115, 0x5276ad, 0.16, 0.37);
  const wood = material('暖木窗墙', 0x915338, 0.08, 0.48, 0xffab65, 0.29);
  // Retain the original extruded CJK/Latin glyphs and face direction, next
  // to the current ribbon mark. Standoff brackets lift them off the glass.
  const sign = material('北立面主标识', 0xeeeeed, 0.08, 0.34, 0xfff8ef, 1.56);
  const logo = monogram();
  const mask = signShadow(logo);
  for (const [label, scale, y] of [
    ['北立面主标识', 0.693, 40.02],
    ['北立面英文标识', 0.759, 37.94],
  ]) {
    const text = get(label);
    text.setScale([scale, 1.6, scale]).setTranslation(new Vector3(18.94, y, 0.606).applyMatrix4(north).toArray());
    const prim = text.getMesh().listPrimitives()[0].setMaterial(sign);
    mask.project(
      prim.getAttribute('POSITION').getArray(),
      prim.getIndices()?.getArray(),
      north.clone().invert().multiply(new Matrix4().fromArray(text.getWorldMatrix())),
    );
  }
  add(north, sign, logo, 7.72, 40.11, 0.443, 10.02, 10.02, 10.02);
  for (const u of [4.25, 7.9, 10.87, 12.13, 15.6, 18.9, 22.41]) {
    box(north, joint, u - 0.087, u + 0.087, 40.12, 40.26, 0.013, 0.52);
  }

  const ice = material('丝印发光玻璃', 0x9db7c8, 0.18, 0.39, 0xffffff, 1.34);
  const alloy = material('横缝阳极氧化面板', 0x515968, 0.51, 0.48, 0xffffff, 0.215);
  const room = material('连廊洗墙', 0xdeaa75, 0.11, 0.58, 0xffc281, 0.72);
  const gaussian = (x) => Math.exp(-x * x);
  // The last 30 tiles carry contact darkening from the actual raised logo.
  const tiles = 38;
  ice.setEmissiveTexture(
    lightMap(doc, '北入口 · 冰蓝丝印渐变', tiles, (u, v, i) => {
      const rib = Math.min(u, 1 - u),
        rail = Math.min(v, 1 - v);
      const behind = i >= 8,
        col = (i - 8) % 15;
      const shadow = behind ? mask.sample((col + u) * 1.68, (i < 23 ? 39.55 : 44.15) - v * 4.6) : 0;
      const k = behind ? Math.floor(col * 0.51) : i;
      const field =
        (0.86 + 0.057 * Math.cos(k * 2.24) + 0.079 * Math.sin(v * 4 + k * 0.98)) *
        (1 - 0.29 * gaussian(rib * 12) - 0.18 * gaussian(rail * 22)) *
        (0.89 + 0.071 * Math.cos(u * 6.28 + 0.65) + 0.052 * Math.sin(v * 3.14)) *
        (1 - 0.87 * shadow);
      // Reflected light builds up near the edges of the double skin.
      // Let a cool cyan pool span several bays instead of tinting each rib.
      const tint = .5 + .5 * Math.cos(k * .78 + v * .52);
      const rim = .10 * gaussian((rib - .09) * 20) + .06 * gaussian((rail - .08) * 23);
      const glow = field * (1 + rim);
      return [glow * (.088 + .021 * Math.sin(k)), glow * (.346 + .121 * tint), glow];
    }),
  );
  alloy.setEmissiveTexture(
    lightMap(doc, '北入口 · 檐下冷暖漫反射', 2, (u, v, i) => {
      const cool = (0.055 + 0.74 * Math.exp(-v * 6)) * (0.72 + 0.24 * Math.cos(u * 4.5 + i));
      const warm = (0.065 + 0.68 * gaussian((u - 0.35) * 4)) * Math.exp((v - 1) * 9);
      return [cool * 0.12 + warm, cool * 0.36 + warm * 0.52, cool + warm * 0.27];
    }),
  );
  room.setEmissiveTexture(
    lightMap(doc, '北入口 · 连廊灯池', 4, (u, v, i) => {
      const pool =
        (0.2 + 0.57 * gaussian((u - 0.5) * 3.6) * gaussian((v - 0.32) * 2.5) + 0.21 * Math.exp(-v * 13)) *
        [1, 0.69, 0.49, 0.89][i];
      return [pool, pool * (0.77 + 0.15 * Math.cos(i * 2)), pool * 0.68];
    }),
  );

  const shoe = material('不锈钢驳接头', 0x879bad, .76, .23, 0x658da5, .038);
  const lip = material('夹层玻璃端面', 0xc6dfeb, .19, .34, 0x68b2ec, .86);
  const stud = new CylinderGeometry(.035, .035, .028, 8).rotateX(Math.PI / 2);
  const sill = 25.65,
    header = 31.35,
    top = 44.15;
  const bay = 1.68,
    westEnd = 30 * bay,
    southEnd = -48 * bay;

  // Two folded screen walls meet at the arris. Negative coordinates on the
  // east side run towards the media cabinet. The gallery is an actual opening.
  function screen(f, start, end, bottom, ceiling) {
    const a = start * bay,
      b = end * bay;
    box(f, shell, a, b, bottom, ceiling, -0.94, -0.13);
    box(f, blade, a, b, bottom + 0.02, ceiling - 0.02, -0.16, -0.04);
    for (let i = start; i < end; ++i) {
      const l = i * bay,
        r = l + bay;
      const variant = Math.floor(3.9 + 2.4 * Math.sin(i * 0.33 + ceiling * 0.11) + 1.4 * Math.cos(i * 0.64));
      const tile = f === north && i < 15 && bottom >= 34.95 ? (bottom === 34.95 ? 8 : 23) + i : variant;
      face(f, ice, l + 0.009, r - 0.009, bottom + 0.024, ceiling - 0.024, 0, tile, tiles);
      // Glass blades stand proud of the backing with a bright polished edge,
      // dark shoes at the transom, and a pair of small point fixings.
      box(f, blade, l - 0.031, l + 0.031, bottom, ceiling, -0.02, 0.253);
      box(f, edge, l - 0.016, l + 0.016, bottom + 0.04, ceiling - 0.04, 0.254, 0.285);
      for (const h of [bottom + 0.14, ceiling - 0.14]) {
        box(f, steel, l - 0.098, l + 0.098, h - 0.048, h + 0.048, 0.02, 0.245);
        box(f, joint, l - 0.047, l + 0.047, h - 0.04, h + 0.04, 0.244, 0.312);
      }
      for (const h of [bottom + 0.79, ceiling - 0.79]) {
        box(f, joint, l - 0.074, l + 0.074, h - 0.034, h + 0.034, 0.062, 0.158);
        add(f, shoe, stud, l, h, .293, 1, 1, 1);
      }
    }
    box(f, blade, a, b, bottom - 0.034, bottom + 0.035, -0.055, 0.154);
    box(f, steel, a, b, bottom - 0.024, bottom + 0.022, 0.155, 0.182);
  }
  for (const [f, a, b] of [
    [north, 0, 30],
    [east, -48, 0],
  ]) {
    screen(f, a, b, header, 34.95);
    screen(f, a, b, 34.95, 39.55);
    screen(f, a, b, 39.55, top);
    // Rear rain screen, roof coping and service rail are visible from the
    // existing bird's-eye views, including when looking out from the towers.
    box(f, shell, a * bay, b * bay, 34.65, top - 0.21, -3.9, -0.9);
    box(f, steel, a * bay, b * bay, top, top + 0.16, -4.07, 0.23);
    box(f, joint, a * bay, b * bay, top + 0.16, top + 0.22, -3.98, 0.04);
    box(f, edge, a * bay, b * bay, top - 0.08, top, -0.03, 0.17);
    for (let i = a + 1; i < b; i += 2) {
      box(f, joint, i * bay - 0.042, i * bay + 0.042, 35.1, top - 0.17, -4.03, -3.87);
    }
    box(f, steel, a * bay, b * bay, header - 0.11, header, -1.72, 0.09);
  }
  screen(north, 0, 30, 20.05, sill);
  screen(north, 21, 30, sill, header);
  screen(east, -48, -24, 28.4, header);
  screen(east, -24, -11, sill, header);
  // The lit edge wraps around the return: close the previously dark
  // undercuts, cap the exposed ends of the blades and support the lip.
  for (const [f, l, r, h] of [
    [east, -48 * bay, -24 * bay, 28.4],
    [east, -24 * bay, -11 * bay, sill],
    [north, 0, 30 * bay, 20.05],
    [north, 0, 21 * bay, header],
    [east, -11 * bay, 0, header],
  ]) {
    box(f, lip, l, r, h - .135, h - .057, .104, .226);
    box(f, steel, l, r, h - .075, h - .031, -.12, .12);
    for (let u=l; u<r-.1; u+=bay)
      box(f, joint, u-.024, u+.024, h-.14, h-.029, -.065, .26);
  }
  box(north, blade, westEnd-.035, westEnd+.035, 20.05, top, -.03, .255);
  box(north, edge, westEnd-.018, westEnd+.018, 20.09, top-.02, .255, .285);
  box(east, blade, -.032, .032, header, top, -.027, .254);
  box(east, edge, -.016, .016, header+.04, top-.03, .254, .285);
  box(east, lip, -.039, .029, 20.08, sill-.012, -.18, .02);
  box(north, shell, westEnd - 0.09, westEnd, 20.05, top, -3.83, -0.15);
  box(east, shell, southEnd, southEnd + 0.14, 28.4, top, -4.18, -0.13);
  box(east, steel, southEnd, -24 * bay, 28.27, 28.39, -2.14, 0.17);
  box(north, steel, 0, westEnd, 19.9, 20.04, -2.06, 0.12);
  box(north, blade, 0, westEnd, 19.99, 20.05, 0.1, 0.18);

  // Bronze frames, glazed spandrels, lit reveals and staggered pendants within
  // the wraparound lounge. Separate panes preserve speculars at grazing angles.
  for (const [f, start, end, depth] of [
    [north, 0, 21, 2.82],
    [east, -11, 0, 1.9],
  ]) {
    const a = start * bay,
      b = end * bay;
    // Intersect the two offset planes at the true arris (not a square
    // corner). The glass and the rear wall have different intersections.
    const glassCut = .34 * (1 - .24035) / .97065;
    const rearLeft = f === north ? (1.9 - .24035 * depth) / .97065 : a;
    const rearRight = f === east ? (-2.82 + .24035 * depth) / .97065 : b;
    const frontLeft = f === north ? glassCut : a;
    const frontRight = f === east ? -glassCut : b;
    box(f, wood, rearLeft, rearRight, sill, header, -depth - .1, -depth);
    box(f, bronze, a, b, sill, sill + 0.13, -depth, -0.28);
    box(f, wood, a, b, header - 0.17, header, -depth, -0.34);
    box(f, amber, rearLeft, rearRight, header - 0.21, header - 0.17, -depth + 0.35, -depth + 0.46);
    box(f, joint, a, b, sill + 0.05, sill + 0.16, -0.37, -0.23);
    for (let i = start; i < end; ++i) {
      const l = i * bay,
        r = l + bay,
        mid = (l + r) * 0.5;
      const x0 = Math.max(l, frontLeft), x1 = Math.min(r, frontRight);
      const u0 = Math.max(l, rearLeft), u1 = Math.min(r, rearRight);
      if (u1 > u0) face(f, room, u0, u1, sill + 0.14, header - 0.18, -depth + 0.022, (i * 3 + 48) % 4, 4);
      face(f, glass, x0, x1, sill + 0.14, header - 0.11, -0.34);
      box(f, bronze, x0 - 0.038, x0 + 0.038, sill + 0.12, header - 0.1, -0.48, -0.31);
      box(f, joint, x0 - 0.024, x0 + 0.024, sill + 0.16, header - 0.12, -0.32, -0.28);
      box(f, bronze, x0, x1, header - 1.24, header - 1.192, -0.44, -0.31);
      if (i % 4 === 2 || i % 4 === -2) {
        box(f, joint, l - 0.22, l + 0.22, sill, header, -depth + 0.12, -0.55);
        box(f, bronze, l - 0.19, l + 0.19, sill, header, -0.57, -0.52);
      }
      if (i % 3 !== 1 && l >= rearLeft && r <= rearRight) {
        for (let k = 0; k < 4; k++) {
          const x = l + 0.16 + k * 0.116;
          box(f, wood, x, x + 0.048, sill + 0.18, header - 0.32, -depth + 0.04, -depth + 0.22);
        }
      }
      if (f === east && i === -1) continue;
      const railCut = 1.2 * (1 - .24035) / .97065;
      box(f, bronze, f === north ? Math.max(l,railCut) : l, r, sill + 1.02, sill + 1.08, -1.24, -1.15);
      if (i % 3 === 0 && i !== 0) box(f, wood, l + 0.12, r - 0.07, sill + 0.21, sill + 0.96, -1.54, -1);
      for (let j = 0; j < 2; j++) {
        const x = mid - 0.23 + j * 0.43,
          y = header - 1.58 + 0.61 * Math.cos(i * 5.13 + j * 2);
        const d = -0.9 - 0.35 * j;
        box(f, joint, x - 0.012, x + 0.012, y, header - 0.16, d - 0.018, d + 0.018);
        box(f, bronze, x - 0.064, x + 0.064, y - 0.01, y + 0.17, d - 0.065, d + 0.065);
        add(f, pin, globe, x, y - 0.099, d, 0.152, 0.165, 0.152);
      }
    }
  }

  box(east, bronze, -bay, -.94, sill + 1.02, sill + 1.08, -1.24, -1.15);
  box(north, bronze, .02, .082, 20.06, sill, -.46, -.041);

  // Lower volumes step past one another. Keep the opening under the east
  // billboard, the showroom glazing, and the operable shopfronts untouched.
  function cladding(f, l, r, b, t, d, rows, back) {
    box(f, shell, l, r, b, t, back, d - 0.041);
    face(f, alloy, l, r, b, t, d, f === north ? 0 : 1, 2);
    const step = (t - b) / rows;
    for (let i = 1; i < rows; i++) {
      const h = b + i * step;
      box(f, joint, l, r, h - 0.014, h + 0.014, d - 0.014, d + 0.017);
      box(f, shell, l, r, h - 0.032, h - 0.014, d - 0.019, d + 0.007);
    }
    for (let x = l + 5.4; x < r; x += 5.4) {
      box(f, shell, x - 0.011, x + 0.011, b, t, d - 0.009, d + 0.01);
    }
    box(f, joint, l, r, b - 0.08, b, back, d + 0.028);
  }
  cladding(north, -1.57, 68.95, 10.08, 19.94, -1.44, 14, -5.98);
  cladding(north, westEnd, 68.95, 19.94, 37.68, -1.44, 24, -3.77);
  box(north, steel, westEnd, 68.95, 37.68, 37.82, -4.57, -1.39);
  cladding(east, -39.74, -1.19, 10.08, sill, 1.16, 21, -2.81);
  // North return at the leading edge of the projecting east block.
  const end = frame(221.76, -727.465, -1, 0);
  cladding(end, 0, 1.92, 10.08, sill, 0, 21, -1.46);
  box(east, joint, -39.75, -1.16, sill, sill + 0.12, -1.69, 1.22);
  box(east, steel, -39.74, -1.19, 10.01, 10.08, -3.94, 1.17);
  // Corner display jambs and ceiling above the existing showroom.
  box(north, joint, -1.48, 68.92, 9.96, 10.08, -6.12, -1.47);
  box(north, steel, -1.48, 68.92, 9.98, 10.03, -1.51, -1.43);
  box(north, lamp, 1, 66, 9.92, 9.965, -2.01, -1.88);
  for (let i = 0; i < 32; i++) {
    const u = 1.15 + i * 2.08;
    box(north, amber, u - 0.1, u + 0.1, 9.91, 9.96, -3.68, -3.45);
  }

  // Warm spill and perimeter tracks at the double-height shop windows.
  for (let i = 0; i < 12; i++) {
    const l = -39.55 + 3 * i;
    box(east, steel, l, l + 0.052, 6.56, 9.98, -2.85, -2.42);
    box(east, coffer, l + 0.08, l + 2.93, 9.882, 9.93, -2.28, -2.11);
  }
  box(east, bronze, -39.55, -10.2, 6.54, 6.72, -3.5, -2.37);
  box(east, amber, -39.55, -10.2, 6.565, 6.605, -2.369, -2.329);
  // Fold the corner jamb around the two storey shop glazing.
  box(east, joint, -10.2, -3.22, 6.64, 10.03, -3.2, -1.7);
  for (let i = 0; i < 24; ++i) {
    const u = -10.08 + i * 0.29;
    box(east, steel, u, u + 0.075, 6.69, 9.95, -1.72, -1.52);
  }
  box(east, amber, -10.16, -3.2, 6.66, 6.725, -1.7, -1.56);
  box(east, joint, -4.9, -3.14, 0.59, 9.98, -5.19, -1.7);
  for (let i = 0; i < 6; ++i) {
    const u = -4.81 + i * 0.29;
    box(east, bronze, u, u + 0.125, 0.64, 9.93, -1.72, -1.49);
    box(east, lamp, u, u + 0.031, 0.72, 9.89, -1.49, -1.45);
  }
  // Seven bronze-edged luminous coffers over the existing revolving doors.
  const entrance = frame(215.927, -726.21, -0.97065, -0.24035);
  const fascia = get('北入口实景参照重建 / 门头 · 深铜衬底');
  fascia.setTranslation([0, 6.15 * (1 - 0.48), 0]).setScale([1, 0.48, 1]);
  const letter = get('北门雨棚字');
  letter.setScale([0.48, 1, 0.48]).setTranslation([197.40845, 6.095, -732.56012]);
  const pendant = material('雨棚透光夹胶', 0xffdfa9, .13, .37, 0xffcd7c, 2.55);
  for (let i = 0; i < 7; i++) {
    const u = 8 + i * 3.29;
    box(entrance, bronze, u, u + 3.28, 5.55, 5.8, -2.46, 1.69);
    box(entrance, pendant, u + 0.135, u + 3.15, 5.517, 5.558, -2.24, 1.54);
    box(entrance, pendant, u + .13, u + 3.15, 5.535, 5.64, 1.72, 1.745);
    box(entrance, bronze, u + .09, u + 3.19, 5.492, 5.542, 1.535, 1.744);
    // Secondary rails keep the broad soffit from reading as a single bar.
    box(entrance, bronze, u + .055, u + .146, 5.465, 5.55, -2.4, 1.76);
    box(entrance, bronze, u + 3.131, u + 3.218, 5.465, 5.55, -2.4, 1.76);
    box(entrance, lamp, u + 0.07, u + 3.21, 5.555, 5.67, 1.69, 1.72);
  }
  for (const u of [7.72, 31.29]) {
    box(entrance, bronze, u - 0.21, u + 0.21, 1.24, 9.97, -2.63, -2.18);
    box(entrance, amber, u - 0.034, u + 0.034, 1.3, 9.92, -2.19, -2.14);
  }
  for (let i = 0; i < 4; i++) {
    const u = 8.37 + i * 7.46;
    box(entrance, bronze, u - 0.046, u + 0.046, 6.32, 9.94, -2.61, -2.35);
  }
  for (const y of [8.8, 9.7]) {
    box(entrance, bronze, 7.96, 31.08, y - 0.082, y + 0.08, -2.62, -2.38);
    box(entrance, lamp, 7.96, 31.08, y - 0.064, y - 0.035, -2.38, -2.36);
  }

  // A glazed band above the entrance and the lit back of its mezzanine.
  // Stay above the original revolving doors and behind the showroom glass.
  const pearl = material('夹层吊顶反光', 0xf1ded0, .18, .52, 0xffd597, .78);
  const mezz = material('入口二层烟色玻璃', 0x87959d, .42, .21, 0xb79c7e, .08, .26);
  for (let i=0; i<11; i++) {
    const x = 8.38 + i * 2.032;
    face(entrance, mezz, x, x+2.031, 6.34, 8.71, -2.293);
    box(entrance, bronze, x-.025, x+.025, 6.3, 8.78, -2.39, -2.234);
    box(entrance, pearl, x+.16, x+1.88, 8.48, 8.52, -6.39, -6.23);
    if(i%2===0) box(entrance, bronze, x+.08, x+.15, 6.32, 8.69, -6.62, -6.49);
  }
  box(entrance, bronze, 8.32,30.82,6.31,6.42,-6.81,-2.29);
  box(entrance, pearl, 8.46,30.76,6.34,6.37,-2.29,-2.25);
  for (const x of [11.41,26.59]) {
    box(entrance, bronze, x-.078,x+.078,1.27,5.54,-2.53,-2.34);
    box(entrance, pearl, x-.032,x+.032,1.38,5.45,-2.34,-2.31);
  }

  // Three stacked outdoor lightboxes beside the north tower. Reuse the
  // district's own campaign illustrations, without embedding reference photos.
  const artwork = doc.getRoot().listTextures();
  box(north, joint, 59.6, 68.78, 10.25, 35.48, -1.51, -1.12);
  for (const [i, id] of ['poster1', 'poster0', 'poster2'].entries()) {
    const tex = artwork.find((t) => t.getName() === id);
    if (!tex) throw Error('Missing shop artwork: ' + id);
    const poster = material('北塔灯箱 ' + i, 0xe8e0dc, 0.09, 0.41, 0xfff6ee, 1.23);
    poster.setBaseColorTexture(tex).setEmissiveTexture(tex);
    const y = 10.52 + i * 8.33;
    face(north, poster, 59.84, 68.54, y, y + 8.05, -1.068);
    box(north, steel, 59.74, 68.62, y - 0.088, y - 0.026, -1.12, -1.024);
  }
  // Layered shop reveals under the long southern fascia facing Huayuan Rd.
  for (const [y, d] of [
    [10.45, -2.04],
    [15.56, -2.02],
    [20.52, -1.93],
  ]) {
    box(east, bronze, -125.1, -81.08, y - 0.22, y + 0.14, d - 0.82, d + 0.09);
    box(east, lamp, -125, -81.16, y - 0.125, y + 0.005, d + 0.09, d + 0.14);
    box(east, amber, -125, -81.16, y - 0.127, y - 0.075, d + 0.145, d + 0.18);
  }

  // The street-side fascia sits above the original interior, not in the
  // circulation path. Recessed rails divide the continuous display windows.
  for (let i = 0; i < 11; i++) {
    const u = 34 + i * 2.74;
    box(entrance, steel, u, u + 0.082, 5.67, 9.9, -2.73, -2.17);
    box(entrance, coffer, u + 0.1, u + 2.67, 9.63, 9.72, -2.5, -2.29);
  }
  // The tower behind the gallery has long vertical lights on Dongfeng Rd,
  // with short horizontal corner returns facing Huayuan Rd.
  const gold = material('双塔香槟线光', 0xffdfaa, 0.13, 0.29, 0xffd690, 1.66);
  const tower = frame(153.04, -726.84, -1, 0);
  const side = frame(153.04, -726.84, 0, -1);
  const south = frame(153.04, -610.84, 0, -1);
  for (const [f, from, to, cap] of [
    [tower, 3.1, 38.9, 179.9],
    [south, -54.9, -3.1, 184.9],
  ]) {
    for (let i = 0; i < 9; i++) {
      const u = from + (i * (to - from)) / 8;
      box(f, steel, u - 0.168, u + 0.168, 35.2, cap, 0.34, 1.035);
      box(f, gold, u - 0.086, u + 0.086, 35.34, cap - 0.19, 1.032, 1.1);
    }
  }
  for (let i = 0; i < 36; i++) {
    const y = 38.11 + i * (146 / 36);
    box(side, gold, -3.24, 0.59, y, y + 0.125, 0.57, 0.67);
    box(tower, gold, -0.67, 1.87, y, y + 0.125, 0.55, 0.59);
  }
  // The source retains the rear shoe of 《天地之间》. Its two street-facing
  // tips end at y=.629 and .616 above the +.528 plaza. Match the recessed
  // light and steel lips on the remaining shoe, keeping the tips distinct.
  const plinth = material('雕塑拉丝钢座', 0x838381, 0.74, 0.32);
  const disc = new CylinderGeometry(1, 1, 1, 64);
  const bevel = new CylinderGeometry(0.95, 1, 1, 64);
  for (const [x, z, width, depth] of [
    [217.79, -739.06, 0.385, 0.31],
    [218.293, -738.449, 0.318, 0.261],
  ]) {
    const pad = frame(x, z, 0.9, -0.435);
    function ring(shape, mat, scale, bottom, top) {
      add(pad, mat, shape, 0, (bottom + top) / 2, 0, scale * width, top - bottom, scale * depth);
    }
    ring(disc, joint, 1.03, 0.517, 0.551);
    ring(disc, plinth, 1, 0.55, 0.592);
    ring(bevel, plinth, 1, 0.592, 0.609);
    ring(disc, coffer, 0.88, 0.607, 0.616);
    ring(bevel, plinth, 0.823, 0.614, 0.641);
    ring(disc, joint, 0.733, 0.64, 0.686);
  }
  finish();
}
