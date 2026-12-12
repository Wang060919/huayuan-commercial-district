import { prepareService } from './serving.js'
import { steam } from './effects.js'
import { finish } from './finish.js'
import * as THREE from 'three'
import { makeMaterials } from './materials.js'
import { reflection } from './reflection.js'

// The baking pass stores irradiance in vertex colours. Decode it before applying
// the surface's colour to retain the warm falloff, including under the furniture.
// Metals and glass receive a filtered reflection of the actual room.
function shader(shader) {
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <color_fragment>',
      [
        'vec3 bounce = vColor.rgb / max(vec3(0.055), 1.0 - vColor.rgb);',
        'bounce = bounce * vec3(0.87,1.01,1.29);',
      ].join('\n'),
    )
    .replace(
      '#include <aomap_fragment>',
      [
        'float contact = smoothstep(0.0,0.24,dot(bounce,vec3(.24,.65,.11)));',
        'reflectedLight.indirectDiffuse = diffuseColor.rgb * (0.022 + bounce) * (1.0 - metalnessFactor * .72);',
        'reflectedLight.indirectSpecular *= mix(.08,1.0,contact);',
        'totalEmissiveRadiance *= vec3(.94,1.01,1.21);',
      ].join('\n'),
    )
    .replace(
      '#include <tonemapping_fragment>',
      [
        '#include <tonemapping_fragment>',
        '#ifdef TONE_MAPPING',
        'gl_FragColor.rgb = max(vec3(.0), pow(gl_FragColor.rgb,vec3(1.082))*1.028);',
        '#endif',
      ].join('\n'),
    )
}

export const V = ([x, y, z]) => new THREE.Vector3(x, z, -y)
export async function createRoom(canvas, payload, outputScale = null) {
  performance.mark('s03-renderer')
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    // A static guest view must survive a rotation while covered by the H5
    // album. Retain its last frame instead of continuously repainting it.
    preserveDrawingBuffer: __S03_GUEST__ || outputScale != null,
    powerPreference: 'high-performance',
    alpha: false,
  })
  renderer.toneMapping = THREE.AgXToneMapping
  renderer.toneMappingExposure = 1.062
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x433323)
  const camera = new THREE.PerspectiveCamera(50, 1, 0.024, 70)
  performance.mark('s03-context')
  const layout = JSON.parse(document.getElementById('roomLayout').textContent)
  const { materials, bindImages } = makeMaterials(layout, renderer, shader)
  const tables = new Map()
  const dishes = []
  const outside = new THREE.Group()
  const lounge = new THREE.Group()
  scene.add(outside, lounge)
  for (const t of layout.tables) {
    tables.set(t.tableNo, {
      no: t.tableNo,
      seats: t.capacity,
      x: t.centerX,
      y: t.centerY,
      width: t.tableW,
      depth: t.tableD,
    })
  }
  if (tables.size !== 5) throw new Error('桌位元数据不完整')
  const emptyPosition = new THREE.BufferAttribute(new Float32Array(0), 3)
  const emptyColor = new THREE.BufferAttribute(new Uint8Array(0), 4, true)
  const geometries = layout.batches.map((batch) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', emptyPosition)
    geometry.setAttribute('color', emptyColor)
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3().fromArray(batch.bounds), batch.bounds[3])
    const mat = materials[batch.material]
    const m = new THREE.Mesh(geometry, mat)
    if (batch.dish) dishes.push({ mesh: m, meta: batch.dish })
    else {
      m.name = mat.name
      m.matrixAutoUpdate = false
      const layer = batch.outside ? outside : lounge
      layer.add(m)
    }
    return geometry
  })
  const service = prepareService(scene, tables, dishes)
  let sizeKey = ''
  const resize = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight]
    if (!w || !h) return
    const ratio = outputScale ?? Math.min(Math.max(devicePixelRatio, 1.25), 2, Math.sqrt(4260000 / (w * h)))
    const next = [w, h, ratio].join('/')
    if (next === sizeKey) return
    sizeKey = next
    renderer.setDrawingBufferSize(w, h, ratio)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  const probe = layout.baked ? reflection(renderer, scene, true) : null
  if (probe) scene.environment = probe.map
  scene.environmentIntensity = 0.8
  const draw = finish(renderer, scene, camera)
  performance.mark('s03-programs')
  const data = await payload
  performance.mark('s03-decoded')
  const readyImages = bindImages(data.images)
  if (geometries.length !== data.groups.length) throw new Error('网格数量不符')
  for (let i = 0; i < geometries.length; i++) {
    const a = data.groups[i].arrays
    const geometry = geometries[i]
    // Three uses instanceof for attributes. Create views in this window's
    // realm even if the parent started the worker. This copies no data.
    const IndexType = a.index.BYTES_PER_ELEMENT === 2 ? Uint16Array : Uint32Array
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a.position.buffer), 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(a.normal.buffer), 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(a.color.buffer), 4, true))
    if (a.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(a.uv.buffer), 2))
    geometry.setIndex(new THREE.BufferAttribute(new IndexType(a.index.buffer), 1))
  }
  await readyImages
  if (probe) probe.bind(data.probe)
  else scene.environment = reflection(renderer, scene, false).map
  window.addEventListener('resize', resize)
  performance.mark('s03-geometry')
  return {
    renderer,
    scene,
    camera,
    tables,
    resize,
    outside,
    service,
    effects: steam(scene, camera, tables, service),
    draw,
  }
}
