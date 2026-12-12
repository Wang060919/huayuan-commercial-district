// 东风路站 F 口。参考 2026-11-18 郑州地铁启用报道的第一张照片。
// https://k.sina.com.cn/article_2773591493_a551a5c50190169xq.html
// The existing map point is the threshold. Keep the canopy BEHIND the point
// so both of the southeast A01 walks can start on the open landing.
export function addDongfengExit(T, group, x, z, parts) {
  const { mk, place, beam, pos, cacheGeom, cube, steel, dark, iron } = parts;
  const angle = 0.235;
  const at = (u, y, d) => pos(x, z, angle, u, d, y);
  const box = (m, u, y, d, w, h, depth) => place(cube, m, ...at(u, y, d), w, h, depth, angle);
  const frame = new T.Matrix4().makeRotationY(angle).setPosition(x, 0, z);
  // Incline the side glazing and structural uprights together. Separate folds
  // step outward along the tunnel, leaving a sawtooth white fascia.
  function lean(m, u, y, d, w, h, depth, dx, dy = 0) {
    const matrix = new T.Matrix4().set(w, dx, 0, u, 0, h, dy, y, 0, 0, depth, d, 0, 0, 0, 1);
    cacheGeom(cube, m, matrix.premultiply(frame));
  }
  const finish = (c, strength, roughness = 0.44, metalness = 0.28) =>
    mk(c, roughness, metalness, { emissive: c, emissiveIntensity: strength });
  const white = finish(0xe3e7ec, 0.22);
  const granite = finish(0xaeb1b0, 0.072, 0.73, 0.06);
  const window = mk(0x498899, 0.15, 0.37, {
    transparent: true,
    opacity: 0.59,
    depthWrite: false,
    emissive: 0x429aac,
    emissiveIntensity: 0.18,
  });
  const teal = finish(0x195065, 0.36, 0.23, 0.47);
  const strip = finish(0xfff2d9, 1.65);
  const safety = finish(0xedb747, 0.34);
  const rubber = finish(0x0c1823, 0.05);

  // The original park mesh is at +0.25 m and the walking route at +0.82 m.
  box(granite, 0.88, 0.405, -2.85, 8.6, 0.81, 6.4);
  box(dark, 0.88, 0.255, -2.85, 8.61, 0.13, 6.41);
  // Top UVs of the ramp run from the street (v=0) to the canopy (v=1).
  // Bake the two pools of light into the paving, keeping local lights out
  // of the district-wide shader. Reuse the same stone for the outer apron.
  const w = 768,
    h = 512,
    rgba = new Uint8Array(w * h * 4);
  let seed = 157;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let j = 0; j < h; j++) {
    const d = 5.3 * (1 - j / h),
      row = Math.floor((j * 11) / h);
    for (let i = 0; i < w; i++) {
      const x = (8.6 * i) / w - 3.42,
        tile = (i * 10) / w + 0.5 * (row % 2);
      const joint = tile % 1 < 0.015 || ((j * 11) / h) % 1 < 0.022;
      const stone = 0.89 + 0.075 * Math.sin(Math.floor(tile) * 33 + row * 91) + 0.19 * rand();
      const spill = 123 * Math.exp(-0.3 * (x * x + d * d)) + 96 * Math.exp(-0.78 * ((x - 3.83) ** 2 + d * d));
      const l = Math.min(247, (102 + spill) * stone * (joint ? 0.59 : 1));
      const offset = (j * w + i) * 4;
      rgba[offset] = l;
      rgba[offset + 1] = l + 3;
      rgba[offset + 2] = l + 6;
      rgba[offset + 3] = 255;
    }
  }
  const stoneMap = new T.DataTexture(rgba, w, h);
  stoneMap.colorSpace = T.SRGBColorSpace;
  stoneMap.generateMipmaps = true;
  stoneMap.minFilter = T.LinearMipmapLinearFilter;
  stoneMap.magFilter = T.LinearFilter;
  stoneMap.anisotropy = 8;
  stoneMap.needsUpdate = true;
  const pavers = mk(0xd5d7d4, 0.43, 0.16, {
    map: stoneMap,
    emissive: 0xfff8e9,
    emissiveIntensity: 0.44,
    emissiveMap: stoneMap,
  });
  lean(pavers, 0.88, 0.41, 3, 8.6, 0.26, 5.3, 0, -0.54);
  lean(granite, 0.88, 0.2, 3, 8.59, 0.2, 5.3, 0, -0.54);
  box(pavers, 0.88, 0.21, 0.56, 14.8, 0.109, 14.5);
  // Slim edge kerbs and paving strips keep the five-metre approach clear.
  for (const u of [-3.36, 5.12]) {
    lean(granite, u, 0.515, 3, 0.125, 0.225, 5.3, 0, -0.54);
    lean(steel, u, 0.634, 3, 0.116, 0.012, 5.3, 0, -0.54);
    for (const d of [0.74, 2.7, 4.66]) {
      const y = 0.81 - ((d - 0.35) * 0.54) / 5.3;
      box(iron, u, y + 0.32, d, 0.145, 0.64, 0.145);
      box(strip, u, y + 0.591, d, 0.15, 0.045, 0.15);
    }
  }
  for (let i = 0; i < 30; ++i) box(safety, i * 0.12 - 1.74, 0.816, 0.04, 0.074, 0.012, 0.27);
  for (let i = 0; i < 5; i++) {
    box(safety, 3.69 + i * 0.07, 0.818, -0.075, 0.034, 0.017, 0.83);
    lean(safety, 3.69 + i * 0.07, 0.55, 3, 0.034, 0.016, 5.3, 0, -0.54);
  }
  for (const d of [-0.45, -0.31, -0.17]) box(steel, 0, 0.819, d, 3.54, 0.015, 0.028);
  for (let i = 0; i < 7; i++) box(steel, (i - 3) * 0.5, 4.485, -0.538, 0.012, 0.303, 0.016);
  box(granite, -2.04, 1.32, -0.41, 0.5, 1.04, 0.59);
  box(white, -2.04, 1.85, -0.41, 0.54, 0.038, 0.62);
  box(teal, -2.04, 1.57, -0.107, 0.423, 0.404, 0.025);
  for (let i = 0; i < 5; i++) box(white, -2.04, 1.686 - i * 0.055, -0.091, 0.315, 0.016, 0.012);

  // Two downward escalators. The short exposed run ends under the opaque
  // spandrel instead of cutting through the shared city terrain mesh.
  box(rubber, 0, 0.831, -3.18, 3.69, 0.04, 5.78);
  box(teal, 0, 2.58, -5.96, 3.78, 3.58, 0.13);
  // Back glazing is trapezoidal where the inclined ribs meet its end frame.
  for (const side of [-1, 1]) {
    lean(teal, side * 1.99, 2.62, -5.97, 0.47, 3.37, 0.09, side * 0.31);
    lean(white, side * 2.035, 2.62, -6.026, 0.119, 3.39, 0.115, side * 0.35);
    lean(steel, side * 0.74, 2.62, -6.048, 0.061, 3.39, 0.068, side * 0.61);
    box(window, side * 0.94, 2.62, -6.035, 1.86, 3.32, 0.016);
  }
  for (const y of [1.02, 2.11, 3.22, 4.29]) {
    box(white, 0, y, -6.056, 3.52 + 0.21 * y, 0.064, 0.086);
  }
  box(strip, 0, 4.224, -6.076, 4.3, 0.034, 0.035);
  box(steel, 0, 2.65, -6.06, 0.057, 3.31, 0.06);
  box(granite, 0, 0.946, -6.081, 3.77, 0.252, 0.11);
  box(rubber, 0, 1.77, -5.83, 3.45, 1.9, 0.13);
  for (const side of [-1, 1]) {
    box(steel, side * 1.68, 1.79, -5.74, 0.095, 1.93, 0.09);
    box(strip, side * 1.52, 1.97, -5.72, 0.025, 1.45, 0.038);
    for (let j = 0; j < 4; j++) box(steel, side * 1.113, 3.85, -5.75 + j * 0.35, 0.034, 0.18, 0.26);
  }
  box(white, 0, 2.8, -5.74, 3.5, 0.235, 0.19);
  box(strip, 0, 2.67, -5.69, 3.44, 0.038, 0.045);
  for (const lane of [-0.84, 0.84]) {
    for (let i = 0; i < 10; i++) {
      const d = -0.64 - i * 0.324,
        y = 1.16 - i * 0.031;
      box(iron, lane, y, d, 1.41, 0.065, 0.325);
      box(steel, lane, y + 0.031, d + 0.135, 1.38, 0.012, 0.042);
    }
    box(dark, lane, 0.948, -0.465, 1.56, 0.282, 0.092);
    for (const offset of [-0.666, 0.666]) box(safety, lane + offset, 1.198, -0.62, 0.036, 0.012, 0.28);
  }
  for (const u of [-1.66, 0, 1.66]) {
    box(steel, u, 1.28, -1.34, 0.16, 0.6, 1.64);
    box(window, u, 1.72, -1.46, 0.088, 0.56, 1.52);
    box(rubber, u, 2, -1.41, 0.11, 0.087, 1.61);
    beam(rubber, at(u, 2, -2.21), at(u, 0.9, -4.51), 0.104);
    beam(steel, at(u, 1.58, -2.21), at(u, 0.88, -3.69), 0.112);
    for (let i = 0; i < 8; i++) {
      const end = (a) => at(u, 1.755 + 0.245 * Math.cos(a), -0.61 + 0.245 * Math.sin(a));
      beam(rubber, end((i * Math.PI) / 8), end(((i + 1) * Math.PI) / 8), 0.098);
    }
    box(strip, u, 1.425, -0.51, 0.116, 0.065, 0.045);
  }

  for (let i = 0; i < 4; i++) {
    const d = -1.22 - 1.36 * i,
      t = i % 2 ? 0.37 : 0.64;
    box(white, 0, 4.48, d, 4.07 + 2 * t, 0.32, 1.351);
    box(teal, 0, 4.306, d, 3.7 + 2 * t, 0.055, 1.34);
    box(strip, 0, 4.261, d, 3.48, 0.05, 0.064);
    for (const side of [-1, 1]) {
      const u = (1.835 + t * 0.5) * side;
      lean(window, u, 2.64, d, 0.052, 3.39, 1.36, t * side);
      for (const edge of [-0.64, 0.64]) lean(white, u, 2.64, d + edge, 0.099, 3.39, 0.074, t * side);
      for (const v of [0.32, 0.68]) box(steel, (1.84 + t * v) * side, 0.945 + 3.39 * v, d, 0.095, 0.048, 1.36);
      box(granite, side * 1.85, 0.943, d, 0.22, 0.26, 1.36);
      box(strip, side * 1.775, 1.08, d, 0.062, 0.032, 1.33);
    }
  }

  // Glazed lift, paired doors, control panel, projecting two-tier cornice.
  box(granite, 3.83, 2.9, -3.74, 2.58, 4.18, 3.34);
  box(white, 3.83, 5, -3.73, 2.82, 0.19, 3.62);
  for (let i = 0; i < 4; i++) {
    box(iron, 3.83, 0.91 + i * 0.99, -5.42, 2.55, 0.024, 0.03);
    box(iron, 5.13, 0.91 + i * 0.99, -3.74, 0.03, 0.024, 3.32);
  }
  for (let i = 0; i < 11; i++) {
    box(steel, 3.83, 1.2 + i * 0.087, -5.456, 2.19, 0.043, 0.053);
  }
  box(teal, 3.83, 2.92, -2.03, 2.47, 4.05, 0.14);
  box(window, 3.83, 2.34, -1.35, 2.46, 3.08, 1.24);
  box(white, 3.83, 3.96, -1.33, 2.74, 0.17, 1.57);
  box(dark, 3.83, 3.41, -0.69, 2.51, 0.36, 0.14);
  for (const u of [2.61, 3.06, 3.83, 4.6, 5.05]) box(steel, u, 2.33, -0.72, 0.057, 3.02, 0.09);
  for (const u of [3.445, 4.215]) box(teal, u, 2.035, -0.804, 0.738, 2.38, 0.09);
  box(strip, 3.83, 3.188, -0.706, 1.49, 0.034, 0.04);
  box(iron, 4.825, 1.97, -0.667, 0.22, 0.51, 0.04);
  box(strip, 4.825, 2.026, -0.642, 0.086, 0.068, 0.012);
  for (const u of [3.27, 4.4]) beam(steel, at(u, 0.833, -0.72), at(u, 1.7, -0.72), 0.056);

  // A single sRGB print atlas for the freestanding totem and lift header.
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#122730';
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  function line(text, u, y, size, color = '#f3fcff') {
    ctx.font = '600 ' + size + 'px "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(text, u, y);
  }
  line('地铁', 148, 52, 51);
  line('METRO', 148, 101, 26);
  [...'东风路站'].forEach((c, i) => line(c, 177, 182 + i * 89, 80));
  ctx.save();
  ctx.translate(74, 312);
  ctx.rotate(Math.PI / 2);
  line('DONG FENG LU', 0, 0, 39);
  ctx.restore();
  for (const [i, c] of ['#ffe146', '#96d45e'].entries()) {
    ctx.fillStyle = c;
    ctx.fillRect(21 + i * 110, 516, 104, 94);
    line(i ? '8' : '2', 73 + 110 * i, 564, 81, '#102226');
  }
  line('F', 128, 721, 188);
  line('无障碍电梯 →', 128, 859, 32);
  line('← 东风路', 128, 934, 37);
  line('DONGFENG RD', 128, 976, 22);
  line('F', 325, 59, 80, '#f7cc46');
  line('无障碍电梯', 535, 40, 48);
  line('ACCESSIBLE LIFT', 535, 89, 24);
  line('东风路站', 841, 57, 54);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  const label = mk(0xffffff, 0.39, 0.06, { map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 1.1 });
  function print(u, y, d, w, h, left, top, right, bottom) {
    const panel = new T.PlaneGeometry(w, h);
    const uv = panel.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (left + (right - left) * uv.getX(i)) / 1024, 1 - (bottom + (top - bottom) * uv.getY(i)) / 1024);
    }
    place(panel, label, ...at(u, y, d), 1, 1, 1, angle);
  }
  box(granite, -2.723, 1.02, -0.38, 1.01, 0.45, 0.58);
  box(dark, -2.723, 2.87, -0.38, 0.88, 3.36, 0.24);
  print(-2.723, 2.87, -0.251, 0.817, 3.28, 0, 0, 256, 1024);
  print(3.83, 3.41, -0.61, 2.42, 0.338, 256, 0, 1024, 121);
  group.userData.dongfengF = '2026-11-18 启用照片所示东风路站 F 口，造型参照，尺寸及扶梯、无障碍电梯细节为示意。';
}
