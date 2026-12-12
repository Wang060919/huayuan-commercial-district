// Dongfeng Road, west of the Zhenghong podium. Local metres, Y-up.
// The bands, curtain-wall rhythm and the cluster of low retail volumes
// follow the street and aerial photos. Dimensions are estimates.
import { Matrix4 } from 'three';
import { builder, frame, lightMap } from './facade-kit.mjs';

export function buildShixi(doc) {
  const { material, box, face, finish } = builder(doc, '世玺中心 · 东风路商业组团', '世玺');
  const finishMetal = material('氟碳银白横带', 0xd8dedd, 0.45, 0.25);
  const fins = material('阳极氧化鳍片', 0x87a5ac, 0.6, 0.28);
  const dark = material('暖灰竖梃', 0x223e46, 0.53, 0.32);
  const spandrel = material('釉面层间板', 0x224653, 0.43, 0.3);
  const core = material('灰色机房屋面', 0x667375, 0.18, 0.77);
  const wall = material('米色石灰岩', 0xc7c5b9, 0.19, 0.54);
  const glazing = material('临街低铁玻璃', 0x496875, 0.43, 0.17, 0x000000, 0, 0.39);
  const door = material('门厅深色背墙', 0x49433a, 0.14, 0.47);
  const trim = material('檐下洗墙灯', 0xffefc0, 0.23, 0.36, 0xffdda3, 2.1);
  const sill = material('沿街花岗石铺装', 0x908f89, 0.1, 0.67);
  const line = material('压顶伸缩缝', 0x424b51, 0.16, 0.59);
  const crown = material('天际冠沿微光', 0xb2ced1, 0.46, 0.28, 0xb9ebff, 0.43);
  const glow = material('挑空大堂木纹格栅', 0xb68f65, 0.12, 0.52, 0xffc884, 0.43);
  const bronze = material('深铜橱窗型材', 0x584739, 0.52, 0.31);
  const satin = material('拉丝香槟铝板', 0xc6a17b, 0.59, 0.32);
  const porcelain = material('白色搪瓷包边', 0xe3e5dd, 0.18, 0.29, 0xe9f0ef, 0.13);
  const deck = material('浅灰防水卷材', 0x969997, 0.08, 0.78);
  const materials = doc.getRoot().listMaterials();
  const stock = materials.find((m) => m.getName().includes('街区V3 · 橱窗内部陈列图集'));
  const display = stock ? stock.clone().setName('世玺 · 橱窗内景').setEmissiveFactor([0.58, 0.49, 0.39]) : glow;
  const category = materials.find((m) => m.getName() === '国贸礼幕 · 店招 · 背光字');
  const world = new Matrix4();
  const slab = (m, l, r, b, t, n, s) => box(world, m, l, r, b, t, n, s);
  // Top-left, top-right, bottom-right, bottom-left as viewed on a north-up plan.
  function sides(l, r, n, s) {
    return [
      [frame(r, n, -1, 0), r - l],
      [frame(r, s, 0, -1), s - n],
      [frame(l, s, 1, 0), r - l],
      [frame(l, n, 0, 1), s - n],
    ];
  }
  let seed = 762;
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  // A bank of recessed office interiors, with blinds at different levels,
  // dark reveals, ceiling strips and the occasional lit partition.
  const atlas = lightMap(doc, '世玺 · 分层办公进深', 8, (s, t, i) => {
    const blind = [0, 0.23, 0.54, 0.12, 0.88, 0.42, 0.14, 0][i];
    let v = t < blind ? 0.54 + 0.09 * Math.sin(179 * t) : 0.24 + 0.23 * t;
    if (t > 0.79) v *= 0.33;
    if (t < 0.17 && t > 0.095 && s > 0.08 && s < 0.83 && i % 3 !== 0) v = 1;
    if (i % 2 === 0 && s > 0.72 && s < 0.78) v *= 0.38;
    if (s < 0.07 || s > 0.93 || t > 0.95 || t < 0.025) v *= 0.33;
    return [v, v, v];
  });
  const lamps = [0xbed7e7, 0xffe9c3, 0xd6eaff].map((color, i) =>
    material('办公室内层 ' + i, 0x30484b, 0.1, 0.51, color, [0.21, 1.57, 1.07][i]).setEmissiveTexture(atlas),
  );
  const glass = [0x497782, 0x547e80, 0x567981, 0x598a87, 0x3b666c].map((c, i) =>
    material('蓝绿反射玻璃 ' + i, c, 0.48, 0.145 + i * 0.018),
  );
  const tower = [-40, 13, -773, -739];
  const storey = 3.95,
    base = 18.12,
    count = 26,
    roof = base + storey * count;
  slab(core, -39.55, 12.55, base - 0.1, roof, -772.55, -739.45);
  for (const [f, L] of sides(...tower)) {
    const columns = Math.round(L / 1.48),
      step = L / columns;
    for (let j = 0; j < count; j++) {
      const y = base + j * storey;
      box(f, spandrel, 0, L, y, y + 0.87, -0.49, 0.02);
      const belt = j % 4 === 1;
      if (belt) {
        box(f, porcelain, -0.19, L + 0.19, y + 0.02, y + 0.63, -0.06, 0.19);
        box(f, dark, 0, L, y - 0.06, y + 0.02, -0.03, 0.16);
        box(f, crown, 0, L, y + 0.58, y + 0.644, 0.18, 0.209);
        for (let k = 1; k < columns; k += 2)
          box(f, fins, k * step - 0.012, k * step + 0.012, y + 0.024, y + 0.57, 0.19, 0.2);
      }
      const activeFloor = rnd() > 0.42;
      let lit = 0;
      for (let k = 0; k < columns; k++) {
        const l = k * step,
          r = l + step;
        if (k % 4 === 0) lit = activeFloor && rnd() < 0.47 ? (rnd() < 0.46 ? 1 : 2) : 0;
        const litBay = lit > 0 && rnd() > 0.14;
        const panel = glass[Math.floor(rnd() * glass.length)];
        const reveal = y + 0.87,
          lintel = y + storey;
        if (litBay || rnd() < 0.4) {
          face(f, lamps[litBay ? lit : 0], l, r, reveal, lintel, -0.39, Math.floor(rnd() * 8), 8);
          face(f, glazing, l, r, reveal, lintel, 0.006);
          box(f, spandrel, l, r, reveal, reveal + 0.065, -0.45, 0);
          box(f, dark, l, l + 0.055, reveal, lintel, -0.42, 0.006);
        } else face(f, panel, l, r, reveal, lintel, 0);
        if (rnd() < 0.13) {
          box(f, dark, l + 0.06, r - 0.06, y + 2.93, y + 3.04, 0, 0.066);
          box(f, fins, l + 0.062, r - 0.062, y + 2.98, y + 3.03, 0.06, 0.081);
        }
      }
      box(f, dark, 0, L, y + 0.83, y + 0.91, -0.015, 0.064);
    }
    for (let k = 0; k <= columns; k++) {
      const u = k * step,
        wide = k % 4 === 0;
      box(f, wide ? fins : dark, u - 0.039, u + 0.039, base, roof, -0.016, wide ? 0.145 : 0.06);
      if (wide) box(f, finishMetal, u - 0.029, u + 0.029, base, roof, 0.145, 0.158);
    }
    box(f, glass[0], 0, L, roof, roof + 2.55, -0.38, -0.12);
    for (let k = 0; k < columns; k++) {
      const a = k * step;
      face(
        f,
        lamps[k % 6 === 2 ? 2 : 0],
        a + 0.04,
        a + step - 0.04,
        roof + 0.37,
        roof + 2.19,
        -0.099,
        (k * 3) % 8,
        8,
      );
      face(f, glazing, a + 0.032, a + step - 0.032, roof + 0.37, roof + 2.19, 0.007);
    }
    for (let i = 0; i <= columns; i++)
      box(f, fins, i * step - 0.04, i * step + 0.04, roof, roof + 2.58, -0.14, 0.04);
    box(f, finishMetal, -0.15, L + 0.15, roof + 2.49, roof + 2.68, -0.47, 0.145);
    box(f, crown, 0, L, roof + 2.38, roof + 2.49, -0.13, 0.06);
  }
  slab(core, -28, 2, roof, roof + 3.4, -762, -750);
  slab(deck, -28.16, 2.16, roof + 3.38, roof + 3.56, -762.16, -749.84);
  for (const [f, L] of sides(-28, 2, -762, -750)) {
    for (let i = 0; i < 10; i++)
      box(f, fins, 0.46, L - 0.46, roof + 0.5 + i * 0.25, roof + 0.61 + i * 0.25, -0.04, 0.14);
    for (let i = 1; i < L; i += 2.4) box(f, dark, i, i + 0.069, roof + 0.31, roof + 3.14, 0.12, 0.19);
  }
  for (let i = 0; i < 7; i++) {
    const x = -35 + i * 6;
    slab(fins, x, x + 4.1, roof, roof + 1.2, -770, -766);
    for (let j = 0; j < 8; j++)
      slab(dark, x + 0.14, x + 3.96, roof + 1.2, roof + 1.27, -769.8 + j * 0.46, -769.66 + j * 0.46);
  }
  // Recessed doors, deep slab soffits, shops and a lower open-air passage.
  function shop(l, r, n, s, floors, stone) {
    const h = (base - 0.36) / 4,
      top = 0.36 + floors * h;
    const main = l === -51;
    const skin = stone ? porcelain : spandrel;
    if (main) {
      // Cut a real vestibule out of the backing mass behind the central pair of door bays.
      const bay = (r - l) / Math.round((r - l) / 3.2),
        a = r - 12 * bay,
        b = r - 10 * bay,
        end = n + 7.35;
      slab(core, l + 1.42, r - 1.42, 0.31, top - 0.18, end, s - 1.42);
      slab(core, l + 1.42, a, 0.31, top - 0.18, n + 1.42, end);
      slab(core, b, r - 1.42, 0.31, top - 0.18, n + 1.42, end);
      slab(core, a, b, 3.49, top - 0.18, n + 1.42, end);
      slab(wall, a, b, 0.355, 0.425, n + 0.014, end);
      slab(door, a, b, 3.322, 3.51, n + 0.12, end);
      slab(glow, a, b, 0.41, 3.324, end - 0.13, end + 0.02);
      for (let i = 0; i < 5; i++) {
        const z = n + 1.57 + i * 1.34;
        slab(trim, a + 0.54, b - 0.54, 3.28, 3.33, z, z + 0.086);
        for (const x of [a, b - 0.09]) {
          slab(satin, x, x + 0.09, 0.41, 3.336, z, z + 0.135);
          slab(trim, x + 0.01, x + 0.079, 0.52, 3.19, z - 0.026, z);
        }
      }
      for (const x of [a + 0.58, b - 2.58]) {
        slab(bronze, x, x + 2, 0.41, 2.98, end - 0.36, end - 0.115);
        slab(satin, x + 0.09, x + 1.91, 0.425, 2.62, end - 0.39, end - 0.36);
        slab(door, x + 0.982, x + 1.018, 0.425, 2.62, end - 0.412, end - 0.39);
        slab(trim, x + 0.79, x + 1.21, 2.748, 2.829, end - 0.395, end - 0.36);
      }
      slab(door, a + 0.42, a + 2.06, 0.419, 1.35, n + 3.56, n + 4.34);
      slab(wall, a + 0.36, a + 2.12, 1.34, 1.44, n + 3.48, n + 4.42);
      slab(trim, a + 0.52, a + 1.96, 1.2, 1.26, n + 3.51, n + 3.59);
    } else slab(core, l + 1.42, r - 1.42, 0.31, top - 0.18, n + 1.42, s - 1.42);
    slab(deck, l + 0.06, r - 0.06, top - 0.2, top + 0.018, n + 0.06, s - 0.06);
    for (const [side, [f, L]] of sides(l, r, n, s).entries()) {
      const cols = Math.round(L / 3.2),
        w = L / cols;
      for (let j = 0; j < floors; j++) {
        const y = 0.36 + j * h,
          lintel = y + h - 0.72;
        box(f, skin, -0.12, L + 0.12, lintel, y + h, -1.5, 0.12);
        box(f, finishMetal, -0.24, L + 0.24, y + h - 0.13, y + h, -0.03, 0.24);
        box(f, trim, 0, L, lintel - 0.05, lintel, -0.48, -0.37);
        box(f, dark, 0, L, lintel - 0.08, lintel, -0.12, 0.14);
        box(f, bronze, 0, L, y, y + 0.105, -1.41, 0.056);
        for (let i = 0; i < cols; i++) {
          const a = i * w,
            b = a + w,
            c = (a + b) / 2;
          const lobby = main && side === 0 && i >= 8 && i <= 13;
          const zone = Math.floor(i / 3) + side + floors + (stone ? 1 : 0);
          const theme = [2, 0, 3, 1][zone % 4];
          const entry = !j && (lobby ? i === 10 || i === 11 : i % 3 === 1);
          // Tuck the inner end panels behind the corner piers, clear of the return wall.
          const u = i === 0 ? a + 1.33 : a,
            v = i === cols - 1 ? b - 1.33 : b;
          if (!(lobby && entry)) box(f, door, u, v, y + 0.09, lintel, -1.44, -1.36);
          if (!j) {
            const head = y + 3.06;
            const back = lobby ? glow : display;
            if (!(lobby && entry)) face(f, back, u, v, y + 0.1, head, -1.344, theme, 4);
            box(f, bronze, a, b, head, lintel - 0.08, -1.37, 0.088);
            if (!lobby && entry && category)
              face(f, category, a + 0.025, b - 0.025, head + 0.032, lintel - 0.109, 0.105, [2, 0, 1, 3][theme], 4);
            box(f, trim, a + 0.1, b - 0.1, head - 0.06, head, -0.59, -0.47);
            if (entry) {
              for (const k of [-1, 1]) {
                const hinge = c + k * 0.96,
                  handle = c + k * 0.133;
                box(f, bronze, hinge - 0.046, hinge + 0.046, y + 0.064, head, -0.12, 0.091);
                box(f, satin, handle - 0.025, handle + 0.025, y + 0.83, y + 1.87, 0.073, 0.137);
                for (const h0 of [0.9, 1.74])
                  box(f, satin, handle - 0.023, handle + 0.023, y + h0, y + h0 + 0.05, -0.01, 0.08);
              }
              box(f, bronze, c - 0.98, c + 0.98, y + 2.45, y + 2.52, -0.09, 0.084);
              box(f, satin, c - 0.98, c + 0.98, y + 0.01, y + 0.046, 0.06, 0.23);
            } else if (lobby) {
              for (let k = 0; k < 9; k++) {
                const p = a + 0.18 + (k * (w - 0.36)) / 8;
                box(f, bronze, p, p + 0.06, y + 0.13, head, -1.35, -1.13);
              }
              box(f, glow, c - 0.55, c + 0.55, y + 0.2, y + 0.25, -1.12, -0.32);
            } else if (i > 0 && i < cols - 1) {
              // A real display island with lit kickboard and staggered book or accessory stands.
              const width = w * 0.31;
              box(f, theme === 2 ? wall : bronze, c - width, c + width, y + 0.12, y + 0.47, -1.13, -0.48);
              box(f, satin, c - width - 0.04, c + width + 0.04, y + 0.47, y + 0.52, -1.18, -0.42);
              box(f, glow, c - width + 0.08, c + width - 0.08, y + 0.14, y + 0.19, -0.48, -0.46);
              for (let k = 0; k < 3; k++) {
                const p = c + (k - 1) * 0.55;
                const t = y + 0.66 + rnd() * 0.47;
                box(f, k === 1 ? satin : wall, p - 0.19, p + 0.19, y + 0.515, t, -0.96, -0.59);
                box(f, k === 0 ? door : bronze, p - 0.134, p + 0.134, t, t + 0.174, -0.87, -0.64);
              }
            }
          } else {
            const lit = rnd();
            for (let k = 0; k < 2; k++) {
              const x = Math.max(u, a + (w * k) / 2),
                end = Math.min(v, a + (w * (k + 1)) / 2);
              if (end - x > 0.02)
                face(
                  f,
                  lamps[lit < 0.29 ? 1 : lit < 0.42 ? 2 : 0],
                  x,
                  end,
                  y + 0.09,
                  lintel,
                  -1.34,
                  (i + j * 3 + k) % 8,
                  8,
                );
            }
            box(f, fins, a, b, lintel - 0.62, lintel - 0.56, -0.046, 0.06);
            if (i % 4 === 1) box(f, stone ? wall : fins, a + 0.03, a + 0.24, y, lintel, -1.32, 0.227);
          }
          face(f, glazing, a, b, y + 0.093, lintel - 0.04, 0);
          for (let k = 0; k < 2; k++) {
            const x = a + (k * w) / 2;
            box(f, dark, x - 0.036, x + 0.036, y, lintel, -0.093, 0.071);
          }
          if (i % 3 === 0) box(f, stone ? wall : fins, a, a + 0.17, y, lintel, -1.38, 0.23);
          box(f, fins, a + 0.01, a + 0.036, lintel, y + h - 0.13, 0.12, 0.128);
        }
      }
      box(f, skin, 0, L, top, top + 0.52, -0.24, 0.13);
      box(f, finishMetal, -0.16, L + 0.16, top + 0.52, top + 0.607, -0.31, 0.16);
      box(f, stone ? wall : dark, -0.14, 0.18, 0.36, top, -0.35, 0.165);
    }
    // Keep the equipment in the exposed margins around the main tower.
    const z = n + 3.36;
    const end = main ? r - 3 : r - 2;
    for (let x = l + 2; x + 2.35 < end; x += 3.35) {
      slab(core, x, x + 2.35, top, top + 0.64, z - 1.1, z + 1.1);
      for (let i = 0; i < 9; i++)
        slab(fins, x + 0.13, x + 2.22, top + 0.64, top + 0.74, z - 1 + i * 0.23, z - 0.89 + i * 0.23);
    }
    if (!main) {
      slab(core, l + 2.2, l + 6.8, top, top + 1.5, s - 7.3, s - 2.43);
      slab(wall, l + 2.12, l + 6.88, top + 1.47, top + 1.64, s - 7.38, s - 2.35);
    }
  }
  shop(-51, 18, -781, -732, 4, true);
  shop(23, 37, -775, -746, 3, true);
  shop(-75, -56, -790, -755, 4, false);
  shop(-75, -56, -747, -718, 3, true);
  shop(-40, 4, -726, -712, 3, false);
  slab(sill, -80, 41, 0.23, 0.36, -789, -709);
  for (let k = 0; k < 47; k++) slab(line, -80, 41, 0.36, 0.365, -788 + k * 1.69, -787.98 + k * 1.69);
  for (let k = 0; k < 38; k++) slab(line, -79 + k * 3.15, -78.98 + k * 3.15, 0.36, 0.367, -788, -710);
  slab(dark, -25, -9, 4.03, 4.39, -786, -781);
  slab(satin, -25.08, -8.92, 4.23, 4.42, -786.08, -785.96);
  slab(trim, -24.97, -9.03, 4.098, 4.154, -786.014, -785.995);
  for (let i = 0; i < 13; i++) slab(bronze, -25 + i * 1.32, -24.922 + i * 1.32, 3.94, 4.07, -785.9, -781);
  for (let j = 0; j < 12; j++) slab(trim, -24.9 + j * 1.32, -23.7 + j * 1.32, 3.975, 4.03, -785.87, -781);
  for (const x of [-24, -10]) slab(fins, x - 0.14, x + 0.14, 0.36, 4.04, -785.4, -785.1);
  finish();
}
