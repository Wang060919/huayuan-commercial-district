// These are GLSL sources from the district's first view, never machine-specific
// binaries. Only an exact source and attribute match may reuse a linked program.
// Use Three's usual compile path on other GPUs or with no capture.
export function districtPrograms() {
  const node = document.getElementById('s03Programs')
  let source = node
    ? window.S03Decoder.inflate(node.textContent)
        .json()
        .catch(() => null)
    : null
  node?.remove()
  let closed = false
  let gl
  const pool = new Map()

  function shader(type, code) {
    const s = gl.createShader(type)
    gl.shaderSource(s, code)
    gl.compileShader(s)
    return s
  }
  function key(v, f, attribute) {
    return v + '\0' + f + '\0' + (attribute || '')
  }
  async function start(renderer) {
    if (__S03_RECORD__) {
      window.__s03Log = []
      renderer.debug.s03Take = (v, f, attr) => {
        window.__s03Log.push([v, f, attr])
      }
      return
    }
    if (!source) return
    gl = renderer.getContext()
    if (!gl.getExtension('KHR_parallel_shader_compile')) {
      source = null
      return
    }
    const inputs = await source
    source = null
    if (!inputs || closed || gl.isContextLost()) return
    const [lines, programs] = inputs
    const join = (ids) => ids.map((i) => lines[i]).join('\n')
    for (const [a, b, index] of programs) {
      const vertex = join(a),
        fragment = join(b)
      const k = key(vertex, fragment, index)
      if (pool.has(k)) continue
      const vs = shader(gl.VERTEX_SHADER, vertex)
      const fs = shader(gl.FRAGMENT_SHADER, fragment)
      const program = gl.createProgram()
      gl.attachShader(program, vs)
      gl.attachShader(program, fs)
      if (index != null) gl.bindAttribLocation(program, 0, index)
      gl.linkProgram(program)
      pool.set(k, { program, vs, fs })
    }
    renderer.debug.s03Take = (vertex, fragment, index) => {
      const k = key(vertex, fragment, index)
      const hit = pool.get(k)
      if (hit) pool.delete(k)
      return hit
    }
  }
  function finish(renderer) {
    closed = true
    source = null
    delete renderer.debug.s03Take
    for (const { vs, fs, program } of pool.values()) {
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      gl.deleteProgram(program)
    }
    pool.clear()
  }
  return { start, finish }
}
