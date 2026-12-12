import { filterGLB } from './filter.mjs'
import { planBatches } from './batches.mjs'

// JPEGs are already compressed. Separate them from the geometry so image
// decoding, mesh reconstruction and WebGL startup can proceed independently.
export function splitModel(bytes) {
  const geometry = Buffer.from(bytes)
  const { json, binary } = filterGLB(geometry, true)
  planBatches(json)
  const images = json.images.map((image) => {
    if (image.mimeType !== 'image/jpeg') throw Error('需要内嵌 JPEG 贴图')
    const view = json.bufferViews[image.bufferView]
    const start = binary - geometry.byteOffset + (view.byteOffset || 0)
    const raw = Buffer.from(geometry.subarray(start, start + view.byteLength))
    geometry.fill(0, start, start + view.byteLength)
    return raw
  })
  return { geometry, images }
}

export function restoreModel(encoded, images) {
  const bytes = Buffer.from(encoded)
  const { json, binary } = filterGLB(bytes, false)
  if (json.images.length !== images.length) throw Error('贴图数量不符')
  for (const [i, item] of json.images.entries()) {
    const v = json.bufferViews[item.bufferView]
    if (v.byteLength !== images[i].length) throw Error('贴图长度不符')
    images[i].copy(bytes, binary - bytes.byteOffset + (v.byteOffset || 0))
  }
  return bytes
}
