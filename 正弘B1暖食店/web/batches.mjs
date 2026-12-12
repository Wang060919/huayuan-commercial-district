// The Blender exporter emits untransformed, indexed parts with a single
// material per primitive. Build one index remapping plan for each draw call.
// A serving piece must stay independent so it can move to a reserved table.
const exterior = new Set([2, 3, 4, 5, 6, 7, 8, 12, 13, 20])
const attributes = {
  POSITION: ['position', Float32Array, 3],
  NORMAL: ['normal', Float32Array, 3],
  COLOR_0: ['color', Uint8Array, 4],
  TEXCOORD_0: ['uv', Float32Array, 2],
}

export function planBatches(json) {
  const groups = new Map()
  const tables = []
  if (json.scenes[0].extras?.merchantId !== 'S03') throw new Error('需要暖食店 S03 的模型')
  for (const nodeIndex of json.scenes[0].nodes) {
    const node = json.nodes[nodeIndex]
    if (node.matrix || node.translation || node.rotation || node.scale || node.children) {
      throw new Error('暖食店网格必须使用同一局部坐标系')
    }
    const u = node.extras
    if (u.capacity) tables.push(u)
    const outside = exterior.has(parseInt(u.part, 10))
    for (const p of json.meshes[node.mesh].primitives) {
      const key = u.dish ? Symbol() : outside + '/' + p.material
      if (!groups.has(key)) {
        groups.set(key, {
          outside,
          material: p.material,
          dish: u.dish ? u : null,
          vertices: 0,
          indices: 0,
          parts: [],
          uv: p.attributes.TEXCOORD_0 != null,
        })
      }
      const group = groups.get(key)
      const vertices = json.accessors[p.attributes.POSITION].count
      const index = json.accessors[p.indices]
      if (
        group.uv !== (p.attributes.TEXCOORD_0 != null) ||
        ![5123, 5125].includes(index.componentType) ||
        p.attributes.NORMAL == null ||
        p.attributes.COLOR_0 == null ||
        (p.mode ?? 4) !== 4 ||
        index.byteOffset ||
        json.bufferViews[index.bufferView].byteStride
      ) {
        throw new Error('暖食店网格布局已变化')
      }
      for (const [key, id] of Object.entries(p.attributes)) {
        const a = json.accessors[id],
          block = json.bufferViews[a.bufferView]
        const def = attributes[key]
        if (
          !def ||
          a.count !== vertices ||
          block.byteStride ||
          a.byteOffset ||
          a.componentType !== (def[1] === Uint8Array ? 5121 : 5126) ||
          block.byteLength !== vertices * def[2] * def[1].BYTES_PER_ELEMENT
        ) {
          throw new Error('暖食店网格属性已变化 ' + key)
        }
      }
      group.parts.push(p)
      group.vertices += vertices
      group.indices += index.count
    }
  }
  return { groups: [...groups.values()], tables }
}

// Copy typed ranges straight into the final buffers. Do not build a graph of
// hundreds of temporary meshes or an array of millions of boxed indices.
export function assemble(json, binary, buffer, plan) {
  const at = (id) => binary + (json.bufferViews[json.accessors[id].bufferView].byteOffset || 0)
  return plan.groups.map(({ outside, material, vertices, indices, parts, uv, dish }) => {
    const arrays = {
      position: new Float32Array(vertices * 3),
      normal: new Float32Array(vertices * 3),
      color: new Uint8Array(vertices * 4),
      index: vertices < 65536 ? new Uint16Array(indices) : new Uint32Array(indices),
    }
    if (uv) arrays.uv = new Float32Array(vertices * 2)
    let base = 0,
      cursor = 0
    for (const p of parts) {
      const count = json.accessors[p.attributes.POSITION].count
      for (const [attr, id] of Object.entries(p.attributes)) {
        const [name, Type, width] = attributes[attr]
        arrays[name].set(new Type(buffer, at(id), count * width), base * width)
      }
      const a = json.accessors[p.indices]
      const Type = a.componentType === 5123 ? Uint16Array : Uint32Array
      const index = new Type(buffer, at(p.indices), a.count)
      for (let i = 0; i < index.length; i++) arrays.index[cursor++] = base + index[i]
      base += count
    }
    return { arrays, outside, material, dish }
  })
}
