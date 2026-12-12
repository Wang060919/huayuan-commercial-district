import { assemble, planBatches } from './batches.mjs'

// Bounds use Three's exact sphere calculation, once during packing instead
// of scanning over a million vertices as the door first appears.
export function makeManifest(bytes, THREE) {
  const end = 20 + bytes.readUInt32LE(12)
  const json = JSON.parse(bytes.toString('utf8', 20, end))
  const plan = planBatches(json)
  const groups = assemble(json, bytes.byteOffset + end + 8, bytes.buffer, plan)
  const batches = groups.map(({ arrays, material, outside, dish }) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(arrays.position, 3))
    geometry.computeBoundingSphere()
    const { center, radius } = geometry.boundingSphere
    return { material, outside, dish, bounds: [...center.toArray(), radius] }
  })
  return { batches, materials: json.materials, textures: json.textures, tables: plan.tables }
}
