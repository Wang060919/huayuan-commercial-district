// WONG TUNG Group, Kai Xuan Plaza: two 34-storey offices (148 m), a six-storey
// shopping podium (27 m) and detached low shopping streets (15 m). Coordinates
// below are local fits to the site envelope and reference views, not a survey.
// https://www.wongtung.com/cn/projects/kai-xuan-plaza-2/
import { execFileSync } from 'node:child_process';
import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  Matrix4,
  PlaneGeometry,
  RingGeometry,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { builder, frame, lightMap } from './facade-kit.mjs';

const identity = new Matrix4(),
  pi = Math.PI;
const unit = new BoxGeometry(),
  disc = new CircleGeometry(1, 64);
const hash = (n) => {
  const s = Math.sin(n * 21.971 + 3.541) * 19413.314;
  return s - Math.floor(s);
};

// A negative signed area in XZ places the local positive Z axis on the exterior.
function outline(x0, x1, z0, z1, r, steps = 7) {
  const out = [];
  for (const [x, z, angle] of [
    [x1 - r, z1 - r, pi / 2],
    [x1 - r, z0 + r, 0],
    [x0 + r, z0 + r, -pi / 2],
    [x0 + r, z1 - r, -pi],
  ]) {
    for (let i = 0; i <= steps; i++) {
      const t = angle - (i * pi) / (2 * steps);
      out.push([x + r * Math.cos(t), z + r * Math.sin(t)]);
    }
  }
  return out;
}
function edges(poly, action) {
  for (let i = 0; i < poly.length; i++) {
    const [x, z] = poly[i],
      [x1, z1] = poly[(i + 1) % poly.length];
    const dx = x1 - x,
      dz = z1 - z,
      w = Math.hypot(dx, dz);
    if (w > 0.005) action(frame(x, z, dx, dz), w, i, (x + x1) / 2, (z + z1) / 2, -dz / w, dx / w);
  }
}

export async function buildKaixuan(doc) {
  const group = '凯旋中心 · 双塔与万达坊';
  if (
    doc
      .getRoot()
      .listNodes()
      .some((n) => n.getName() === group)
  )
    return;
  const { material, box, add, face, finish } = builder(doc, group, '凯旋');
  const parent = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === group);
  parent.setExtras({
    reference: 'https://www.wongtung.com/cn/projects/kai-xuan-plaza-2/',
    height_reference_m: [148, 148, 27, 15],
    location_method: '万达坊地块内按航拍和实景估位，非竣工测量。店招为商业场景示意。',
    tower_centres_xz: [
      [181.25, -449],
      [183, -351],
    ],
  });
  const basalt = material('藏青铝材', 0x172530, 0.47, 0.32);
  const mullion = material('喷砂铝框', 0x566878, 0.63, 0.27);
  const cap = material('缎银边框', 0xb5bbbc, 0.57, 0.26);
  const bright = material('细闪不锈钢', 0xd1dadd, 0.74, 0.25);
  const pale = material('珠光铝挑檐', 0x9c9588, 0.56, 0.32);
  const bronze = material('商街深铜框', 0x473831, 0.54, 0.32);
  const gold = material('商街香槟灯光', 0xebb169, 0.27, 0.31, 0xffa43a, 1.03);
  const silk = material('二层背光织物', 0xdcd8cb, 0.02, 0.73, 0xffefcc, .86);
  const curtain = lightMap(doc, '凯旋 · 灯槽渐变与细纹', 2, (s,t,k) => {
    const falloff = Math.exp(-2.25*t);
    const beam = Math.exp(-((s-.5)**2)/(.016+t*.17));
    const r = (.42+.5*falloff*beam+.017*Math.cos(240*s))*(1-.39*t);
    return k ? [r*.85,r*.97,r] : [r,r*.72,r*.41];
  });
  silk.setBaseColorTexture(curtain).setEmissiveTexture(curtain);
  const roof = material('浅灰色防水层', 0x838a8a, 0.09, 0.79);
  const trim = material('分段竖肋照明', 0xb1d4e2, 0.5, 0.22, 0xc1e3ff, 0.88);
  const amber = material('商街檐下灯条', 0xeac994, 0.36, 0.31, 0xffca82, 1.84);
  const ochre = material('香槟铜', 0xb28b62, 0.55, 0.34);
  const blue = material('浅海蓝边光', 0x99c8eb, 0.27, 0.29, 0x90caff, 1.56);
  const cobalt = material('靛蓝楼徽', 0x367ac9, 0.11, 0.35, 0x2468ff, 2.12);
  const red = material('红色指示灯', 0xc73e35, 0.18, 0.28, 0xff2314, 3.1);
  const ink = material('反射玻璃层间板', 0x1e4357, 0.66, 0.2, 0x125178, 0.065);
  const glass = material('通高茶青玻璃', 0x538196, 0.44, 0.15, 0x356789, 0.04, 0.28);
  const vent = material('塔楼设备百叶', 0x101c25, 0.33, 0.47);
  const turf = material('屋面平台耐候涂层', 0x456961, 0.02, 0.78);
  const paint = material('屋面平台安全线', 0xe8e4d4, 0.06, 0.63);

  function flat(poly, y, mat) {
    const shape = new Shape(poly.map(([x, z]) => new Vector2(x, -z)));
    add(identity, mat, new ShapeGeometry(shape).rotateX(-pi / 2), 0, y, 0, 1, 1, 1);
  }
  function beam(mat, p1, p2, width, height = width) {
    const a = new Vector3(...p1),
      b = new Vector3(...p2);
    const dir = b.clone().sub(a);
    const c = a.clone().lerp(b, 0.5);
    const x = dir.clone().normalize(),
      cross = x
        .clone()
        .cross(new Vector3(0, 1, 0))
        .normalize();
    const m = new Matrix4().makeBasis(x, cross.clone().cross(x), cross).setPosition(c);
    add(m, mat, unit, 0, 0, 0, dir.length(), height, width);
  }
  // Color and radiance atlases share UVs, keeping daytime reflections distinct
  // from the warm and cool night interiors behind the vision panels.
  function bay(s, v, k, emission) {
    const open = k >= 6,
      cool = k >= 11;
    const roll = k % 5 === 1 || k % 5 === 4;
    const perimeter = s < 0.017 || s > 0.983 || v < 0.018 || v > 0.987;
    const slab = v > 0.843 || v < 0.095,
      transom = Math.abs(v - 0.31) < 0.01;
    const radiator = v > 0.63 && v < 0.71 && s > 0.13 && s < 0.82;
    const monitor = v > 0.525 && v < 0.65 && Math.abs(s - (k % 3 === 0 ? 0.62 : 0.34)) < 0.21;
    const ceiling = v < 0.29,
      lamp = v > 0.185 && v < 0.218 && s > 0.095 && s < 0.91;
    let gain = 0.65 + 0.21 * hash(k * 2) - 0.28 * v + 0.04 * Math.sin(s * 6 + k);
    if (emission) {
      if (perimeter || transom || slab || k === 15) return [0, 0, 0];
      if (!open) return [0.003, 0.012, 0.026];
      gain *= ceiling ? 0.72 : 0.34;
      if (lamp) gain = 0.98;
      if (roll && v < 0.3 + 0.41 * hash(k)) gain = 0.104 + 0.045 * Math.sin(544 * v);
      if (v > 0.483 && s > 0.76) gain *= 0.42;
      if (radiator || monitor) gain *= 0.09;
      return cool ? [gain * 0.68, gain * 0.83, gain] : [gain, gain * 0.79, gain * 0.52];
    }
    if (k === 15) return (v * 16) % 1 < 0.2 ? [0.05, 0.07, 0.09] : [0.006, 0.012, 0.019];
    if (slab) gain *= 0.53;
    if (perimeter || transom) gain *= 0.2;
    if (open && roll && v < 0.35) gain *= 1.28;
    if (monitor || radiator) gain *= 0.79;
    return [0.036 * gain, 0.17 * gain, 0.267 * gain];
  }
  const pane = material('塔楼办公室幕墙', 0xffffff, 0.49, 0.19, 0xffffff, 1.08);
  pane.setBaseColorTexture(lightMap(doc, '凯旋 · 幕墙窗间板', 16, (s, v, k) => bay(s, v, k, false)));
  pane.setEmissiveTexture(lightMap(doc, '凯旋 · 办公套间及卷帘', 16, (s, v, k) => bay(s, v, k, true)));

  // Warm retail interiors sit behind separate metal posts and outer glass.
  const retail = material('街铺室内单元', 0xf4e3cd, 0.09, 0.67, 0xfff4e4, 1.31);
  const shopMap = lightMap(doc, '凯旋 · 内退展柜与货架', 8, (s, v, k) => {
    const wide = k % 3 === 1,
      x = (s * 4.3 + 0.4 * k) % 1;
    const ceiling = v < 0.2 + 0.06 * Math.abs(2 * s - 1);
    const spot = ceiling && (x - 0.48) ** 2 + (v * 3 - 0.32) ** 2 < 0.009;
    let g = (ceiling ? 0.57 : 0.26) + 0.08 * Math.cos(4 * s + 1.4 * k);
    if (v > 0.8) g = 0.31 - 0.17 * v;
    if (s < 0.039 || s > 0.941 || Math.abs(s - 0.61) < 0.011) g *= 0.26;
    if (!ceiling && v < 0.77 && s > 0.1 && s < 0.91) {
      if (wide) g *= 0.64 + 0.34 * Math.cos(s * 42);
      else if ((v * 8) % 1 < 0.14) g = 0.74;
      else g *= 0.27 + 0.65 * hash(Math.floor(v * 8) * 27 + Math.floor(s * 31) + 11 * k);
    }
    if (s > 0.21 && s < 0.83 && v > 0.66 && v < 0.84) g = v < 0.69 ? 0.92 : 0.105;
    if (spot) g = 1;
    // Shelf compartments, display islands and suspended pendants.
    if (k % 3 === 0 && v > 0.23 && v < 0.73) {
      const panel = Math.floor(s * 6);
      const h = 0.33 + 0.18 * hash(k * 5 + panel);
      const local = Math.abs(((s * 6) % 1) - 0.5);
      g = local < 0.32 && v > h && v < 0.69 ? 0.08 + 0.53 * hash(7 * panel + k) : 0.153;
      if (Math.abs(v - 0.3) < 0.007 && local < 0.13) g = 0.9;
    }
    if (k % 3 === 1 && v > 0.14 && v < 0.45) {
      const a = (s * 3) % 1,
        h = 0.29 + 0.047 * Math.cos(2 + Math.floor(3 * s));
      if (Math.abs(a - 0.5) < 0.008 && v <= h) g = 0.043;
      if (((a - 0.5) / 0.12) ** 2 + ((v - h) / 0.057) ** 2 < 1) g = 0.99;
    }
    if (k % 2 === 1 && v > 0.73 && v < 0.85) {
      const a = (s * 5) % 1;
      if (a < 0.044 || Math.abs(a - 0.73) < 0.024 || v < 0.746) g = 0.055;
    }
    const hue = [
      [0.48, 0.64, 0.81],
      [1, 0.51, 0.22],
      [1, 0.75, 0.53],
      [0.56, 0.31, 0.22],
      [0.42, 0.59, 0.56],
      [1, 0.66, 0.33],
      [0.72, 0.54, 0.32],
      [0.92, 0.84, 0.79],
    ][k];
    return hue.map((a) => a * g);
  });
  retail.setBaseColorTexture(shopMap).setEmissiveTexture(shopMap);
  function storefront(f, width, y, h, index, d = 0) {
    const repeat = Math.max(1, Math.round(width / 5.1)),
      w = width / repeat;
    for (let i = 0; i < repeat; i++) {
      const u = i * w,
        variant = (i * 3 + index) % 8;
      face(f, retail, u, u + w, y, y + h - 0.63, d - 0.63, variant, 8);
      face(f, glass, u, u + w, y, y + h - 0.63, d - 0.025);
      if (w > 3.4 && i % 3 !== 1) {
        const a = variant % 2 === 0 ? u + 0.26 : u + w - 1.62;
        box(f, variant % 3 === 0 ? mullion : ochre, a, a + 1.3, y + 0.05, y + 0.52, d - 0.56, d - 0.12);
        box(f, amber, a, a + 1.3, y + 0.52, y + 0.56, d - 0.56, d - 0.12);
        for (let q = 0; q < 3; q++) {
          const x = a + 0.23 + 0.39 * q;
          box(
            f,
            variant % 2 === 0 ? pale : cap,
            x - 0.121,
            x + 0.121,
            y + 0.56,
            y + 0.72 + 0.47 * hash(q * 34 + variant),
            d - 0.41,
            d - 0.19,
          );
        }
      }
      box(f, basalt, u, u + w, y + h - 0.64, y + h, d - 0.73, d + 0.09);
      box(f, amber, u + 0.04, u + w - 0.04, y + h - 0.68, y + h - 0.635, d - 0.59, d - 0.07);
      box(f, mullion, u, u + w, y + 0.01, y + 0.14, d - 0.65, d + 0.09);
      for (let j = 0; j < Math.ceil(w / 1.96); j++) {
        const post = u + (j * w) / Math.ceil(w / 1.96);
        box(f, basalt, post - 0.047, post + 0.047, y, y + h - 0.45, d - 0.27, d + 0.062);
        box(f, cap, post - 0.021, post + 0.021, y, y + h - 0.45, d + 0.062, d + 0.081);
      }
      if (w > 3.5) {
        box(f, basalt, u, u + w, y + h - 1.54, y + h - 1.46, d - 0.125, d + 0.035);
        for (const a of [-1, 1]) {
          const c = u + w * 0.5 + a * 0.14;
          box(f, ochre, c - 0.023, c + 0.023, y + 0.95, y + 1.83, d - 0.03, d + 0.13);
        }
      }
    }
  }
  function helipad(cx, cz, poly) {
    const m = frame(cx, cz, 1, 0);
    flat(poly, 145.68, roof);
    const ring = new RingGeometry(8.05, 8.39, 64).rotateX(-pi / 2);
    box(m, mullion, -12.36, 12.36, 145.6, 146.31, -12.36, 12.36);
    box(m, turf, -12, 12, 146.3, 146.39, -12, 12);
    add(m, ochre, ring, 0, 146.4, 0, 1, 1, 1);
    for (const s of [-1, 1]) {
      // Louvered service banks and slender guard rails behind the roof parapet.
      const d = s * 17.4;
      for (const a of [-12, -6, 1, 7]) {
        box(m, vent, a, a + 5.7, 145.63, 146.76, d - 1.34, d + 1.34);
        for (let j = 0; j < 15; j++)
          box(m, cap, a + 0.38 * j, a + 0.38 * j + 0.17, 146.74, 146.9, d - 1.37, d + 1.37);
      }
      for (const y of [146.25, 146.76])
        box(m, pale, -17, 17, y, y + 0.08, d - s * 2 - 0.05, d - s * 2 + 0.05);
      for (let u = -17; u <= 17; u += 2)
        box(m, cap, u - 0.052, u + 0.052, 145.64, 146.8, d - s * 2 - 0.06, d - s * 2 + 0.06);
      box(m, paint, -12, 12, 146.39, 146.42, s * 11.74 - 0.1, s * 11.74 + 0.1);
      box(m, paint, s * 11.74 - 0.1, s * 11.74 + 0.1, 146.39, 146.42, -11.6, 11.6);
      box(m, ochre, s * 1.21 - 0.24, s * 1.21 + 0.24, 146.39, 146.42, -1.94, 1.94);
      for (let i = 0; i < 8; i++) {
        const z = -10.8 + i * 3.1;
        box(m, cap, 13.65 * s - 1.45, 13.65 * s + 1.45, 145.6, 146.8, z - 1.43, z + 1.43);
        add(m, vent, new CylinderGeometry(1.08, 1.08, 0.11, 14), 13.65 * s, 146.87, z, 1, 1, 1);
      }
    }
    box(m, ochre, -1, 1, 146.39, 146.42, -0.23, 0.23);
    const tri = [
      [-6.1, 3.9],
      [0, -6.48],
      [6.1, 3.9],
    ];
    for (let i = 0; i < 3; i++) {
      const [x, z] = tri[i],
        [a, b] = tri[(i + 1) % 3];
      beam(paint, [cx + x, 146.44, cz + z], [cx + a, 146.44, cz + b], 0.68, 0.04);
    }
    edges(poly, (f, w, i) => {
      box(f, basalt, 0, w, 145.45, 147.74, -0.43, -0.04);
      for (const h of [146, 147.86]) box(f, cap, -0.02, w + 0.02, h, h + 0.14, -1.75, 0.11);
      const n = Math.ceil(w / 2.7);
      for (let j = 0; j < n; j++)
        box(f, bright, (j * w) / n - 0.065, (j * w) / n + 0.065, 145.66, 147.95, -1.78, -1.52);
      if (i % 8 === 2) box(f, red, -0.17, 0.17, 147.68, 147.99, -0.24, 0.21);
    });
  }
  function tower(cx, cz, idx) {
    const plan = outline(cx - 24, cx + 24, cz - 24.8, cz + 24.8, 7.85, 9);
    const rise = (148 - 10.8) / 32;
    edges(plan, (f, w, i, x, z, nx, nz) => {
      const count = Math.max(1, Math.round(w / 1.72)),
        span = w / count;
      const finRun = (nx > 0.99 && z < cz + 4) || (nz < -0.99 && x < cx + 1) || nx < -0.99 || nz > 0.99;
      const crest = idx * 123 + i * 31;
      storefront(f, w, 0.3, 5.25, i);
      face(f, ink, 0, w, 5.53, 10.8, -0.16);
      for (let j = 0; j < count; j++) {
        const u = j * span,
          fin = finRun && (j < count * 0.56 || j > count * 0.92);
        box(f, mullion, u - 0.029, u + 0.029, 5.53, 147.94, -0.21, 0.036);
        if (j % 3 === 1 || (count === 1 && i % 3 === 0)) box(f, cap, u - 0.17, u + 0.17, 0.27, 10.9, -0.54, 0.23);
        for (let level = 0; level < 32; level++) {
          const base = 10.8 + level * rise;
          const key = hash(idx * 283 + i * 2 + level * 317 + Math.floor((j + (level % 3)) / 4) * 19);
          const seed = hash(level * 95 + crest + j * 53.7);
          const blackout = (level === 10 || level === 21) && !fin;
          const variant = blackout
            ? 15
            : level < 31 && key < 0.177
              ? key < 0.125
                ? 6 + Math.floor(seed * 5)
                : 11 + Math.floor(seed * 4)
              : Math.floor(seed * 6);
          face(f, pane, u - 0.003, u + span + 0.003, base, base + rise, 0, variant, 16);
        }
        if (fin) {
          box(f, basalt, u - 0.19, u + 0.19, 10.84, 148, 0.01, 0.52);
          box(f, cap, u - 0.113, u + 0.113, 10.92, 148, 0.52, 0.635);
          for (let k = 0; k < 8; k++) {
            const a = hash(crest + 31 * j + 17 * k);
            const y = 11 + k * 17.1 + a * 6.2;
            const end = Math.min(147.94, y + 6.4 + a * 4.35);
            box(f, a < 0.44 ? bright : trim, u - 0.1, u + 0.1, y, end, 0.635, 0.702);
          }
        }
      }
      for (let k = 0; k <= 32; k++) {
        const y = 10.8 + k * rise;
        face(f, basalt, 0, w, y - 0.085, y, 0.055);
        if (k % 2 === 1) face(f, mullion, 0, w, y - 1.39, y - 1.34, 0.032);
      }
      box(f, cap, -0.012, w + 0.012, 10.43, 10.82, -0.34, 0.28);
    });
    helipad(cx, cz, plan);
    const f = frame(cx + 21.8, cz - 22.52, -1, -1);
    for (const side of [-1, 1]) {
      const angle = side * 1.06;
      const bar = new BoxGeometry(3.35, 0.69, 0.26).rotateZ(angle);
      add(f, cobalt, bar, -side * 0.76, 144.03, 0.28, 1, 1, 1);
    }
    add(f, red, disc, 0, 143.39, 0.48, 0.42, 0.42, 1);
  }
  tower(181.25, -449, 0);
  tower(183, -351, 1);

  // Commercial wings and shop rows. The two outboard blades leave a genuine
  // recess for the east entrance. Street-facing tenant bays remain accessible.
  const veil = material('双曲灯幕银色百叶', 0x73757d, 0.45, 0.32, 0xffffff, 1.19);
  const luminous = lightMap(doc, '凯旋 · 水纹透光板', 8, (s, t, k) => {
    const x = (s + k) / 8;
    const u = t - 0.28 * Math.sin(5.8 * x - 0.46) + 0.08 * Math.cos(13 * x);
    const l = 0.035 + 0.85 * Math.exp(-((u - 0.34) ** 2) / 0.017) + 0.43 * Math.exp(-((u - 0.58) ** 2) / 0.021);
    const wrapped = (t * 18) % 1;
    const v = l * (.72 + .28 * wrapped) * (s < .01 ? .58 : 1);
    return [v * (.61 + .19 * x), v * .71, v];
  });
  veil.setEmissiveTexture(luminous);
  const ivory = material('圆屏鳍片漫反射', 0xb3a790, 0.36, 0.37, 0xffc686, 0.63);
  const display = material('圆形广告柔光', 0xf3fbff, 0.09, 0.25, 0xfff9f3, 1.11);
  // The disc is seen at close range. Bake an independent square LED image,
  // including radius, silk highlights and fine edge lines in image space.
  const width = 768;
  const led = Buffer.alloc(width * width * 3);
  const palette = [
    [23, 42, 80],
    [41, 127, 166],
    [59, 177, 192],
    [241, 221, 159],
    [217, 100, 53],
    [188, 47, 38],
    [98, 20, 49],
    [224, 108, 63],
    [236, 200, 158],
  ];
  for (let j = 0; j < width; j++)
    for (let i = 0; i < width; i++) {
      const x = ((i + 0.5) / width - 0.5) * 2,
        y = ((j + 0.5) / width - 0.5) * 2;
      const r = Math.hypot(x, y),
        a = Math.atan2(y, x);
      const s = 2.13*x - .91*y + .52*Math.sin(3.2*x+4*y);
      const folds = 2.4*x + .4*y + 1.23*Math.cos(3*y+s) + .21*Math.sin(8*y + 3*s);
      const p = 4.45 + 4.36 * Math.sin(folds + 2 * r);
      const k = Math.floor(p),
        f = p - k;
      const wave = Math.abs(Math.sin(4 * folds + 3 * r));
      const rim = Math.abs(r - 0.92) < 0.006 || Math.abs(r - 0.88) < 0.003;
      const dust = hash(i + j * 971);
      const gloss = 66 * wave ** 36 + 19 * Math.cos(48 * folds - 3 * a) ** 8 + (dust > 0.997 ? 144 : 0);
      const shine = 0.79 + 0.21 * Math.cos(5 * folds + 4 * r) + 0.1 * dust;
      for (let h = 0; h < 3; h++) {
        const color = palette[k][h] * (1 - f) + palette[(k + 1) % palette.length][h] * f;
        led[3 * (j * width + i) + h] = rim
          ? [240, 198, 137][h]
          : Math.min(255, Math.round(color * shine + gloss));
      }
    }
  const graphic = doc
    .createTexture('凯旋 · 圆屏流彩')
    .setImage(
      execFileSync(
        process.env.MAGICK_BIN || 'magick',
        ['-size', width + 'x' + width, '-depth', '8', 'rgb:-', '-strip', 'png24:-'],
        { input: led, maxBuffer: 4 * 1024 * 1024 },
      ),
    )
    .setMimeType('image/png');
  const lens = disc.clone(),
    uv = lens.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) - 0.5) / 0.875 + 0.5);
  display.setBaseColorTexture(graphic).setEmissiveTexture(graphic);
  function roundSign(f, u, y, d, r) {
    // Seal the gap from the projecting circular trim to the ribs behind it.
    add(f, basalt, new CylinderGeometry(r + .35, r + .35, d + .23, 96).rotateX(pi / 2), u, y, (d+.23)/2, 1, 1, 1);
    add(f, mullion, new RingGeometry(r*.7, r, 96), u, y, d+.255, 1,1,1);
    add(f, cap, new RingGeometry(r*.694, r*.733, 96), u, y, d+.27, 1,1,1);
    add(f, blue, new RingGeometry(r*.69,r*.7,96),u,y,d+.275,1,1,1);
    for (let j=0; j<48; j++) {
      const a = j*pi/24;
      const ray = new PlaneGeometry(.025,.236*r).translate(0,.855*r,0).rotateZ(a);
      add(f, basalt, ray,u,y,d+.267,1,1,1);
    }
    add(f, bright, new RingGeometry(r, r + 0.37, 64), u, y, d + 0.247, 1, 1, 1);
    add(f, display, lens, u, y, d + 0.28, r*.695, r*.695, 1);
    add(f, amber, new RingGeometry(r + 0.13, r + 0.19, 64), u, y, d + 0.26, 1, 1, 1);
  }
  // Bake the lettering at build time so the self-contained GLB is independent
  // of browser fonts and non-Latin fallback behavior.
  const labelCache = new Map();
  function letters(f, u, y, d, width, h, text, emitter = 0xffdf94) {
    if (!labelCache.has(text)) {
      let font = process.env.KAIXUAN_FONT;
      if (!font) {
        try {
          font = execFileSync('fc-match', ['-f', '%{file}', 'Source Han Sans CN:style=Bold'], {
            encoding: 'utf8',
          });
        } catch {
          font = 'Source-Han-Sans-CN-Bold';
        }
      }
      const img = execFileSync(process.env.MAGICK_BIN || 'magick', [
        '-background',
        'none',
        '-fill',
        'white',
        '-font',
        font,
        '-pointsize',
        '125',
        'label:' + text,
        '-trim',
        '+repage',
        '-resize',
        '810x160>',
        '-gravity',
        'center',
        '-extent',
        '115%x100%',
        '-strip',
        'png32:-',
      ]);
      const map = doc
        .createTexture('凯旋 · ' + text)
        .setImage(img)
        .setMimeType('image/png');
      const sign = material('发光店名 ' + text, 0xffeed2, 0.11, 0.31, emitter, text === '万达坊' ? 1.08 : text === 'WANDA PLACE' ? .8 : 1.28);
      sign.setBaseColorTexture(map).setEmissiveTexture(map).setAlphaMode('MASK').setAlphaCutoff(0.28);
      labelCache.set(text, sign);
    }
    face(f, labelCache.get(text), u - width / 2, u + width / 2, y - h / 2, y + h / 2, d);
  }
  function shopRow(poly, H, kind) {
    const main = kind === 'front',
      fluted = main || kind === 'wing',
      arcade = kind === 'street';
    const postY = fluted && !main ? 5.5 : 10.7;
    flat(poly, H - 0.06, roof);
    edges(poly, (f, w, i, x, z, nx, nz) => {
      const showcase = main && nx > 0.99;
      const east = nx > 0.98 && x > 206;
      const storefrontY = 0.3;
      storefront(f, w, storefrontY, 5.21, i);
      if (postY > 6) {
        const m = Math.max(1, Math.round(w / 2.03));
        for (let j = 0; j < m; j++) {
          const u = (j * w) / m;
          if (showcase || (main && z>-383 && x>215)) {
            face(f, silk, u, u+w/m, 5.46, postY, -.39, 1, 2);
            box(f, basalt, u, u + w/m, 9.36,9.42,-.4,.065);
          } else face(f, retail, u, u + w / m, 5.46, postY, -0.39, (j + i + 2) % 8, 8);
          face(f, glass, u, u + w / m, 5.46, postY, -0.034);
          box(f, mullion, u - 0.038, u + 0.038, 5.45, postY, -0.23, 0.086);
        }
      }
      if (fluted && w > 12) {
        // Deep ledges at the shopfront create a distinct band below the lantern.
        box(f, bronze, 0, w, 4.77,5.55,.088,.145);
        box(f, ochre, 0, w, 4.72,4.78,-.03,.235);
        box(f, amber, 0, w, 4.68,4.72,.135,.191);
        for (let a=0; a<w; a+=2.5) box(f, bronze, a,a+.059,.32,4.75,-.25,.167);
      }
      if (w > 12) {
        const tenants = ['花园咖啡', 'ATELIER', '拾光书店', 'HORIZON', '朴食', '山 茶', 'STUDIO'];
        const count = Math.round(w / 10);
        for (let j = 0; j < count; j++) {
          if (kind === 'wing' && east && Math.abs((j + 0.5) / count - 0.5) < 0.35) continue;
          const name = tenants[(i + j + Math.floor(H)) % tenants.length];
          letters(
            f,
            ((j + 0.5) * w) / count,
            5.18,
            fluted ? .18 : .112,
            name.length * 0.45,
            0.412,
            name,
            j % 3 === 2 ? 0xb9e5ff : 0xffe4b9,
          );
        }
      }
      const start = postY - 0.02;
      box(f, basalt, -0.01, w + 0.01, start, start + 0.35, -0.81, 0.49);
      box(f, amber, -0.02, w + 0.02, start - 0.04, start + 0.03, 0.27, 0.46);
      if (fluted) {
        if (showcase) {
          for (let j = 0; j < 8; j++)
            face(f, veil, (j * w) / 8, ((j + 1) * w) / 8, start + 0.31, H - 0.18, 0.02, j, 8);
        } else face(f, ivory, -0.02, w + 0.02, start + 0.31, H - 0.18, 0.02);
        const rows = Math.round((H - start - 0.5) / 0.88);
        for (let j = 0; j < rows; j++) {
          const y = start + 0.36 + ((H - start - 0.52) * j) / rows;
          const reach = 0.38 + 0.15 * Math.cos(x * 0.094 + z * 0.087 - j * 0.08);
          const slit = main && (j===3 || j===4 || j===10 || j===11) && z>-383 && x>215;
          if (slit) {
            face(f, ink, 0,w,y-.08,y+.78,.08);
            box(f, mullion, 0,.049,y-.08,y+.78,.066,.105);
          } else {
            box(f, pale, -0.064, w + 0.064, y, y + 0.219, -.12, reach);
            face(f, bronze, -.061, w+.061, y+.046, y+.115, reach+.007);
            face(f, bright, -.055, w+.055, y+.183, y+.213, reach+.01);
          }
        }
      } else {
        face(f, arcade ? ink : pale, -0.02, w + 0.02, start + 0.29, H - 0.15, 0);
        if (!arcade) {
          for (let h = start + 0.53; h < H - 0.15; h += 1.26)
            box(f, cap, -0.054, w + 0.054, h - 0.13, h, -0.11, 0.22);
          for (let a = 0.09; a < w; a += 3.66)
            face(f, mullion, a - 0.027, a + 0.027, start + 0.31, H - 0.16, 0.021);
        } else {
          for (let j = 0; j < 5; j++) {
            const y = start + 0.5 + j * 0.73;
            box(f, cap, -0.04, w + 0.04, y, y + 0.3, -0.1, 0.32);
            if (j === 1 || j === 4) face(f, blue, -0.03, w + 0.03, y - 0.083, y, 0.1);
          }
          box(f, bright, -0.07, w + 0.07, 5.46, 5.77, -0.39, 0.56);
        }
      }
      box(f, pale, -0.084, w + 0.084, H - 0.21, H + 0.02, -0.62, 0.48);
      box(f, bright, -0.05, w + 0.05, H, H + 0.32, -0.16, 0.1);
      if (arcade || main) box(f, blue, -0.04, w + 0.04, H - 0.24, H - 0.18, 0.29, 0.54);
    });
  }
  // The floor slab extends underneath the offices. The front of the towers
  // remains exposed, with a western service block and an elliptical rooflight.
  shopRow(outline(111, 168, -476, -335, 5), 26.2, 'rear');
  shopRow(outline(154, 210, -433, -363, 4.2), 26.83, 'rear');
  shopRow(outline(196, 220.78, -446, -377, 4.6), 27, 'front');
  shopRow(outline(200.65, 220.79, -365.1, -340.4, 4.05), 26.6, 'wing');
  shopRow(outline(133, 166, -487, -453, 4), 21.8, 'rear');
  const east = frame(220.78, 0, 0, -1);
  roundSign(east, 352.1, 15.8, 0.88, 6.83);
  const north = frame(0, -446, -1, 0);
  roundSign(north, -211.31, 17.9, .86, 5.45);
  {
    // Thin shadow returns carry the lettering instead of a flat black box.
    for (const [b,t] of [[15.42,16.99],[17.05,20.61]]) {
      box(east, bronze, 388.51,402.49,b,t, .07,.602);
      box(east, basalt, 388.58,402.42,b+.065,t-.065,.602,.67);
    }
    letters(east, 395.5, 18.94, 0.806, 12.61, 2.77, '万达坊', 0xffac42);
    letters(east, 395.5, 16.18, 0.806, 11.86, 0.92, 'WANDA PLACE', 0xffac42);
    for (const [x, y, r] of [
      [394.67, 22.96, 1.53], [397.27, 24.41, 1.21],
      [398.59, 22.14, .86], [391.85, 22.73, .82], [399.82, 24.02, .53],
    ]) {
      add(east, bronze, new CylinderGeometry(r+.14,r+.14,.54,48).rotateX(pi/2),x,y,.524,1,1,1);
      add(east, gold, disc,x,y,.806,r,r,1);
      if (x>397 || x<393) for(let k=-7;k<=7;k++) {
        const v = k*r/8, a = Math.sqrt(r*r-v*v);
        face(east,bronze,x-a,x+a,y+v-.018,y+v+.018,.821);
      }
    }
  }
  // Recessed street entry and a suspended triangulated canopy. Face local +Z
  // toward Huayuan Road. The soffit is modelled for street-level viewpoints.
  const entry = frame(211, -371.05, 0, -1);
  // Five paired sliding doors under the patterned spandrel. The entry backs
  // onto the recessed shop row at x=210. Keep the pedestrian corridor clear.
  const opening = 11.87;
  const step = opening/5;
  for(let i=0; i<5; i++) {
    const u=(i-2.5)*step;
    face(entry, retail,u,u+step,.35,4.76,-.72,[1,2,5,2,1][i],8);
    face(entry, silk,u,u+step,4.67,5.97,-.44,0,2);
    for(let k=0;k<2;k++){
      const a=u+k*step/2;
      face(entry,glass,a,a+step/2,.35,5.97,.06);
      box(entry,ochre,a-.021,a+.021,.35,3.82,.03,.11);
      const p=u+step/2+(k===0?-.119:.119);
      box(entry,bright,p-.018,p+.018,1.14,2.12,.042,.16);
      face(entry,cap,a+.011,a+step/2-.02,1.72,1.765,.075);
    }
    box(entry,bronze,u-.072,u+.072,.32,6.21,-.51,.125);
    box(entry,amber,u+.05,u+.09,.45,4.64,.13,.16);
    box(entry,basalt,u,u+step,3.62,3.88,-.64,.2);
    box(entry,gold,u,u+step,3.89,3.97,-.45,.16);
  }
  box(entry,bronze,-5.94,5.94,4.63,4.74,-.58,.23);
  box(entry,bronze,-5.94,5.94,5.96,6.18,-.58,.23);
  box(entry,basalt,-6,6,6.16,24.94,-1.45,-.47);
  for(let i=-4;i<=4;i++){
    box(entry, bronze,i*1.29-.03,i*1.29+.03,6.16,10.51,-.47,-.396);
    for (let k=0;k<2;k++) {
      const a=(i+.5*k)*1.29;
      for (let j=0;j<4;j++){
        if(Math.abs(a)>5.4) continue;
        const b=6.5+j;
        if(Math.abs(a)<3.25 && b>6.5 && b<9.45) continue;
        add(entry, gold, disc, a,b,-.36,.028,.028,1);
      }
    }
  }
  letters(entry,.07,7.87,-.32,6.23,1.43,'万达坊');
  for(const [u,v,r] of [[.02,9.01,.36],[.76,9.26,.24],[-.72,9.11,.18]])
    add(entry,gold,disc,u,v,-.28,r,r,1);
  // Diamond lattice beyond the canopy, with alternating warm backlit panels.
  for (let i=-5; i<5; i++) {
    const u=i*1.17;
    for(let j=0;j<8;j++){
      const y=10.98+j*1.68;
      const a=-371.05-u;
      const b=a-1.17;
      beam(ochre,[210.74,y,a],[210.74,y+1.68,b],.059);
      beam(mullion,[210.78,y,b],[210.78,y+1.68,a],.056);
      face(entry,hash(i*41+j*17)>.72?silk:ink,u,u+1.17,y,y+1.68,-.36,0,2);
      add(entry, amber, disc,u+.585,y+.84,-.147,.067,.067,1);
    }
  }
  // The shade fits entirely between z=-377 and -365.1, meeting both returns
  // through horizontal brackets. Ribs, a glass lid and luminous edge are separate.
  const canopy = new CylinderGeometry(1,1,.11,80);
  const cover = material('透明夹胶雨棚',0xb5d5df,.28,.14,0xffce8b,.055,.26);
  const rx=5.77, rz=6.16, edge=6.13;
  add(entry,cover,canopy,0,11.36,edge,rx,1,rz);
  for(const [inner,outer,y,m] of [[.945,1.005,11.21,bronze],[.955,.975,11.18,amber],[.061,.947,11.25,cover]]){
    add(entry,m,new RingGeometry(inner,outer,80).rotateX(pi/2),0,y,edge,rx,1,rz);
  }
  add(entry,bright,new CylinderGeometry(1,.98,.24,80,1,true),0,11.315,edge,rx,1,rz);
  for(let j=0;j<2;j++){
    const faceY=11.275+j*.06;
    for(let i=-5;i<=5;i++){
      const u=i*.96;
      const t=Math.sqrt(1-(u/(j?rz:rx))**2);
      if(j===0)box(entry,ochre,u-.042,u+.042,faceY-.053,faceY,edge-t*rz,edge+t*rz);
      else box(entry,mullion,-t*rx,t*rx,faceY-.047,faceY,edge+u-.048,edge+u+.048);
    }
  }
  for(let i=0; i<36; i++){
    const t=i*pi/18, u=.965*rx*Math.cos(t), d=edge+.966*rz*Math.sin(t);
    if(i%2===0 && d>1.3) {
      const p=[210.86,9.61,-371.05-u*.156], q=[211+d,11.14,-371.05-u];
      beam(ochre,p,q,.15,.179);
      beam(gold,[p[0],p[1]-.08,p[2]],[q[0],q[1]-.09,q[2]],.065,.04);
    }
    add(entry,amber,disc.clone().rotateX(pi/2),u,11.13,d,.098,.098,1);
  }
  for (const s of [-1,1]) {
    for(let k=-1;k<=1;k++){
      const d=edge+1.67*k;
      box(entry,bronze,s*5.7-.34,s*5.7+.34,11.17,11.48,d-.092,d+.092);
    }
  }
  // Elliptical glass lantern, triangulated with alternating chord offsets.
  const lantern = material('菱形天窗夹胶玻璃', 0x528195, 0.53, 0.18, 0xbba67a, 0.26);
  // Continuous curb between the roof membrane and the bottom chord.
  const baseRing = new CylinderGeometry(1,1,.49,24,1,true).rotateY(7*pi/24);
  add(identity, basalt,baseRing,181,26.94,-401,11.68,1,16.72);
  const crownPoint = (i, l) => {
    const a = ((i + l * 0.5) * pi) / 12;
    return [
      181 + ((11.68 * l) / 7) * Math.cos(a),
      27.14 + 2.84 * (1 - (l / 7) ** 2),
      -401 + ((16.72 * l) / 7) * Math.sin(a),
    ];
  };
  // Use nested ring panels to avoid rectangular corner gaps in the skylight.
  const dome = new CircleGeometry(1, 24);
  for (let l = 1; l <= 7; l++) {
    const ring = l === 1 ? dome : new RingGeometry((l - 1) / 7, l / 7, 24);
    const attr = ring.attributes.position;
    for (let j = 0; j < attr.count; j++) {
      const layer = l === 1 ? (j === 0 ? 0 : 1) : j >= 25 ? l : l - 1;
      const p = crownPoint(l === 1 ? j - 1 : j % 25, layer);
      attr.setXYZ(j, ...p);
    }
    // Reverse the primitive winding after mapping the XY ring to XZ.
    const idx = ring.index.array;
    for (let j = 0; j < idx.length; j += 3) [idx[j], idx[j + 1]] = [idx[j + 1], idx[j]];
    ring.computeVertexNormals();
    add(identity, lantern, ring, 0, 0, 0, 1, 1, 1);
    for (let i = 0; i < 24; i++) {
      const v = crownPoint(i, l);
      beam(mullion, v, crownPoint(i + 1, l), l === 7 ? 0.42 : 0.09);
      beam(cap, v, crownPoint(i, l - 1), 0.102);
      if (l > 1) beam(mullion, v, crownPoint(i + 1, l - 1), 0.078);
    }
  }
  // The transverse roof strip holds the extraction cowls and maintenance walks.
  for (const [x, z, x1, z1, H] of [
    [115, -469, 152, -350, 26.2],
    [165, -422, 171, -379, 26.83],
    [209, -437, 215, -383, 27],
  ]) {
    box(identity, mullion, x, x1, H - 0.1, H + 0.28, z, z1);
    const units = Math.floor((z1 - z) / 5.45);
    for (let j = 0; j < units; j++) {
      const b = z + 5.45 * j;
      if (j % 5 === 3) continue;
      box(identity, pale, x + 0.7, x1 - 0.6, H + 0.28, H + 1.1, b + 0.31, b + 5);
      if (x1 - x > 10) {
        for (let k = 0; k < 5; k++) {
          box(identity, cap, x + 1.67 + 6.7 * k, x + 5.7 + 6.7 * k, H + 1.1, H + 2.33, b + 0.9, b + 4.56);
          add(
            identity,
            vent,
            new CylinderGeometry(1.29, 1.29, 0.17, 16),
            x + 3.68 + 6.7 * k,
            H + 2.43,
            b + 2.71,
            1,
            1,
            1,
          );
        }
      } else box(identity, ink, x + 0.73, x1 - 0.63, H + 1.1, H + 1.24, b + 0.36, b + 4.86);
    }
  }

  // Independent retail pavilions frame a public passage to Nongke Road.
  shopRow(outline(78, 100, -476, -354, 6.8), 14.5, 'street');
  shopRow(outline(78, 148, -344, -321, 5.9), 14.7, 'street');
  shopRow(outline(79, 201, -309, -281, 8.45), 14.85, 'street');
  for (let i = 0; i < 35; i++) {
    const x = 87 + i * 3.08;
    box(identity, cap, x, x + 0.145, 14.91, 16.17, -307, -283.2);
    box(identity, lantern, x + 0.145, x + 3.08, 15.63, 15.81, -306.85, -283.35);
  }
  for (let i = 0; i < 6; i++) box(identity, pale, 87, 194.8, 16.16, 16.42, -307 + i * 4.71, -306.74 + i * 4.71);
  // Two-level bridge openings remain clear below 5.2 m. Deck widths and tread
  // rise are local approximations; these are not route graph nodes.
  function bridge(x0, x1, z0, z1, alongX, landingZ) {
    const bx = (x0 + x1) / 2,
      bz = (z0 + z1) / 2;
    const f = frame(bx, bz, alongX ? 1 : 0, alongX ? 0 : -1);
    const len = (alongX ? x1 - x0 : z1 - z0) / 2,
      side = (alongX ? z1 - z0 : x1 - x0) / 2;
    box(f, mullion, -len, len, 5.22, 5.74, -side, side);
    for (const s of [-1, 1]) {
      const d = s * side;
      // Negative local u faces south. Leave a west-side opening only at the upper landing.
      const start = landingZ !== undefined && s < 0 ? bz - landingZ : -len;
      box(f, amber, -len, len, 5.26, 5.36, d - 0.051, d + 0.051);
      box(f, glass, start, len, 5.73, 6.93, d - 0.044, d + 0.044);
      box(f, cap, start, len, 6.91, 7.02, d - 0.09, d + 0.09);
      for (let i = start; i < len; i += 1.55) box(f, cap, i, i + 0.068, 5.62, 6.96, d - 0.094, d + 0.094);
    }
  }
  bridge(99.6, 111.6, -443, -438, true);
  bridge(99.6, 111.6, -394, -389, true);
  bridge(102, 107, -322, -308, false);
  bridge(132, 137, -322, -308, false);
  bridge(176, 181, -327, -308, false, -312.56);
  // Paired escalators and continuous sloping steel/stringer assembly.
  // A level upper landing links the escalators to the bridge at x=176.
  // The underside remains above the route through the public arcade.
  box(identity,mullion,168.69,176.02,5.24,5.739,-312.57,-308.97);
  box(identity,cap,168.66,175.94,5.73,5.76,-312.54,-308.99);
  for (const [x0,x1,z0,z1] of [[168.66,168.75,-312.57,-309],[173.01,176,-312.56,-312.47]]){
    box(identity,glass,x0,x1,5.76,6.91,z0,z1);
    box(identity,bronze,x0,x1,6.91,7.02,z0,z1);
  }
  for (const x of [169.76, 172.0]) {
    const run = 11.7,
      z = -324.21;
    for (let i = 0; i < 39; i++) {
      const y = 0.35 + (i * 5.39) / 38;
      box(identity, mullion, x - 0.86, x + 0.86, y - 0.24, y, z + 0.3 * i, z + 0.3 * i + 0.303);
      box(identity, ochre, x - 0.79, x + 0.79, y, y + 0.014, z + 0.3 * i, z + 0.3 * i + 0.027);
    }
    for (const a of [-0.91, 0.91]) {
      const line = (m, y, w, h) => beam(m, [x + a, y, z], [x + a, y + 5.39, z + run], w, h);
      line(cap, 0.13, 0.204, 0.58);
      line(glass, 0.82, 0.075, 0.98);
      line(basalt, 1.34, 0.19, 0.126);
      line(amber, 0.35, 0.223, 0.073);
    }
  }
  finish();
}
