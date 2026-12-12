// Material swatches generated from continuous periodic noise. Metre scale and grain direction
// are assigned per part by geometry.py. No photographs are used for architectural surfaces.
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { mkdir } from 'node:fs/promises'
const root = new URL('./', import.meta.url)
const require = createRequire(new URL('../../漫游源码/package.json', root))
const sharp = require('sharp')
const out = fileURLToPath(new URL('swatches/', root))
await mkdir(out, { recursive: true })
let seed = 9276423
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const pool = Float32Array.from({ length: 1024 * 1024 }, () => rand() * 2 - 1)
const smooth = (t) => t * t * (3 - 2 * t)
function noise(u, v, w, h = w) {
  u *= w
  v *= h
  let x = Math.floor(u),
    y = Math.floor(v),
    s = smooth(u - x),
    t = smooth(v - y)
  x = (x + w * 16) % w
  y = (y + h * 16) % h
  const x2 = (x + 1) % w,
    y2 = (y + 1) % h
  return (
    ((1 - s) * pool[x + y * 1024] + s * pool[x2 + y * 1024]) * (1 - t) +
    ((1 - s) * pool[x + y2 * 1024] + s * pool[x2 + y2 * 1024]) * t
  )
}
const clamp = (x) => Math.min(255, Math.max(0, Math.round(x)))
async function surface(name, w, h, fn) {
  const buf = Buffer.alloc(w * h * 3)
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = fn(x / w, y / h, x, y)
      buf[i++] = clamp(c[0])
      buf[i++] = clamp(c[1])
      buf[i++] = clamp(c[2])
    }
  await sharp(buf, { raw: { width: w, height: h, channels: 3 } })
    .jpeg({ quality: 94, chromaSubsampling: '4:4:4' })
    .toFile(out + name + '.jpg')
}
const tau = Math.PI * 2
for (const [name, base, str] of [
  ['elm', [201, 147, 90], 1],
  ['walnut', [119, 66, 42], 0.83],
  ['smoke', [70, 44, 33], 0.64],
]) {
  await surface(name, 1536, 768, (u, v) => {
    const w = v + 0.011 * noise(u, v, 4, 6) + 0.004 * noise(u, v, 7, 12) + 0.00065 * noise(u, v, 18, 70)
    const rings = 36 * w + 1.1 * noise(u, w, 4, 8) + 0.3 * noise(u, w, 9, 15)
    const split = Math.pow(0.5 + 0.5 * Math.cos(rings * tau), 6.5)
    const long = noise(u, w, 6, 155),
      small = noise(u, w, 22, 455),
      grain = noise(u, w, 80, 510)
    const vessel = Math.max(0, noise(u, w, 28, 325) - 0.36)
    const light =
      (3 +
        14 * noise(u, w, 3, 12) +
        7 * noise(u, w, 4, 36) +
        8 * long +
        13 * small +
        7 * grain -
        12 * split -
        36 * vessel +
        8 * (rand() - 0.5)) *
      str
    return [base[0] + light, base[1] + light * 0.95, base[2] + light * 0.74]
  })
}
for (const [name, base] of [
  ['plaster', [223, 207, 184]],
  ['sandstone', [183, 170, 149]],
  ['slate', [84, 80, 72]],
  ['travertine', [226, 209, 181]],
  ['leather', [144, 62, 41]],
  ['glaze', [137, 54, 35]],
  ['jade', [48, 78, 65]],
]) {
  await surface(name, 768, 768, (u, v, x, y) => {
    const flow = name === 'travertine' ? v + 0.007 * noise(u, v, 6, 8) : v
    const vein = name === 'travertine' ? 9 * noise(u, flow, 5, 87) + 5 * noise(u, flow, 8, 228) : 0
    const pores =
      name === 'leather'
        ? 4 * Math.sin(u * 101 * tau + noise(u, v, 31) * 4) * Math.sin(v * 120 * tau) + 13 * noise(u, v, 96)
        : 0
    const pock = noise(u, flow, 150, 238),
      grit = noise(u, v, 348)
    const chips =
      name === 'sandstone' || name === 'slate'
        ? 38 *
          (Math.sign(pock) * Math.max(0, Math.abs(pock) - 0.56) +
            Math.sign(grit) * Math.max(0, Math.abs(grit) - 0.53))
        : 0
    const n =
      7 * noise(u, v, 4) +
      3 * noise(u, v, 9) +
      4 * noise(u, v, 26) +
      6 * noise(u, v, 66) +
      vein +
      pores +
      chips +
      6 * pock +
      5 * grit +
      (rand() - 0.5) * 13
    return [base[0] + n, base[1] + n * 0.95, base[2] + n * 0.92]
  })
}
await surface('linen', 512, 512, (u, v, x, y) => {
  const n =
    5 * noise(u, v, 19) +
    7 * noise(u, v, 58) +
    13 * Math.sin(122 * u * tau) * Math.sin(123 * v * tau) +
    5 * Math.cos(122 * u * tau) +
    20 * (rand() - 0.5)
  return [229 + n, 213 + n * 0.95, 182 + n * 0.9]
})
console.log('Material swatches written to ' + out)
