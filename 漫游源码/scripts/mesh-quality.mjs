// Draco quantizes the three axes with the same step, local to each primitive.
// Narrow chamfers on long runs of paving can fall into a single position bin.
// Drop only faces that collapse on this grid or already have negligible area.
import { compactPrimitive } from '@gltf-transform/functions';
import { Primitive } from '@gltf-transform/core';
import { Vector3 } from 'three';

export const POSITION_BITS = 22;

export function cleanCollapsedFaces(doc) {
  const u = new Vector3(), v = new Vector3(), w = new Vector3();
  const f = Math.fround;
  const levels = 2 ** POSITION_BITS - 1;
  function collapsed(p, a, b, c) {
    u.fromArray(p, 3*a);
    v.fromArray(p, 3*b);
    w.fromArray(p, 3*c);
    return v.sub(u).cross(w.sub(u)).lengthSq() <= 4e-24;
  }
  let removed = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const index = prim.getIndices();
      if (!index || prim.getMode() !== Primitive.Mode.TRIANGLES) continue;
      const position = prim.getAttribute('POSITION');
      const lo = position.getMin([]), hi = position.getMax([]);
      const span = f(Math.max(...hi.map((v, k) => v - lo[k])));
      if (!span) throw Error('Empty mesh extent ' + mesh.getName());
      const scale = f(levels / span), step = f(span / levels);
      const src = position.getArray(), ids = index.getArray();
      const grid = new Float32Array(src.length);
      for (let i=0; i<src.length; i++) {
        const min = lo[i%3];
        const q = Math.floor(f(f(f(src[i]-min)*scale) + .5));
        grid[i] = f(q*step) + min;
      }
      let kept;
      for (let i=0; i<ids.length; i+=3) {
        const a=ids[i], b=ids[i+1], c=ids[i+2];
        if (collapsed(src,a,b,c) || collapsed(grid,a,b,c)) {
          if (!kept) kept = Array.from(ids.subarray(0,i));
          removed++;
        } else if (kept) kept.push(a,b,c);
      }
      if (kept) {
        if (!kept.length) throw Error('No surviving faces in ' + mesh.getName());
        prim.setIndices(index.clone().setArray(new ids.constructor(kept)));
        compactPrimitive(prim);
      }
    }
  }
  return removed;
}
