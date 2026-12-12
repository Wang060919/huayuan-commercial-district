import { filterGLB } from './filter.mjs'
import { assemble, planBatches } from './batches.mjs'

function from64(value) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(value)
  const text = atob(value)
  const result = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) result[i] = text.charCodeAt(i)
  return result
}

export function inflate(data) {
  const stream = new Response(from64(data)).body.pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream)
}
async function readReflection(data) {
  const src = new Uint8Array(await inflate(data).arrayBuffer())
  const out = new Uint8Array(src.length)
  for (let i = 0; i < out.length; i++) out[i] = src[(i & 7) * (out.length / 8) + (i >> 3)]
  return out.buffer
}

async function geometry(data) {
  const marks = {}
  const mark = (k) => (marks[k] = performance.timeOrigin + performance.now())
  mark('worker')
  const buffer = await inflate(data).arrayBuffer()
  mark('inflate')
  const { json, binary } = filterGLB(new Uint8Array(buffer), false)
  mark('restore')
  const plan = planBatches(json)
  const groups = assemble(json, binary, buffer, plan)
  mark('merged')
  return { groups, marks }
}

if (typeof document === 'undefined') {
  self.onmessage = async ({ data }) => {
    try {
      const scene = await geometry(data)
      const transfers = scene.groups.flatMap(({ arrays }) => Object.values(arrays).map((a) => a.buffer))
      self.postMessage({ scene }, transfers)
    } catch (error) {
      self.postMessage({ error: String(error) })
    }
  }
}

function workerForRoom() {
  let url
  try {
    const source = document.getElementById('roomDecoder').textContent
    url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    return new Worker(url)
  } catch {
    // A local browser may disallow Blob workers. Decode the same data inline.
    return null
  } finally {
    if (url) URL.revokeObjectURL(url)
  }
}

function readGeometry(worker, bytes) {
  if (!worker) return geometry(bytes)
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      worker.terminate()
      if (data.error) reject(new Error(data.error))
      else resolve(data.scene)
    }
    worker.onerror = (e) => {
      e.preventDefault()
      worker.terminate()
      resolve(geometry(bytes))
    }
    try {
      worker.postMessage(bytes)
    } catch {
      worker.terminate()
      resolve(geometry(bytes))
    }
  })
}

async function readImages() {
  const images = Array.from(document.querySelectorAll('script[data-s03-image]'), (node) => {
    const blob = new Blob([from64(node.textContent)], { type: node.dataset.s03Image })
    if (typeof createImageBitmap !== 'function') return blob
    return createImageBitmap(blob, { colorSpaceConversion: 'none' }).catch(() => blob)
  })
  const ready = await Promise.all(images)
  performance.mark('s03-images')
  return ready
}

export function release() {
  document.querySelectorAll('#roomGLB,#roomProbe,script[data-s03-image]').forEach((node) => node.remove())
}

// The standalone HTML starts the worker before parsing the payload. The
// district runs the same loader once, on demand, in its own window.
export function loader() {
  let worker = workerForRoom()
  // A browser may reject the worker asynchronously, before the HTML parser
  // has even reached the payload. Keep the main-thread path available.
  if (worker)
    worker.onerror = (event) => {
      event.preventDefault()
      worker.terminate()
      worker = null
    }
  let meshes
  function start() {
    performance.mark('s03-decode')
    meshes = readGeometry(worker, document.getElementById('roomGLB').textContent)
    meshes.catch(() => {})
  }
  async function finish(keepSource = false) {
    if (!meshes) start()
    const probe = document.getElementById('roomProbe')
    const [data, images, reflection] = await Promise.all([
      meshes,
      readImages(),
      probe ? readReflection(probe.textContent) : null,
    ])
    for (const [name, t] of Object.entries(data.marks))
      performance.mark('s03-' + name, { startTime: Math.max(0, t - performance.timeOrigin) })
    performance.mark('s03-data')
    if (!keepSource) release()
    return { ...data, images, probe: reflection }
  }
  return { start, finish }
}
