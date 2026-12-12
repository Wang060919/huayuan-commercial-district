// Shared metric Y-up construction for the three district landmarks.
import { execFileSync } from 'node:child_process';
import { KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions';
import { BoxGeometry, Color, Matrix3, Matrix4, PlaneGeometry, Vector3 } from 'three';

const cube = new BoxGeometry(),
  plane = new PlaneGeometry();
const up = new Vector3(0, 1, 0);

export function frame(x, z, dx, dz) {
  const axis = new Vector3(dx, 0, dz).normalize();
  return new Matrix4().makeBasis(axis, up, axis.clone().cross(up)).setPosition(x, 0, z);
}

// Bake the radiance distribution of a diffuser or alcove once in linear light.
// V=0 is the top of the glTF texture. A gutter isolates adjacent variants when mipmapped.
export function lightMap(doc, label, variants, sample) {
  const w = 96 * variants,
    h = 256,
    pixels = Buffer.alloc(w * h * 3);
  const color = new Color();
  for (let y = 0; y < h; ++y)
    for (let x = 0; x < w; ++x) {
      const s = Math.min(1, Math.max(0, ((x % 96) - 5.5) / 84));
      color.setRGB(...sample(s, (y + 0.5) / h, Math.floor(x / 96))).convertLinearToSRGB();
      const i = (y * w + x) * 3;
      pixels[i] = Math.round(255 * Math.min(1, color.r));
      pixels[i + 1] = Math.round(255 * Math.min(1, color.g));
      pixels[i + 2] = Math.round(255 * Math.min(1, color.b));
    }
  const png = execFileSync(
    process.env.MAGICK_BIN || 'magick',
    ['-size', w + 'x' + h, '-depth', '8', 'rgb:-', '-strip', 'png24:-'],
    { input: pixels },
  );
  return doc.createTexture(label).setImage(png).setMimeType('image/png');
}

export function builder(doc, groupName, prefix) {
  const groups = new Map();
  const strength = doc.createExtension(KHRMaterialsEmissiveStrength);
  const root = doc.getRoot(),
    buf = root.listBuffers()[0];
  const parent = doc.createNode(groupName).setExtras({ reference: '实景参照建模' });
  root.listScenes()[0].addChild(parent);

  function material(label, rgb, metal, rough, emit = 0, gain = 0, alpha = 1) {
    const m = doc
      .createMaterial(prefix + ' · ' + label)
      .setBaseColorFactor([...new Color(rgb).toArray(), alpha])
      .setMetallicFactor(metal)
      .setRoughnessFactor(rough);
    if (gain) {
      m.setEmissiveFactor(new Color(emit).toArray());
      m.setExtension('KHR_materials_emissive_strength', strength.createEmissiveStrength().setEmissiveStrength(gain));
    }
    if (alpha < 1) m.setAlphaMode('BLEND');
    return m;
  }

  // One primitive per finish, irrespective of the number of panel fittings.
  function add(f, mat, mesh, u, y, d, w, h, depth, variant = 0, count = 1) {
    if (!groups.has(mat)) groups.set(mat, { pos: [], normal: [], uv: [], ids: [] });
    const { pos, normal, uv, ids } = groups.get(mat);
    const first = pos.length / 3,
      attrs = mesh.attributes,
      v = new Vector3();
    const matrix = new Matrix4().makeScale(w, h, depth).setPosition(u, y, d).premultiply(f);
    const normalMatrix = new Matrix3().getNormalMatrix(matrix);
    const textured = mat.getEmissiveTexture() || mat.getBaseColorTexture();
    for (let i = 0; i < attrs.position.count; ++i) {
      v.fromBufferAttribute(attrs.position, i).applyMatrix4(matrix);
      pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(attrs.normal, i).applyNormalMatrix(normalMatrix);
      normal.push(v.x, v.y, v.z);
      if (textured) {
        uv.push((variant + 0.0625 + 0.875 * attrs.uv.getX(i)) / count, 1 - attrs.uv.getY(i));
      }
    }
    const index = mesh.index;
    for (let i = 0; i < (index?.count ?? attrs.position.count); i++) ids.push(first + (index ? index.getX(i) : i));
  }
  function box(f, mat, l, r, b, t, back, front) {
    if (l >= r || b >= t || back >= front) throw Error('Invalid bounds for ' + mat.getName());
    add(f, mat, cube, (l + r) / 2, (b + t) / 2, (back + front) / 2, r - l, t - b, front - back);
  }
  function face(f, mat, l, r, b, t, d, variant, count) {
    add(f, mat, plane, (l + r) / 2, (b + t) / 2, d, r - l, t - b, 1, variant, count);
  }
  function finish() {
    const attr = (type, data) => doc.createAccessor().setType(type).setArray(data).setBuffer(buf);
    for (const [mat, { pos, normal, uv, ids }] of groups) {
      const Index = pos.length / 3 < 65535 ? Uint16Array : Uint32Array;
      const prim = doc
        .createPrimitive()
        .setMaterial(mat)
        .setIndices(attr('SCALAR', new Index(ids)))
        .setAttribute('POSITION', attr('VEC3', new Float32Array(pos)))
        .setAttribute('NORMAL', attr('VEC3', new Float32Array(normal)));
      if (uv.length) prim.setAttribute('TEXCOORD_0', attr('VEC2', new Float32Array(uv)));
      parent.addChild(doc.createNode(mat.getName()).setMesh(doc.createMesh(mat.getName()).addPrimitive(prim)));
    }
  }
  return { material, add, box, face, finish };
}
