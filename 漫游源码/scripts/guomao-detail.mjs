// Winshang, May 2025 (news733242) and Zhengzhou Evening News, May 2026
// (381106): east-facing curtain wall, ribbon, faceted corner LED and tower fins.
// Keep the existing storefronts and the original, offline motion artwork.
import { CircleGeometry, ExtrudeGeometry, PlaneGeometry, Shape } from 'three';
import { builder, frame, lightMap } from './facade-kit.mjs';
import { eastStreet } from './guomao-street.mjs';

export function refineGuomao(doc) {
  const root = doc.getRoot();
  const name = '国贸 · 花园路玻璃礼盒';
  const nodes = new Map(root.listNodes().map((node) => [node.getName(), node]));
  if (!nodes.has('Colab_GI_Carrier') || nodes.has(name)) return;
  // Retire the simplified office block, ellipsoid and flat shopfront.
  // Do not touch the matching southern gallery, its tour camera or its shops.
  for (const [id, node] of nodes) {
    if (
      /^(744245342 · 建筑$|北侧办公塔字|国贸V4 · 北塔 ·|国贸细部 · 北塔 ·|新田360 · (北侧办公塔|北区屋面|北翼商业) ·)/.test(
        id,
      )
    )
      node.dispose();
  }
  const { material, add, box, face, finish } = builder(doc, name, '国贸礼幕');
  const existing = (pattern) => {
    const result = root.listMaterials().find((m) => pattern.test(m.getName()));
    if (!result) throw Error('国贸实景材质缺失 ' + pattern);
    return result;
  };
  const charcoal = material('深色背板', 0x1d2431, 0.38, 0.52);
  const metal = material('竖梃', 0x7a898f, 0.57, 0.32);
  const perimeter = material('金色描边', 0xdcab65, 0.43, 0.33, 0xffcf82, 1.46);
  const wrap = material('香槟织带', 0xd69a51, 0.38, 0.35, 0xffb660, 0.33);
  // The real bow has a darker, faceted foil centre and a bright piping.
  const knot = material('缎带折面', 0xf5b462, 0.35, 0.29, 0xffb55a, 0.81);
  const glitter = lightMap(doc, '国贸 · 金箔反光', 4, (s, v, i) => {
    const u = (i + s) * 0.25,
      x = Math.floor(139 * u),
      y = Math.floor(141 * v);
    const h = Math.sin(x * 51.136 + y * 73.71) * 6721.76;
    const fleck = h - Math.floor(h);
    const gain =
      0.31 + 0.23 * Math.pow(fleck, 2) + 0.27 * Math.pow(fleck, 14) + 0.19 * Math.cos((v - 0.28) * 14 + u * 4) ** 4;
    return [gain, gain * 0.89, gain * 0.74];
  });
  knot.setEmissiveTexture(glitter);
  knot.setBaseColorTexture(glitter);
  const light = material('店铺檐口', 0xf3ddbb, 0.14, 0.36, 0xffdbaf, 1.48);
  const facade = frame(204, 550.75, 0, -1);
  const corner = frame(204, 485.5, -4.78, -9.62);
  const span = 65.25,
    h = 44.8;
  const booth = existing(/街区V3 · 橱窗内部陈列图集/)
    .clone()
    .setName('国贸礼幕 · 商廊展柜')
    .setEmissiveFactor([0.82, 0.76, 0.68]);
  const redTrim = material('街角 · 赤铜灯槽', 0x9d2a20, 0.32, 0.29, 0xff3926, 0.67);
  const wall = material('蓝灰超白面玻璃', 0x6a9599, 0.48, 0.15, 0x518788, 0.075, 0.33);
  const floors = [0x284745, 0x425f61, 0x314949, 0x3d5354].map((t, i) =>
    material('层间阴影 ' + i, t, 0.43, 0.28, 0x7eb6aa, 0.065 + i * 0.014),
  );
  const { pink, logos } = eastStreet(doc, { box, face, add, material, wall, metal, light, charcoal, booth });
  box(corner, charcoal, -0.09, 10.85, 4.83, h, -0.68, 0.19);
  face(corner, pink, 0.07, 10.67, 5.05, 44.55, 0.216);
  for (const x of [-0.03, 10.77]) box(corner, metal, x - 0.04, x + 0.04, 4.93, h, 0.19, 0.24);

  // Cap and sill sit outside the 10.6 x 39.5 m active LED area.
  box(corner, metal, -0.07, 10.81, 44.56, 44.78, 0.18, 0.32);
  box(corner, charcoal, -0.12, 10.85, 4.82, 5.04, 0.15, 0.61);
  box(corner, light, -0.04, 10.77, 4.79, 4.82, 0.43, 0.58);

  // The old wing had a flat, opaque wall. Retain the original core behind
  // a full-height glass frontage with inset display bays and asymmetric joints.
  box(facade, charcoal, 0, span, 7.92, h, -5.04, -1.55);
  box(facade, charcoal, 0, 0.18, 8, h, -5.07, 0);
  box(facade, charcoal, span - 0.2, span, 8, h, -5.07, 0);
  box(facade, metal, 0, span, h, h + 0.12, -5.08, 0.13);
  const pitch = span / 32;
  const interior = material('北区 · 商廊悬顶', 0x999791, 0.18, 0.48);
  for (let i = 0; i < 32; i++) {
    const l = pitch * i,
      r = l + pitch;
    for (let k = 0; k < 6; k++) {
      const y = 8.05 + k * 6.1;
      const shift = (i % 3) * 0.73;
      box(facade, floors[(i + Math.floor(i / 3) + k * 3) % 4], l, r, y, y + 6.08, -1.63, -1.37);
      box(facade, charcoal, l, r, y, y + 0.46, -1.34, -0.24);
      if ((i * 3 + k * 7) % 13 < 3) box(facade, light, l + 0.16, r - 0.16, y + 5.47, y + 5.57, -1.31, -0.87);
      if ((Math.floor(i / 2) + 3 * k) % 11 < 2) {
        face(facade, booth, l, r, y + 1.04, y + 5.36, -1.26, (i + k) % 4, 4);
        box(facade, interior, l, r, y + 5.43, y + 5.49, -1.3, -0.32);
      }
      box(facade, metal, l, r, y + 2.2 + shift, y + 2.259 + shift, -0.13, -0.03);
    }
    face(facade, wall, l, r, 8, h, -0.09);
    box(facade, charcoal, l - 0.041, l + 0.041, 8, h, -0.34, 0.045);
    box(facade, metal, l - 0.023, l + 0.023, 8, h, 0.045, 0.077);
  }
  for (const [f, width, sections] of [
    [facade, span, 12],
    [corner, 10.76, 2],
  ]) {
    if (f === facade) box(f, charcoal, 0, width, 7.51, 8.03, -4.41, 0.65);
    box(f, perimeter, 0, width, h - 0.07, h + 0.03, 0.09, 0.19);
    for (let j = 0; j < sections; j++) {
      const x = (j * width) / sections,
        end = ((j + 1) * width) / sections;
      const cap = f === corner ? 4.08 : 6.64;
      const depth = j % 3 === 0 ? -1.44 : -0.82;
      if (f === facade && j >= sections - 2) {
        // Tall narrow red lights at the entrance immediately before the LED.
        for (let i = 0; i < 3; i++) {
          const u = x + (i + 0.28) * ((end - x) / 3);
          box(f, charcoal, u - 0.089, u + 0.089, 0.4, cap, -0.08, 0.21);
          box(f, redTrim, u - 0.041, u + 0.041, 0.6, cap - 0.09, 0.21, 0.25);
        }
      }
      face(f, booth, x, end, 0.49, cap, depth, (j * 3 + 1) % 4, 4);
      for (const xx of [x, end]) box(f, charcoal, xx - 0.05, xx + 0.05, 0.42, cap, depth - 0.07, 0);
      box(f, light, x + 0.08, end - 0.08, cap - 0.16, cap, depth, -0.11);
      box(f, charcoal, x, end, cap, cap + 0.87, -1.59, 0.15);
      box(f, light, x + 0.11, end - 0.11, cap + 0.78, cap + 0.855, 0.18, 0.3);
      if (f === facade) {
        const low = j % 3 === 1 ? 0.83 : 0.61;
        box(f, charcoal, x + 0.05, end - 0.05, 0.43, low, -0.8, 0.1);
        face(f, logos, x + 0.61, end - 0.61, cap + 0.04, cap + 0.71, 0.172, (j * 3 + 1) % 4, 4);
        for (const h of [1.25, 3.59, 5.32]) box(f, metal, x, end, h, h + 0.052, -0.12, 0.09);
        if (j % 3 === 0) {
          for (const u of [x + 0.88, end - 0.88]) {
            box(f, metal, u, u + 0.08, 0.48, 3.62, -0.16, 0.11);
            box(f, wrap, u + 0.13, u + 0.19, 1.36, 2.48, 0.1, 0.18);
          }
          box(f, charcoal, x, end, 3.47, 3.57, -1.29, 0.86);
          box(f, light, x + 0.16, end - 0.16, 3.43, 3.48, 0.76, 0.86);
        } else {
          box(f, charcoal, x + 0.43, end - 0.43, 0.49, 1.36, -0.72, -0.12);
          box(f, metal, x + 0.39, end - 0.39, 1.36, 1.42, -0.8, -0.09);
        }
      }
      face(f, wall, x, end, 0.48, cap, -0.025);
      for (const m of [x, (x + end) / 2]) box(f, metal, m - 0.055, m + 0.055, 0.42, cap, -0.45, 0.09);
    }
  }

  const cx = 50.36,
    cy = 33.8;
  box(facade, wrap, 0, span, cy - 1.46, cy + 1.46, 0.11, 0.24);
  box(facade, wrap, cx - 1.51, cx + 1.51, 8, h, 0.2, 0.32);
  for (const side of [-1, 1]) {
    const x = cx + side * 1.49,
      y = cy + side * 1.46;
    box(facade, perimeter, 0, span, y - 0.052, y + 0.052, 0.24, 0.32);
    box(facade, perimeter, x - 0.052, x + 0.052, 8, h, 0.32, 0.41);
    const loop = new Shape();
    loop.moveTo(0, 0);
    loop.bezierCurveTo(2.6, 3, 6.84, 6.1, 6.78, 1.64);
    loop.bezierCurveTo(6.64, -3.1, 5.16, -4.24, 0, 0);
    const tail = new Shape();
    tail.moveTo(0, 0);
    tail.bezierCurveTo(0.55, -1.84, 2.65, -4.64, 4.66, -5.08);
    tail.quadraticCurveTo(4.2, -7.2, 2.73, -7.54);
    tail.bezierCurveTo(1.4, -6.42, 0.16, -4.65, 0, 0);
    for (const shape of [loop, tail]) {
      const ribbon = new ExtrudeGeometry(shape, {
        depth: 0.21,
        bevelSize: 0.08,
        bevelThickness: 0.08,
        curveSegments: 14,
      });
      if (side < 0) ribbon.rotateY(Math.PI).translate(0, 0, 0.21);
      const d = shape === loop ? 0.85 : 0.49;
      // Bulge the loops, easing back at the centre tie. The piping follows
      // the same profile so that its silhouette stays attached in side view.
      const rise = (x, y) =>
        shape === loop ? 0.82 * Math.sin(Math.abs(x) * 0.44) + 0.06 * y : 0.19 * Math.sin(-y * 0.36);
      const { uv, position } = ribbon.attributes;
      for (let j = 0; j < uv.count; j++) {
        position.setZ(j, position.getZ(j) + rise(position.getX(j), position.getY(j)));
        uv.setXY(j, 0.5 + position.getX(j) / 15, 0.61 + position.getY(j) / 14);
      }
      ribbon.computeVertexNormals();
      add(facade, knot, ribbon, cx, cy, d, 1, 1, 1);
      const path = shape.getPoints(16);
      for (let j = 1; j < path.length; j++) {
        const a = path[j - 1],
          b = path[j],
          len = a.distanceTo(b);
        if (len < 0.01) continue;
        const trim = new PlaneGeometry(len + 0.035, 0.101).rotateZ(Math.atan2(b.y - a.y, (b.x - a.x) * side));
        const edge = trim.attributes.position;
        for (let k = 0; k < edge.count; k++) {
          edge.setZ(k, rise(edge.getX(k) + (side * (a.x + b.x)) / 2, edge.getY(k) + (a.y + b.y) / 2));
        }
        trim.computeVertexNormals();
        add(facade, perimeter, trim, cx + (side * (a.x + b.x)) / 2, cy + (a.y + b.y) / 2, d + 0.33, 1, 1, 1);
      }
    }
  }
  box(facade, knot, cx - 0.81, cx + 0.81, cy - 0.88, cy + 0.92, 0.47, 1.41);
  // Mixed circular foil sequins and angular inlays at different reliefs.
  const sequin = new CircleGeometry(1, 12);
  const foil = new PlaneGeometry(1, 1).rotateZ(Math.PI / 4);
  const bright = material('金箔颗粒', 0xffce86, 0.58, 0.36, 0xffcb77, 1.08);
  const shade = material('古铜颗粒', 0xb68350, 0.6, 0.4, 0xfea853, 0.17);
  const variation = (i) => 0.5 + 0.5 * Math.sin(i * 24.263 + Math.cos(i * 0.942) * 11);
  for (let i = 0; i < 23; i++) {
    const vertical = i >= 15;
    const x = vertical ? cx + 0.82 * Math.cos(i * 1.24) : 1.9 + i * 4.27;
    const y = vertical ? 10.3 + (i - 15) * 4.74 : cy + 0.69 * Math.cos(i * 2.43);
    const radius = 0.31 + 0.34 * variation(i * 67);
    add(facade, bright, sequin, x, y, vertical ? 0.334 : 0.255, radius, radius, 1);
  }
  for (let i = 0; i < 950; i++) {
    const x = i < 590 ? 0.4 + variation(2 * i) * 64.45 : cx + (variation(2 * i) - 0.5) * 2.41;
    const y = i < 590 ? cy + (variation(2 * i + 1) - 0.5) * 2.37 : 8.5 + variation(2 * i + 1) * 35.6;
    const size = 0.045 + 0.248 * variation(i + 117);
    const circular = i % 4 === 0;
    const radius = circular ? size * 1.24 : size;
    const relief = (i < 590 ? 0.268 : 0.346) + 0.033 * variation(i * 57);
    add(facade, i % 3 && !circular ? shade : bright, circular ? sequin : foil, x, y, relief, radius, radius, 1);
  }

  // Trace the actual segmented faces of the southern curtain wall.
  // The channel sits outside the existing 530 mm opaque spandrels.
  const cool = material('弧塔铂银导光肋', 0x86a0bd, 0.43, 0.28, 0x94c5fe, 0.77);
  {
    const base = 26.5,
      top = 102.29,
      cut = 189;
    const tower = nodes.get('新田360 · 南侧办公塔 · 弧面玻璃与石色冠脊');
    const geo = tower
      .getMesh()
      .listPrimitives()
      .find((p) => p.getMaterial().getName().includes('弧面银蓝办公玻璃'));
    const a = geo.getAttribute('POSITION'),
      unique = new Map();
    for (let i = 0; i < a.getCount(); i++) {
      const [x, , z] = a.getElement(i, []);
      if (x > cut) unique.set(x + ',' + z, [x, z]);
    }
    const points = [...unique.values()].sort((a, b) => b[1] - a[1]);
    for (let j = 1; j < points.length; j++) {
      const [x, z] = points[j - 1],
        dx = points[j][0] - x,
        dz = points[j][1] - z;
      const width = Math.hypot(dx, dz);
      if (width < 0.7) continue;
      const f = frame(x, z, dx, dz);
      for (const u of [width * 0.25, width * 0.75]) {
        box(f, metal, u - 0.068, u + 0.068, base, top, 0.3, 0.66);
        box(f, cool, u - 0.042, u + 0.042, base, top, 0.66, 0.701);
      }
    }
  }
  finish();
}
