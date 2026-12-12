import * as THREE from 'three'
import { mergeAttributes, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The district builds a separate render mesh for each material and map zone.
// Keep the source attributes for picking, and avoid copying all five channels
// just to remove unused UVs or replace colour on the batch.
export function batchSource(original, matrix, identity) {
  if (!identity) return original.clone().applyMatrix4(matrix)
  if (Object.keys(original.morphAttributes).length || original.groups.length) return original.clone()
  const geometry = new THREE.BufferGeometry()
  geometry.attributes = { ...original.attributes }
  geometry.index = original.index
  return geometry
}

export function mergeDistrict(parts) {
  if (
    parts.some(
      (g) => !g.index || g.index.isInterleavedBufferAttribute || Object.keys(g.morphAttributes).length,
    )
  ) {
    return mergeGeometries(parts, false)
  }
  const geometry = new THREE.BufferGeometry()
  let size = 0,
    count = 0
  for (const part of parts) {
    size += part.index.count
    count += part.attributes.position.count
  }
  // One allocation, without an intermediate JS array of millions of entries.
  const indices = count < 65536 ? new Uint16Array(size) : new Uint32Array(size)
  let offset = 0,
    dst = 0
  for (const part of parts) {
    const src = part.index.array
    for (let i = 0; i < src.length; ++i) indices[dst++] = src[i] + offset
    offset += part.attributes.position.count
  }
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  for (const name of Object.keys(parts[0].attributes)) {
    const merged = mergeAttributes(parts.map((part) => part.attributes[name]))
    if (!merged) return null
    geometry.setAttribute(name, merged)
  }
  return geometry
}

// Give glTF materials their own texture objects immediately. Texture.clone()
// shares its Source with these objects. Retain the original image decoder
// and wait for every image *before* the first draw.
export function parallelImages(pending) {
  return (parser) => {
    if (!parser.loadImageSource) return { name: 'S03_ParallelImages' }
    const load = parser.loadImageSource.bind(parser)
    parser.loadImageSource = (index, loader) => {
      const map = new THREE.Texture()
      const job = load(index, loader).then((actual) => {
        map.image = actual.image
        map.userData = actual.userData
        map.needsUpdate = true
      })
      job.catch(() => {})
      pending.push(job)
      return Promise.resolve(map)
    }
    return { name: 'S03_ParallelImages' }
  }
}
