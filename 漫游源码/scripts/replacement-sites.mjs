// Only remove the old context proxies on the three infill parcels. These IDs
// belong to the archived pre-Web scene. Roads and transit are independent.
import {compactPrimitive} from '@gltf-transform/functions';
import {Matrix4, Vector3} from 'three';

const proxies = new Set([
  '099c53eb', '198cfc52', '391fe8f2', '40130a09', '4d86c4b4', '53dbaf6a',
  '62da0977', '69b4cdac', 'c2d5fb98', 'dd7b2c43', 'e419c8e5',
  '5f0de7e2', '6dd5fcb3', '061934fb', '80619f31', 'b4a8d57a',
  'b0406fd7', 'ba59e706', 'd9e07384', 'f9f3b20e',
]);

function inside(x, z) {
  return (x > 53 && x < 225 && z > -495 && z < -273)
    || (x > -83 && x < 41 && z > -807 && z < -705)
    || (x > 283 && x < 356 && z > 233 && z < 362);
}

export function clearReplacementSites(doc) {
  const v = new Vector3();
  for (const n of doc.getRoot().listNodes()) {
    const mesh = n.getMesh();
    if (!mesh) continue;
    const name = n.getName();
    if (name === '丹尼斯百货 · 建筑' || (name.startsWith('街区建筑 · ') && proxies.has(name.slice(-8)))) {
      n.dispose();
      continue;
    }
    // Attachments like rails and air conditioners were batched across
    // multiple blocks. Re-index just those primitives in world coordinates.
    if (!/^(北段 · |南段 · 屋面|沿花园路 · 近景沿街屋檐|街区 · 屋面设备|街坊 · (短段院墙|院墙栏杆))/.test(name)) continue;
    const matrix = new Matrix4().fromArray(n.getWorldMatrix());
    for (const p of mesh.listPrimitives()) {
      const pos = p.getAttribute('POSITION').getArray(), index = p.getIndices();
      const ids = index.getArray(), kept = [];
      for (let i=0; i<ids.length; i+=3) {
        const a=3*ids[i], b=3*ids[i+1], c=3*ids[i+2];
        v.set(pos[a]+pos[b]+pos[c], pos[a+1]+pos[b+1]+pos[c+1], pos[a+2]+pos[b+2]+pos[c+2]);
        v.multiplyScalar(1/3).applyMatrix4(matrix);
        if (!inside(v.x,v.z)) kept.push(ids[i],ids[i+1],ids[i+2]);
      }
      if (!kept.length) p.dispose();
      else if (kept.length !== ids.length) {
        p.setIndices(index.clone().setArray(new ids.constructor(kept)));
        compactPrimitive(p);
      }
    }
    if (!mesh.listPrimitives().length) n.dispose();
  }
}
