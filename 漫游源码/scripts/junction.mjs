import { roadLayout } from '../src/road-layout.js';

// The two OSM carriageways stop short of one another at the crossings.
// Fill only the break between their medians. The road deck is at +0.78 m,
// so the joining surface sits just below it and the original painted stripes.
export function closeJunction(doc) {
  const name = '东风路口 · 花园路过街衔接';
  const root = doc.getRoot();
  const exists = (label) => root.listNodes().some((n) => n.getName() === label);
  const lane = root.listNodes().find((n) => n.getName() === '花园路 · 724672371');
  if (!lane) return;
  const asphalt = lane.getMesh().listPrimitives()[0].getMaterial();
  const attr = (type, values) =>
    doc.createAccessor().setType(type).setArray(values).setBuffer(root.listBuffers()[0]);
  function mesh(label, mat, points, level) {
    if (exists(label)) return;
    const indices = [];
    for (let i = 0; i < points.length; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    const patch = doc
      .createPrimitive()
      .setMaterial(mat)
      .setIndices(attr('SCALAR', new Uint16Array(indices)))
      .setAttribute('POSITION', attr('VEC3', new Float32Array(points.flatMap(([x, z]) => [x, level, z]))))
      .setAttribute('NORMAL', attr('VEC3', new Float32Array(points.flatMap(() => [0, 1, 0]))))
      .setAttribute('TANGENT', attr('VEC4', new Float32Array(points.flatMap(() => [1, 0, 0, -1]))))
      .setAttribute(
        'TEXCOORD_0',
        attr('VEC2', new Float32Array(points.flatMap(([x, z]) => [x / 4.04, 1 + z / 4.04]))),
      );
    root.listScenes()[0].addChild(doc.createNode(label).setMesh(doc.createMesh(label).addPrimitive(patch)));
  }
  const rect = (l, r, n, s) => [
    [l, n],
    [l, s],
    [r, s],
    [r, n],
  ];
  mesh(name, asphalt, rect(238.6, 245.1, -795.2, -726.95), 0.766);
  const infills = [];
  let prev;
  for (const rail of roadLayout.rail) {
    const [u, v, , , d] = rail;
    if (Math.abs(v + 235) < 3) continue;
    if (prev) {
      const [x, z, , , w] = prev;
      if (v - z > 8 && z > -790) {
        const radius = Math.max(w, d) * 0.5 + 0.89;
        infills.push(
          [x - radius, z + 1.87],
          [u - radius, v - 1.87],
          [u + radius, v - 1.87],
          [x + radius, z + 1.87],
        );
      }
    }
    prev = rail;
  }
  mesh('花园路 · 分隔带过街衔接', asphalt, infills, 0.766);
  const label = '路口 · 防滑斑马线';
  const paint =
    root.listMaterials().find((m) => m.getName() === label) ||
    doc
      .createMaterial(label)
      .setBaseColorFactor([0.78, 0.76, 0.7, 1])
      .setMetallicFactor(0.06)
      .setRoughnessFactor(0.81);
  const stripes = [];
  for (let i = 0; i < 29; i++) stripes.push(...rect(229.61 + i, 230.15 + i, -237.33, -232.67));
  stripes.push(...rect(229.71, 241.31, -238.64, -238.29), ...rect(246.59, 257.92, -231.83, -231.48));
  mesh('农科路口 · 关虎屯站过街线', paint, stripes, 0.812);
}
