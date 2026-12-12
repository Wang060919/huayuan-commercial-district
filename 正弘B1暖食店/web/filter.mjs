// Reversible prefilter for the GLB emitted by blender/export.py. It writes
// positions and UVs on a 1/65536 grid. Regrouping the bytes of each component
// makes repeating index steps and flat surfaces cheap to compress with gzip.
// The header, JPEG data, normals and lighting are kept verbatim.
export function filterGLB(bytes, encode) {
  const { buffer, byteOffset } = bytes
  const view = new DataView(buffer, byteOffset, bytes.byteLength)
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(8, true) !== bytes.length) {
    throw new Error('店铺模型数据不完整')
  }
  const end = 20 + view.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, end)))
  const binary = byteOffset + end + 8
  const seen = new Set()
  let scratch = new Uint8Array(0)
  function channel(index, lanes) {
    if (index === undefined) return
    const accessor = json.accessors[index]
    const block = json.bufferViews[accessor.bufferView]
    if (seen.has(accessor.bufferView)) return
    seen.add(accessor.bufferView)
    const floats = accessor.componentType === 5126
    const width = accessor.componentType === 5123 ? 2 : 4
    const n = accessor.count
    if (
      accessor.byteOffset ||
      block.byteStride ||
      block.byteLength !== n * width * lanes ||
      (lanes === 1 ? ![5123, 5125].includes(accessor.componentType) : !floats)
    )
      throw new Error('不支持的店铺模型属性布局')
    const offset = binary + (block.byteOffset || 0)
    const data = new Uint8Array(buffer, offset, block.byteLength)
    if (scratch.length < data.length) scratch = new Uint8Array(data.length)
    const work = scratch.subarray(0, data.length)
    if (!encode) work.set(data)
    if (width === 2) {
      const seq = new Uint16Array(buffer, offset, n)
      let previous = 0
      if (encode) {
        for (let i = 0; i < n; i++) {
          const step = seq[i] - previous
          work[i] = step
          work[i + n] = step >>> 8
          previous = seq[i]
        }
      } else {
        for (let i = 0; i < n; i++) {
          previous = (previous + work[i] + (work[n + i] << 8)) & 65535
          seq[i] = previous
        }
      }
    } else {
      const seq = floats ? new Float32Array(buffer, offset, n * lanes) : new Uint32Array(buffer, offset, n)
      for (let c = 0; c < lanes; c++) {
        const start = n * c * 4
        let previous = 0
        for (let i = 0, j = c; i < n; i++, j += lanes) {
          const p = start + i
          if (encode) {
            // Keep negative zero so the reconstructed GLB also matches its source hash.
            const value = floats ? (Object.is(seq[j], -0) ? -2147483648 : seq[j] * 65536) : seq[j]
            if (floats && (!Number.isInteger(value) || Math.abs(seq[j]) >= 32768)) {
              throw new Error('店铺坐标超出无损编码范围')
            }
            const step = (value - previous) | 0
            const u = (step << 1) ^ (step >> 31)
            work[p] = u
            work[p + n] = u >>> 8
            work[p + 2 * n] = u >>> 16
            work[p + 3 * n] = u >>> 24
            previous = value
          } else {
            const u = work[p] | (work[p + n] << 8) | (work[p + 2 * n] << 16) | (work[p + 3 * n] << 24)
            previous = (previous + ((u >>> 1) ^ -(u & 1))) | 0
            seq[j] = floats ? (previous === -2147483648 ? -0 : previous / 65536) : previous
          }
        }
      }
    }
    if (encode) data.set(work)
  }
  for (const mesh of json.meshes) {
    for (const p of mesh.primitives) {
      channel(p.indices, 1)
      channel(p.attributes.POSITION, 3)
      channel(p.attributes.TEXCOORD_0, 2)
    }
  }
  return { json, binary }
}
